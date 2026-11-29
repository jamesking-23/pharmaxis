-- Membership lifecycle for multi-pharmacy accounts: transfer ownership (or add a
-- co-owner), leave an organisation, remove a member. Every organisation must keep
-- at least one active owner; all changes are audited.

create or replace function app.active_owner_count(p_org uuid)
returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.memberships where org_id = p_org and is_owner and status = 'active';
$$;

-- Make p_user an owner. With p_keep_current_owner = false the caller steps down to
-- administrator (a true transfer); with true the organisation gains a co-owner.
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
  end if;
  perform app.audit(p_org, null, case when p_keep_current_owner then 'organisation.co_owner_added' else 'organisation.ownership_transferred' end,
                    'memberships', p_user::text);
end $$;

-- The signed-in user leaves an organisation. The last remaining owner cannot leave
-- (transfer ownership first), so no organisation is ever orphaned.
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
end $$;

-- Remove another member's access entirely. Their past transactions keep referencing
-- their profile, so history is unaffected; they can be re-invited later.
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
  perform app.audit(p_org, null, 'staff.removed', 'memberships', p_user::text, p_reason);
  delete from public.user_roles where org_id = p_org and user_id = p_user;
  delete from public.memberships where id = v.id;
  update public.profiles set default_org_id = null where id = p_user and default_org_id = p_org;
  update public.staff_invitations set status = 'revoked' where org_id = p_org and status = 'pending'
    and lower(email) = (select lower(email) from public.profiles where id = p_user);
end $$;

-- Suspending the last active owner would lock everyone out of administration.
create or replace function public.set_member_status(p_org uuid, p_user uuid, p_status public.membership_status)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.memberships%rowtype;
begin
  perform app.require_permission(p_org, 'staff.manage');
  select * into v from public.memberships where org_id = p_org and user_id = p_user for update;
  if not found then raise exception 'not_a_member' using errcode = 'P0002'; end if;
  if p_user = auth.uid() then raise exception 'cannot_change_own_status' using errcode = '42501'; end if;
  if v.is_owner and not app.is_org_owner(p_org) then raise exception 'permission_denied' using errcode = '42501'; end if;
  if v.is_owner and p_status <> 'active' and app.active_owner_count(p_org) <= 1 then
    raise exception 'last_owner_cannot_be_suspended' using errcode = 'P0001';
  end if;
  update public.memberships set status = p_status where id = v.id;
  perform app.audit(p_org, null, 'staff.status_changed', 'memberships', p_user::text, p_status::text);
end $$;

-- Remember the organisation a user last worked in (used by web and Android to restore context).
create or replace function public.set_default_organisation(p_org uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not app.is_org_member(p_org) then raise exception 'permission_denied' using errcode = '42501'; end if;
  update public.profiles set default_org_id = p_org where id = auth.uid();
end $$;

revoke execute on function app.active_owner_count(uuid), public.transfer_ownership(uuid, uuid, boolean), public.leave_organisation(uuid),
  public.remove_member(uuid, uuid, text), public.set_member_status(uuid, uuid, public.membership_status), public.set_default_organisation(uuid) from anon, public;
grant execute on function app.active_owner_count(uuid), public.transfer_ownership(uuid, uuid, boolean), public.leave_organisation(uuid),
  public.remove_member(uuid, uuid, text), public.set_member_status(uuid, uuid, public.membership_status), public.set_default_organisation(uuid) to authenticated, service_role;
