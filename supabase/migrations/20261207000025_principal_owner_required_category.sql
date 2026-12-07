-- 1) The principal (original) owner. Co-owners added later can run the pharmacy but
--    cannot remove, suspend, re-role, reset the PIN of, or change the photo of the
--    principal owner. Only the principal owner can hand that position on, by a full
--    ownership transfer.
-- 2) Every new product must have a category. Existing uncategorised products keep
--    working, but a product's category can no longer be cleared.

-- ── 1. Principal owner ──────────────────────────────────────────────────────────
alter table public.organisations add column principal_owner_id uuid references auth.users (id) on delete set null;
alter table public.organisations add constraint organisations_principal_owner_profile_fkey
  foreign key (principal_owner_id) references public.profiles (id) on delete set null;

-- Backfill: the creator when still an owner, otherwise the longest-standing owner.
update public.organisations o
   set principal_owner_id = coalesce(
     (select m.user_id from public.memberships m where m.org_id = o.id and m.user_id = o.created_by and m.is_owner),
     (select m.user_id from public.memberships m where m.org_id = o.id and m.is_owner order by m.created_at, m.id limit 1));

create or replace function app.set_principal_owner_default()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.principal_owner_id := coalesce(new.principal_owner_id, new.created_by, auth.uid());
  return new;
end $$;
create trigger organisations_principal_owner before insert on public.organisations
  for each row execute function app.set_principal_owner_default();

create or replace function app.is_principal_owner(p_org uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.organisations where id = p_org and principal_owner_id = p_user);
$$;

-- Raise when someone other than the principal owner tries to act on the principal owner.
create or replace function app.guard_principal_owner(p_org uuid, p_user uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if p_user is distinct from auth.uid() and app.is_principal_owner(p_org, p_user) then
    raise exception 'principal_owner_protected: the original owner can only be changed by themselves' using errcode = '42501';
  end if;
end $$;

create or replace function public.transfer_ownership(p_org uuid, p_user uuid, p_keep_current_owner boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_target public.memberships%rowtype;
  v_owner_role uuid;
  v_admin_role uuid;
begin
  if not app.is_org_owner(p_org) then
    raise exception 'permission_denied: only an owner can transfer ownership' using errcode = '42501';
  end if;
  if p_user = auth.uid() then raise exception 'already_owner' using errcode = '22023'; end if;
  select * into v_target from public.memberships where org_id = p_org and user_id = p_user for update;
  if not found then raise exception 'not_a_member' using errcode = 'P0002'; end if;
  if v_target.status <> 'active' then raise exception 'member_not_active' using errcode = 'P0001'; end if;
  select id into v_owner_role from public.roles where org_id = p_org and template_code = 'owner';
  select id into v_admin_role from public.roles where org_id = p_org and template_code = 'administrator';

  update public.memberships set is_owner = true where id = v_target.id;
  insert into public.user_roles (org_id, user_id, role_id, granted_by)
  values (p_org, p_user, v_owner_role, auth.uid()) on conflict do nothing;

  if not p_keep_current_owner then
    update public.memberships set is_owner = false where org_id = p_org and user_id = auth.uid();
    delete from public.user_roles where org_id = p_org and user_id = auth.uid() and role_id = v_owner_role;
    if v_admin_role is not null then
      insert into public.user_roles (org_id, user_id, role_id, granted_by)
      values (p_org, auth.uid(), v_admin_role, auth.uid()) on conflict do nothing;
    end if;
    -- A full transfer by the principal owner hands the principal position on.
    update public.organisations set principal_owner_id = p_user where id = p_org and principal_owner_id = auth.uid();
  end if;
  perform app.audit(p_org, null, case when p_keep_current_owner then 'organisation.co_owner_added' else 'organisation.ownership_transferred' end,
                    'memberships', p_user::text);
end $$;

create or replace function public.leave_organisation(p_org uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.memberships%rowtype;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select * into v from public.memberships where org_id = p_org and user_id = auth.uid() for update;
  if not found then raise exception 'not_a_member' using errcode = 'P0002'; end if;
  if v.is_owner and app.active_owner_count(p_org) <= 1 then
    raise exception 'last_owner_cannot_leave: transfer ownership first' using errcode = 'P0001';
  end if;
  perform app.audit(p_org, null, 'staff.left', 'memberships', auth.uid()::text);
  delete from public.user_roles where org_id = p_org and user_id = auth.uid();
  delete from public.memberships where id = v.id;
  update public.profiles set default_org_id = null where id = auth.uid() and default_org_id = p_org;
  -- The principal owner leaving passes the position to the longest-standing remaining owner.
  update public.organisations o set principal_owner_id =
    (select m.user_id from public.memberships m where m.org_id = p_org and m.is_owner and m.status = 'active' order by m.created_at, m.id limit 1)
   where o.id = p_org and o.principal_owner_id = auth.uid();
end $$;

create or replace function public.remove_member(p_org uuid, p_user uuid, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.memberships%rowtype;
begin
  perform app.require_permission(p_org, 'staff.manage');
  if p_user = auth.uid() then raise exception 'use_leave_organisation' using errcode = '22023'; end if;
  select * into v from public.memberships where org_id = p_org and user_id = p_user for update;
  if not found then raise exception 'not_a_member' using errcode = 'P0002'; end if;
  if v.is_owner then
    if not app.is_org_owner(p_org) then
      raise exception 'permission_denied: only an owner can remove an owner' using errcode = '42501';
    end if;
    if app.active_owner_count(p_org) <= 1 then raise exception 'last_owner_cannot_be_removed' using errcode = 'P0001'; end if;
  end if;
  perform app.guard_principal_owner(p_org, p_user);
  perform app.audit(p_org, null, 'staff.removed', 'memberships', p_user::text, p_reason);
  delete from public.user_roles where org_id = p_org and user_id = p_user;
  delete from public.memberships where id = v.id;
  update public.profiles set default_org_id = null where id = p_user and default_org_id = p_org;
  update public.staff_invitations set status = 'revoked' where org_id = p_org and status = 'pending'
    and lower(email) = (select lower(email) from public.profiles where id = p_user);
end $$;

create or replace function public.set_member_status(p_org uuid, p_user uuid, p_status public.membership_status)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.memberships%rowtype;
begin
  perform app.require_permission(p_org, 'staff.manage');
  select * into v from public.memberships where org_id = p_org and user_id = p_user for update;
  if not found then raise exception 'not_a_member' using errcode = 'P0002'; end if;
  if p_user = auth.uid() then raise exception 'cannot_change_own_status' using errcode = '42501'; end if;
  if v.is_owner and not app.is_org_owner(p_org) then raise exception 'permission_denied' using errcode = '42501'; end if;
  perform app.guard_principal_owner(p_org, p_user);
  if v.is_owner and p_status <> 'active' and app.active_owner_count(p_org) <= 1 then
    raise exception 'last_owner_cannot_be_suspended' using errcode = 'P0001';
  end if;
  update public.memberships set status = p_status where id = v.id;
  perform app.audit(p_org, null, 'staff.status_changed', 'memberships', p_user::text, p_status::text);
end $$;

create or replace function public.set_member_roles(p_org uuid, p_user uuid, p_assignments jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare a jsonb; v_roles uuid[]; v_before jsonb;
begin
  perform app.require_permission(p_org, 'staff.manage');
  if not exists (select 1 from public.memberships where org_id = p_org and user_id = p_user) then
    raise exception 'not_a_member' using errcode = 'P0002';
  end if;
  if p_user = auth.uid() and not app.is_org_owner(p_org) then
    raise exception 'cannot_change_own_roles' using errcode = '42501';
  end if;
  if exists (select 1 from public.memberships where org_id = p_org and user_id = p_user and is_owner) and not app.is_org_owner(p_org) then
    raise exception 'permission_denied: only owners can change an owner' using errcode = '42501';
  end if;
  perform app.guard_principal_owner(p_org, p_user);
  select array_agg((x ->> 'role_id')::uuid) into v_roles from jsonb_array_elements(p_assignments) x;
  perform app.assert_roles_in_org(p_org, coalesce(v_roles, '{}'));
  select jsonb_agg(jsonb_build_object('role_id', role_id, 'branch_id', branch_id)) into v_before from public.user_roles where org_id = p_org and user_id = p_user;
  delete from public.user_roles where org_id = p_org and user_id = p_user;
  for a in select * from jsonb_array_elements(p_assignments) loop
    if nullif(a ->> 'branch_id', '') is not null then perform app.assert_branch_in_org((a ->> 'branch_id')::uuid, p_org); end if;
    insert into public.user_roles (org_id, user_id, role_id, branch_id, granted_by)
    values (p_org, p_user, (a ->> 'role_id')::uuid, nullif(a ->> 'branch_id', '')::uuid, auth.uid()) on conflict do nothing;
  end loop;
  perform app.audit(p_org, null, 'staff.roles_changed', 'user_roles', p_user::text, null, v_before, p_assignments);
end $$;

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
  perform app.guard_principal_owner(p_org, p_user);
  update public.staff_credentials
     set pin_hash = extensions.crypt(p_pin, extensions.gen_salt('bf', 10)), failed_attempts = 0, locked_until = null,
         pin_set_at = now(), pin_set_by = auth.uid()
   where user_id = p_user;
  perform app.audit(p_org, null, 'staff.pin_reset', 'staff_credentials', p_user::text, null);
end $$;

-- Photos: the principal owner's photo only by themselves.
create or replace function app.can_manage_profile(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_user = auth.uid() or exists (
    select 1 from public.memberships m
    where m.user_id = p_user
      and app.has_permission_any_branch(m.org_id, 'staff.manage')
      and (not m.is_owner or app.is_org_owner(m.org_id))
      and not app.is_principal_owner(m.org_id, p_user));
$$;

revoke execute on function app.is_principal_owner(uuid, uuid), app.guard_principal_owner(uuid, uuid) from anon, public;
grant execute on function app.is_principal_owner(uuid, uuid), app.guard_principal_owner(uuid, uuid) to authenticated, service_role;

-- ── 2. Category required for new products ───────────────────────────────────────
-- Applies to every change made by a signed-in user (the API, imports, the apps).
-- Maintenance scripts running without a user are not affected.
create or replace function app.require_product_category()
returns trigger language plpgsql set search_path = '' as $$
begin
  -- Non-members are left to row-level security, which rejects them.
  if new.category_id is null and auth.uid() is not null and app.is_org_member(new.org_id)
     and (tg_op = 'INSERT' or old.category_id is not null) then
    raise exception 'category_required: choose a category for %', new.name using errcode = '23502';
  end if;
  return new;
end $$;
revoke execute on function app.require_product_category(), app.set_principal_owner_default() from anon, public;

create trigger products_require_category before insert or update of category_id on public.products
  for each row execute function app.require_product_category();
