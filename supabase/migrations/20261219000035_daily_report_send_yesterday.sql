-- Migration 0035: "Send report now" can send yesterday's full report as well as today's so far.
-- Just after midnight a new day starts, so today's report is nearly empty; the requester can pick
-- yesterday instead. Only today or yesterday (pharmacy local time) are accepted. Yesterday's report is a
-- complete day, so it is not marked "so far". The 5-minute limit and the recipients rule are unchanged.

drop function if exists public.request_daily_report_now(uuid);

create or replace function public.request_daily_report_now(p_org uuid, p_date date default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_recipients text[];
  v_email text;
  v_today date;
  v_day date;
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  perform app.require_any(p_org, null, array['reports.view', 'settings.manage']);
  v_today := app.org_today(p_org);
  v_day := coalesce(p_date, v_today);
  if v_day not in (v_today, v_today - 1) then
    raise exception 'report_day_not_allowed' using errcode = '22023';
  end if;
  if exists (select 1 from public.daily_report_runs
             where org_id = p_org and kind = 'on_demand' and created_at > now() - interval '5 minutes') then
    raise exception 'report_recently_requested' using errcode = '22023';
  end if;
  select daily_report_recipients into v_recipients from public.organisation_settings where org_id = p_org;
  if coalesce(array_length(v_recipients, 1), 0) = 0 then
    select lower(email) into v_email from public.profiles where id = auth.uid();
    if v_email is null or v_email like '%@pharmaxis.shop' or v_email like '%.local' then
      raise exception 'no_report_recipients' using errcode = '22023';
    end if;
    v_recipients := array[v_email];
  end if;
  insert into public.daily_report_runs (org_id, report_date, status, recipients, payload, kind, requested_by, requested_by_profile)
  values (p_org, v_day, 'pending', v_recipients,
          app.build_daily_report(p_org, v_day) || jsonb_build_object('on_demand', v_day = v_today),
          'on_demand', auth.uid(), auth.uid())
  returning id into v_id;
  perform app.audit(p_org, null, 'daily_report.requested', 'daily_report_runs', v_id::text,
                    v_day::text || ': ' || array_to_string(v_recipients, ', '));
  return v_id;
end $$;

revoke all on function public.request_daily_report_now(uuid, date) from public, anon;
grant execute on function public.request_daily_report_now(uuid, date) to authenticated;
