-- Staff system accounts: an administrator creates a staff login of the form
-- <name>@<staff domain> and sets a PIN; the staff member signs in with that address and PIN.
--
-- * The Auth user is created by the `staff-auth` Edge Function (Auth admin API) with a random,
--   never-disclosed password and app_metadata.system_account = true. PINs never touch Auth.
-- * PINs are stored only as bcrypt hashes (pgcrypto), verified here with a per-account lockout.
-- * All permission checks happen in these SECURITY DEFINER functions (staff.manage / staff.view).

create extension if not exists pgcrypto with schema extensions;

create table public.staff_credentials (
  user_id uuid primary key references auth.users (id) on delete cascade,
  login_email text not null unique check (login_email = lower(login_email)),
  org_id uuid not null references public.organisations (id) on delete cascade,
  pin_hash text not null,
  failed_attempts int not null default 0,
  locked_until timestamptz,
  pin_set_at timestamptz not null default now(),
  pin_set_by uuid references auth.users (id) on delete set null,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  -- Parallel FKs to profiles so Data API embeds work (see migration 0009).
  constraint staff_credentials_user_profile_fk foreign key (user_id) references public.profiles (id) on delete cascade,
  constraint staff_credentials_pin_set_by_profile_fk foreign key (pin_set_by) references public.profiles (id) on delete set null
);
create index staff_credentials_org_idx on public.staff_credentials (org_id);

-- Only the functions below read or write this table (PIN hashes must never reach a client).
alter table public.staff_credentials enable row level security;
revoke all on public.staff_credentials from anon, authenticated;

-- The fixed domain for system logins. Kept in one place; packages/core/src/staff.ts mirrors it.
create or replace function app.staff_email_domain()
returns text language sql immutable set search_path = '' as $$ select 'pharmaxis.com'::text $$;

create or replace function app.assert_valid_pin(p_pin text)
returns void language plpgsql immutable set search_path = '' as $$
begin
  if p_pin is null or p_pin !~ '^[0-9]{6}$' then
    raise exception 'invalid_pin: the PIN must be exactly 6 digits' using errcode = '22023';
  end if;
  if p_pin ~ '^(.)\1{5}$' or position(p_pin in '0123456789012345') > 0 or position(p_pin in '9876543210987654') > 0 then
    raise exception 'weak_pin: avoid repeated or sequential digits' using errcode = '22023';
  end if;
end $$;

create or replace function app.staff_login_email(p_local text)
returns text language plpgsql immutable set search_path = '' as $$
declare v text := lower(trim(coalesce(p_local, '')));
begin
  if v !~ '^[a-z][a-z0-9._-]{1,29}$' or v ~ '[._-]{2}' or v ~ '[._-]$' then
    raise exception 'invalid_login_name: use 2-30 letters or digits, starting with a letter' using errcode = '22023';
  end if;
  return v || '@' || app.staff_email_domain();
end $$;

-- Is <p_local>@<domain> free? Requires staff.manage in p_org (no account enumeration otherwise).
create or replace function public.staff_login_available(p_org uuid, p_local text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare v_email text;
begin
  perform app.require_permission(p_org, 'staff.manage');
  v_email := app.staff_login_email(p_local);
  return not exists (select 1 from auth.users where lower(email) = v_email);
end $$;

-- Step 1 (as the administrator): validate everything before the Auth user is created.
create or replace function public.prepare_staff_account(p_org uuid, p_local text, p_full_name text, p_role_ids uuid[], p_branch uuid, p_pin text)
returns text language plpgsql stable security definer set search_path = '' as $$
declare v_email text;
begin
  perform app.require_permission(p_org, 'staff.manage');
  if length(trim(coalesce(p_full_name, ''))) < 2 then raise exception 'full_name_required' using errcode = '22023'; end if;
  if coalesce(array_length(p_role_ids, 1), 0) = 0 then raise exception 'role_required' using errcode = '22023'; end if;
  perform app.assert_roles_in_org(p_org, p_role_ids);
  if p_branch is not null then perform app.assert_branch_in_org(p_branch, p_org); end if;
  perform app.assert_valid_pin(p_pin);
  v_email := app.staff_login_email(p_local);
  if exists (select 1 from auth.users where lower(email) = v_email) then
    raise exception 'login_name_taken' using errcode = '23505';
  end if;
  return v_email;
end $$;

-- Step 2 (as the administrator): attach the just-created system Auth user to the pharmacy.
create or replace function public.provision_staff_account(p_org uuid, p_user uuid, p_full_name text, p_role_ids uuid[], p_branch uuid, p_pin text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_email text; v_meta jsonb; v_created timestamptz; r uuid;
begin
  perform app.require_permission(p_org, 'staff.manage');
  if coalesce(array_length(p_role_ids, 1), 0) = 0 then raise exception 'role_required' using errcode = '22023'; end if;
  perform app.assert_roles_in_org(p_org, p_role_ids);
  if p_branch is not null then perform app.assert_branch_in_org(p_branch, p_org); end if;
  perform app.assert_valid_pin(p_pin);
  select lower(email), raw_app_meta_data, created_at into v_email, v_meta, v_created from auth.users where id = p_user;
  -- Only a brand-new system account on the staff domain, with no history, can be provisioned:
  -- an administrator can never attach (or set a PIN on) somebody else's existing account.
  if v_email is null or coalesce(v_meta ->> 'system_account', '') <> 'true'
     or v_email not like '%@' || app.staff_email_domain()
     or v_created < now() - interval '10 minutes'
     or exists (select 1 from public.staff_credentials where user_id = p_user)
     or exists (select 1 from public.memberships where user_id = p_user) then
    raise exception 'not_a_new_system_account' using errcode = '42501';
  end if;
  insert into public.memberships (org_id, user_id) values (p_org, p_user);
  foreach r in array p_role_ids loop
    insert into public.user_roles (org_id, user_id, role_id, branch_id, granted_by)
    values (p_org, p_user, r, p_branch, auth.uid()) on conflict do nothing;
  end loop;
  update public.profiles set full_name = trim(p_full_name), default_org_id = p_org where id = p_user;
  insert into public.staff_credentials (user_id, login_email, org_id, pin_hash, pin_set_by)
  values (p_user, v_email, p_org, extensions.crypt(p_pin, extensions.gen_salt('bf', 10)), auth.uid());
  perform app.audit(p_org, p_branch, 'staff.account_created', 'staff_credentials', p_user::text, v_email);
end $$;

-- Set a new PIN (also clears any lockout).
create or replace function public.reset_staff_pin(p_org uuid, p_user uuid, p_pin text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app.require_permission(p_org, 'staff.manage');
  perform app.assert_valid_pin(p_pin);
  if not exists (select 1 from public.staff_credentials c join public.memberships m on m.user_id = c.user_id and m.org_id = p_org
                 where c.user_id = p_user and c.org_id = p_org) then
    raise exception 'not_a_system_account' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.memberships where org_id = p_org and user_id = p_user and is_owner) and not app.is_org_owner(p_org) then
    raise exception 'permission_denied: only owners can change an owner' using errcode = '42501';
  end if;
  update public.staff_credentials
     set pin_hash = extensions.crypt(p_pin, extensions.gen_salt('bf', 10)), failed_attempts = 0, locked_until = null,
         pin_set_at = now(), pin_set_by = auth.uid()
   where user_id = p_user;
  perform app.audit(p_org, null, 'staff.pin_reset', 'staff_credentials', p_user::text, null);
end $$;

-- Login details for the staff list (never the PIN hash).
create or replace function public.list_staff_logins(p_org uuid)
returns table (user_id uuid, login_email text, locked_until timestamptz, last_login_at timestamptz, pin_set_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.require_permission(p_org, 'staff.view');
  return query select c.user_id, c.login_email, case when c.locked_until > now() then c.locked_until end, c.last_login_at, c.pin_set_at
    from public.staff_credentials c where c.org_id = p_org;
end $$;

-- PIN check used by the staff-auth Edge Function (service role only).
-- 5 wrong PINs lock the login for 15 minutes. Returns a result instead of raising so that
-- the attempt counter and audit trail are committed.
create or replace function public.verify_staff_pin(p_email text, p_pin text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare c public.staff_credentials%rowtype; v_status text; v_name text;
begin
  select * into c from public.staff_credentials where login_email = lower(trim(coalesce(p_email, ''))) for update;
  if not found then
    perform extensions.crypt(coalesce(p_pin, ''), extensions.gen_salt('bf', 10)); -- similar timing for unknown logins
    return jsonb_build_object('ok', false, 'code', 'invalid');
  end if;
  if c.locked_until > now() then
    return jsonb_build_object('ok', false, 'code', 'locked', 'until', c.locked_until);
  end if;
  if c.pin_hash <> extensions.crypt(coalesce(p_pin, ''), c.pin_hash) then
    update public.staff_credentials
       set failed_attempts = case when c.failed_attempts + 1 >= 5 then 0 else c.failed_attempts + 1 end,
           locked_until = case when c.failed_attempts + 1 >= 5 then now() + interval '15 minutes' end
     where user_id = c.user_id;
    insert into public.audit_events (org_id, actor_id, action, entity_type, entity_id, summary)
    values (c.org_id, c.user_id, case when c.failed_attempts + 1 >= 5 then 'staff.pin_locked' else 'staff.pin_failed' end,
            'staff_credentials', c.user_id::text, c.login_email);
    if c.failed_attempts + 1 >= 5 then
      return jsonb_build_object('ok', false, 'code', 'locked', 'until', now() + interval '15 minutes');
    end if;
    return jsonb_build_object('ok', false, 'code', 'invalid', 'remaining', 5 - (c.failed_attempts + 1));
  end if;
  select m.status::text into v_status from public.memberships m where m.user_id = c.user_id and m.org_id = c.org_id;
  if v_status is distinct from 'active' then
    return jsonb_build_object('ok', false, 'code', 'suspended');
  end if;
  update public.staff_credentials set failed_attempts = 0, locked_until = null, last_login_at = now() where user_id = c.user_id;
  select full_name into v_name from public.profiles where id = c.user_id;
  insert into public.audit_events (org_id, actor_id, action, entity_type, entity_id, summary)
  values (c.org_id, c.user_id, 'staff.pin_login', 'staff_credentials', c.user_id::text, c.login_email);
  return jsonb_build_object('ok', true, 'user_id', c.user_id, 'email', c.login_email, 'full_name', coalesce(v_name, ''));
end $$;

revoke all on function public.verify_staff_pin(text, text) from public, anon, authenticated;
grant execute on function public.verify_staff_pin(text, text) to service_role;
revoke all on function public.staff_login_available(uuid, text) from public, anon;
revoke all on function public.prepare_staff_account(uuid, text, text, uuid[], uuid, text) from public, anon;
revoke all on function public.provision_staff_account(uuid, uuid, text, uuid[], uuid, text) from public, anon;
revoke all on function public.reset_staff_pin(uuid, uuid, text) from public, anon;
revoke all on function public.list_staff_logins(uuid) from public, anon;
grant execute on function public.staff_login_available(uuid, text) to authenticated;
grant execute on function public.prepare_staff_account(uuid, text, text, uuid[], uuid, text) to authenticated;
grant execute on function public.provision_staff_account(uuid, uuid, text, uuid[], uuid, text) to authenticated;
grant execute on function public.reset_staff_pin(uuid, uuid, text) to authenticated;
grant execute on function public.list_staff_logins(uuid) to authenticated;
revoke all on function app.staff_email_domain() from public, anon, authenticated;
revoke all on function app.staff_login_email(text) from public, anon, authenticated;
revoke all on function app.assert_valid_pin(text) from public, anon, authenticated;
