-- Platform console (access gate step 3): recent activity of one pharmacy for PharmAxis admins.
-- Admins are not members of the pharmacies, so they cannot read audit_events directly. This returns
-- the action, the one-line summary, who and when; never before/after data or patient details.
create or replace function public.platform_org_activity(p_org uuid, p_limit int default 50)
returns table (created_at timestamptz, action text, entity_type text, summary text, actor_name text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.require_platform_admin();
  return query
  select a.created_at, a.action, a.entity_type, a.summary, p.full_name
    from public.audit_events a left join public.profiles p on p.id = a.actor_id
   where a.org_id = p_org
   order by a.created_at desc
   limit least(greatest(coalesce(p_limit, 50), 1), 200);
end $$;
revoke all on function public.platform_org_activity(uuid, int) from public, anon;
grant execute on function public.platform_org_activity(uuid, int) to authenticated;
