-- Only owners create branches; staff PIN logins (system accounts) cannot create pharmacies.
-- Staff PIN logins also cannot change their password: the owner manages their PIN.

create or replace function app.is_system_account(p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select (u.raw_app_meta_data ->> 'system_account')::boolean from auth.users u where u.id = p_user), false);
$$;
revoke all on function app.is_system_account(uuid) from public;
grant execute on function app.is_system_account(uuid) to authenticated, service_role;

-- New branches: owners only. Editing and (de)activating still need branches.manage.
drop policy if exists branches_insert on public.branches;
create policy branches_insert on public.branches for insert to authenticated
  with check (app.is_org_owner(org_id));

create or replace function public.create_organisation(
  p_name text, p_branch_name text, p_branch_code text,
  p_country_code text default 'UG', p_currency_code text default 'UGX', p_timezone text default 'Africa/Kampala',
  p_phone text default null, p_email text default null, p_address text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_org uuid; v_branch uuid; v_owner_role uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if app.is_system_account(auth.uid()) then
    raise exception 'permission_denied: staff logins cannot create a pharmacy' using errcode = '42501';
  end if;
  if (select count(*) from public.memberships where user_id = auth.uid() and is_owner) >= 5 then
    raise exception 'organisation_limit_reached' using errcode = 'P0001';
  end if;
  insert into public.organisations (name, country_code, currency_code, timezone, phone, email, address, created_by)
  values (trim(p_name), upper(p_country_code), upper(p_currency_code), p_timezone, p_phone, p_email, p_address, auth.uid())
  returning id into v_org;
  perform app.bootstrap_organisation(v_org);
  insert into public.branches (org_id, code, name, phone, email, address)
  values (v_org, upper(trim(p_branch_code)), trim(p_branch_name), p_phone, p_email, p_address)
  returning id into v_branch;
  insert into public.memberships (org_id, user_id, is_owner, job_title) values (v_org, auth.uid(), true, 'Owner');
  select id into v_owner_role from public.roles where org_id = v_org and template_code = 'owner';
  insert into public.user_roles (org_id, user_id, role_id, granted_by) values (v_org, auth.uid(), v_owner_role, auth.uid());
  update public.profiles set default_org_id = coalesce(default_org_id, v_org) where id = auth.uid();
  perform app.audit(v_org, v_branch, 'organisation.created', 'organisations', v_org::text, trim(p_name));
  return v_org;
end $$;
