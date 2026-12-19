-- Migration 0033: "Send report now" for the end-of-day email.
--
-- Someone who can view reports (or manage settings) asks for today's report so far. The request is
-- recorded as an on-demand run (kind = 'on_demand'), separate from the one scheduled run per day, so
-- the evening report is still sent. The daily-reports Edge Function sends it at once; if that call
-- does not get through, the 15-minute scheduler picks it up. Recipients: the report's recipients,
-- or, when none are set, the requester's own email. At most one request per pharmacy every 5 minutes
-- (the free email plan has a small daily quota).

alter table public.daily_report_runs
  add column if not exists kind text not null default 'scheduled' check (kind in ('scheduled', 'on_demand')),
  add column if not exists requested_by uuid references auth.users (id) on delete set null,
  add column if not exists requested_by_profile uuid references public.profiles (id) on delete set null;

-- One scheduled run per day; on-demand runs may be many.
alter table public.daily_report_runs drop constraint if exists daily_report_runs_org_id_report_date_key;
create unique index if not exists daily_report_runs_one_scheduled_per_day
  on public.daily_report_runs (org_id, report_date) where kind = 'scheduled';

-- 'sending': claimed by a sender (avoids a second send of the same run).
alter table public.daily_report_runs drop constraint if exists daily_report_runs_status_check;
alter table public.daily_report_runs add constraint daily_report_runs_status_check
  check (status in ('pending', 'sending', 'sent', 'failed', 'skipped_no_provider', 'skipped_no_recipients'));

create or replace function public.request_daily_report_now(p_org uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_recipients text[];
  v_email text;
  v_today date;
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  perform app.require_any(p_org, null, array['reports.view', 'settings.manage']);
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
  v_today := app.org_today(p_org);
  insert into public.daily_report_runs (org_id, report_date, status, recipients, payload, kind, requested_by, requested_by_profile)
  values (p_org, v_today, 'pending', v_recipients, app.build_daily_report(p_org, v_today) || jsonb_build_object('on_demand', true),
          'on_demand', auth.uid(), auth.uid())
  returning id into v_id;
  perform app.audit(p_org, null, 'daily_report.requested', 'daily_report_runs', v_id::text, array_to_string(v_recipients, ', '));
  return v_id;
end $$;

-- Sender (service role): claim one pending run so it is sent once.
create or replace function public.claim_daily_report_run(p_id uuid)
returns setof public.daily_report_runs language sql security definer set search_path = '' as $$
  update public.daily_report_runs set status = 'sending' where id = p_id and status = 'pending' returning *;
$$;

-- As in migration 0013, plus: the scheduled insert targets the partial unique index, and on-demand
-- requests the Edge Function did not send right away (over a minute old) are claimed here.
create or replace function public.claim_due_daily_reports()
returns setof public.daily_report_runs language plpgsql security definer set search_path = '' as $$
declare o record; d date; v_close timestamptz; v_run public.daily_report_runs%rowtype;
begin
  for o in select s.org_id, s.daily_report_recipients, s.daily_report_delay_minutes, org.timezone
           from public.organisation_settings s join public.organisations org on org.id = s.org_id
           where s.daily_report_enabled loop
    foreach d in array array[(now() at time zone o.timezone)::date - 1, (now() at time zone o.timezone)::date] loop
      v_close := app.org_closing_at(o.org_id, d);
      continue when v_close is null or now() < v_close + make_interval(mins => o.daily_report_delay_minutes);
      insert into public.daily_report_runs (org_id, report_date, status, recipients, payload)
      values (o.org_id, d, case when coalesce(array_length(o.daily_report_recipients, 1), 0) = 0 then 'skipped_no_recipients' else 'pending' end,
              o.daily_report_recipients, app.build_daily_report(o.org_id, d))
      on conflict (org_id, report_date) where kind = 'scheduled' do nothing
      returning * into v_run;
      if found and v_run.status = 'pending' then return next v_run; end if;
    end loop;
  end loop;
  return query update public.daily_report_runs set status = 'sending'
               where kind = 'on_demand' and status = 'pending' and created_at < now() - interval '1 minute'
               returning *;
  -- Retry failed sends (up to 5 attempts within a day).
  return query update public.daily_report_runs set status = 'pending'
               where status = 'failed' and attempts < 5 and created_at > now() - interval '1 day'
               returning *;
end $$;

revoke all on function public.request_daily_report_now(uuid) from public, anon;
grant execute on function public.request_daily_report_now(uuid) to authenticated;
revoke all on function public.claim_daily_report_run(uuid), public.claim_due_daily_reports() from public, anon, authenticated;
grant execute on function public.claim_daily_report_run(uuid), public.claim_due_daily_reports() to service_role;
