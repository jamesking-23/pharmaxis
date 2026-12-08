-- Ownership follows the Owner role.
-- Before this, changing a co-owner's roles (e.g. Owner -> Cashier) left memberships.is_owner = true, so the
-- person kept every permission (app.has_permission treats owners as all-powerful) and the staff list still
-- showed "Owner". Now set_member_roles keeps is_owner in step with an organisation-wide Owner role.

create or replace function public.set_member_roles(p_org uuid, p_user uuid, p_assignments jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  a jsonb;
  v_roles uuid[];
  v_before jsonb;
  v_owner_role uuid;
  v_was_owner boolean;
  v_now_owner boolean;
begin
  perform app.require_permission(p_org, 'staff.manage');
  select is_owner into v_was_owner from public.memberships where org_id = p_org and user_id = p_user;
  if not found then
    raise exception 'not_a_member' using errcode = 'P0002';
  end if;
  if p_user = auth.uid() and not app.is_org_owner(p_org) then
    raise exception 'cannot_change_own_roles' using errcode = '42501';
  end if;
  if v_was_owner and not app.is_org_owner(p_org) then
    raise exception 'permission_denied: only owners can change an owner' using errcode = '42501';
  end if;
  perform app.guard_principal_owner(p_org, p_user);
  select array_agg((x ->> 'role_id')::uuid) into v_roles from jsonb_array_elements(p_assignments) x;
  perform app.assert_roles_in_org(p_org, coalesce(v_roles, '{}'));

  select id into v_owner_role from public.roles where org_id = p_org and template_code = 'owner';
  if exists (select 1 from jsonb_array_elements(p_assignments) x
             where (x ->> 'role_id')::uuid = v_owner_role and nullif(x ->> 'branch_id', '') is not null) then
    raise exception 'owner_role_must_be_org_wide: the Owner role cannot be limited to one branch' using errcode = '22023';
  end if;
  v_now_owner := exists (select 1 from jsonb_array_elements(p_assignments) x where (x ->> 'role_id')::uuid = v_owner_role);

  if v_was_owner and not v_now_owner then
    if app.is_principal_owner(p_org, p_user) then
      raise exception 'principal_owner_must_stay_owner: transfer ownership first' using errcode = 'P0001';
    end if;
    if app.active_owner_count(p_org) <= 1 then
      raise exception 'last_owner_cannot_be_removed' using errcode = 'P0001';
    end if;
  end if;

  select jsonb_agg(jsonb_build_object('role_id', role_id, 'branch_id', branch_id)) into v_before from public.user_roles where org_id = p_org and user_id = p_user;
  delete from public.user_roles where org_id = p_org and user_id = p_user;
  for a in select * from jsonb_array_elements(p_assignments) loop
    if nullif(a ->> 'branch_id', '') is not null then perform app.assert_branch_in_org((a ->> 'branch_id')::uuid, p_org); end if;
    insert into public.user_roles (org_id, user_id, role_id, branch_id, granted_by)
    values (p_org, p_user, (a ->> 'role_id')::uuid, nullif(a ->> 'branch_id', '')::uuid, auth.uid()) on conflict do nothing;
  end loop;

  if v_now_owner is distinct from v_was_owner then
    update public.memberships set is_owner = v_now_owner where org_id = p_org and user_id = p_user;
    perform app.audit(p_org, null, case when v_now_owner then 'organisation.co_owner_added' else 'organisation.owner_removed' end,
                      'memberships', p_user::text);
  end if;
  perform app.audit(p_org, null, 'staff.roles_changed', 'user_roles', p_user::text, null, v_before, p_assignments);
end $$;

-- Repair members whose roles were changed away from Owner before this fix: they no longer hold an
-- organisation-wide Owner role but were still flagged as owners. The original owner is never changed,
-- and no organisation is left without an active owner.
with stale as (
  select m.id, m.org_id
    from public.memberships m
    join public.organisations o on o.id = m.org_id
   where m.is_owner
     and m.user_id is distinct from o.principal_owner_id
     and not exists (select 1 from public.user_roles ur join public.roles r on r.id = ur.role_id
                      where ur.org_id = m.org_id and ur.user_id = m.user_id and r.template_code = 'owner' and ur.branch_id is null)
     and exists (select 1 from public.memberships k
                  where k.org_id = m.org_id and k.id <> m.id and k.is_owner and k.status = 'active'
                    and exists (select 1 from public.user_roles ur join public.roles r on r.id = ur.role_id
                                 where ur.org_id = k.org_id and ur.user_id = k.user_id and r.template_code = 'owner' and ur.branch_id is null))
)
update public.memberships m set is_owner = false from stale where m.id = stale.id;
