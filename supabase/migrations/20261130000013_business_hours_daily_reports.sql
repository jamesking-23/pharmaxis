-- Business hours per branch and automated end-of-day reports.
-- A report for a pharmacy's local day becomes due `daily_report_delay_minutes` after
-- its last branch closes. A scheduled dispatcher (Edge Function `daily-reports`)
-- claims due reports exactly once per organisation and day and emails them.

create table public.branch_hours (
  branch_id uuid not null references public.branches (id) on delete cascade,
  org_id uuid not null references public.organisations (id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6), -- 0 = Sunday … 6 = Saturday
  is_closed boolean not null default false,
  opens_at time,
  closes_at time,
  primary key (branch_id, weekday),
  check (is_closed or (opens_at is not null and closes_at is not null and closes_at > opens_at))
);
alter table public.branch_hours enable row level security;
create policy branch_hours_select on public.branch_hours for select to authenticated
  using (org_id in (select app.user_org_ids()));

alter table public.organisation_settings
  add column if not exists daily_report_enabled boolean not null default false,
  add column if not exists daily_report_recipients text[] not null default '{}',
  add column if not exists daily_report_delay_minutes int not null default 30 check (daily_report_delay_minutes between 0 and 240);

create table public.daily_report_runs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  report_date date not null,
  status text not null check (status in ('pending', 'sent', 'failed', 'skipped_no_provider', 'skipped_no_recipients')),
  recipients text[] not null default '{}',
  payload jsonb not null,
  error text,
  attempts int not null default 0,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  unique (org_id, report_date)
);
alter table public.daily_report_runs enable row level security;
create policy daily_report_runs_select on public.daily_report_runs for select to authenticated
  using (app.has_permission_any_branch(org_id, 'settings.manage') or app.has_permission_any_branch(org_id, 'reports.view'));

-- Hours for one branch: [{weekday, is_closed, opens_at, closes_at}] (missing weekdays are cleared).
create or replace function public.set_branch_hours(p_branch uuid, p_hours jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v_org uuid := app.branch_org(p_branch); h jsonb;
begin
  if not (app.has_permission(v_org, 'branches.manage') or app.has_permission(v_org, 'settings.manage')) then
    raise exception 'permission_denied: branches.manage required' using errcode = '42501';
  end if;
  if jsonb_typeof(p_hours) <> 'array' then raise exception 'hours_must_be_array' using errcode = '22023'; end if;
  delete from public.branch_hours where branch_id = p_branch;
  for h in select * from jsonb_array_elements(p_hours) loop
    insert into public.branch_hours (branch_id, org_id, weekday, is_closed, opens_at, closes_at)
    values (p_branch, v_org, (h ->> 'weekday')::smallint, coalesce((h ->> 'is_closed')::boolean, false),
            case when coalesce((h ->> 'is_closed')::boolean, false) then null else nullif(h ->> 'opens_at', '')::time end,
            case when coalesce((h ->> 'is_closed')::boolean, false) then null else nullif(h ->> 'closes_at', '')::time end);
  end loop;
  perform app.audit(v_org, p_branch, 'branch.hours_updated', 'branches', p_branch::text);
end $$;

create or replace function public.set_daily_report_settings(p_org uuid, p_enabled boolean, p_recipients text[], p_delay_minutes int)
returns void language plpgsql security definer set search_path = '' as $$
declare r text; v_clean text[] := '{}';
begin
  perform app.require_permission(p_org, 'settings.manage');
  foreach r in array coalesce(p_recipients, '{}') loop
    r := lower(trim(r));
    continue when r = '';
    if r !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'invalid_email: %', r using errcode = '22023'; end if;
    if not r = any(v_clean) then v_clean := v_clean || r; end if;
  end loop;
  if array_length(v_clean, 1) > 10 then raise exception 'too_many_recipients' using errcode = '22023'; end if;
  if p_enabled and coalesce(array_length(v_clean, 1), 0) = 0 then raise exception 'recipients_required' using errcode = '22023'; end if;
  update public.organisation_settings
     set daily_report_enabled = p_enabled, daily_report_recipients = v_clean, daily_report_delay_minutes = coalesce(p_delay_minutes, 30)
   where org_id = p_org;
  perform app.audit(p_org, null, 'settings.daily_report_updated', 'organisation_settings', p_org::text,
                    case when p_enabled then 'enabled for ' || array_to_string(v_clean, ', ') else 'disabled' end);
end $$;

-- Local closing time of the organisation for a date: the latest closing time among
-- active branches open that weekday. Null when every branch is closed that day.
-- Organisations without configured hours default to 20:00.
create or replace function app.org_closing_at(p_org uuid, p_date date)
returns timestamptz language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz text := coalesce((select timezone from public.organisations where id = p_org), 'UTC');
  v_any boolean;
  v_close time;
begin
  select exists (select 1 from public.branch_hours h join public.branches b on b.id = h.branch_id where h.org_id = p_org and b.status = 'active') into v_any;
  if not v_any then return (p_date + time '20:00') at time zone v_tz; end if;
  select max(h.closes_at) into v_close
  from public.branch_hours h join public.branches b on b.id = h.branch_id
  where h.org_id = p_org and b.status = 'active' and h.weekday = extract(dow from p_date)::int and not h.is_closed;
  if v_close is null then return null; end if;
  return (p_date + v_close) at time zone v_tz;
end $$;

-- The report itself (no permission check: used by the dispatcher and by public.daily_report).
create or replace function app.build_daily_report(p_org uuid, p_date date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz text := coalesce((select timezone from public.organisations where id = p_org), 'UTC');
  v_from timestamptz := p_date::timestamp at time zone v_tz;
  v_to timestamptz := (p_date + 1)::timestamp at time zone v_tz;
  v_set public.organisation_settings%rowtype;
begin
  select * into v_set from public.organisation_settings where org_id = p_org;
  return jsonb_build_object(
    'organisation', (select jsonb_build_object('id', o.id, 'name', o.name, 'currency', o.currency_code, 'timezone', o.timezone) from public.organisations o where o.id = p_org),
    'date', p_date,
    'generated_at', now(),
    'sales', (select jsonb_build_object('count', count(*), 'total', coalesce(sum(total), 0), 'discounts', coalesce(sum(discount_total), 0),
                                         'tax', coalesce(sum(tax_total), 0), 'average', coalesce(round(avg(total), 2), 0),
                                         'offline', count(*) filter (where origin = 'offline'))
              from public.sales where org_id = p_org and sold_at >= v_from and sold_at < v_to),
    'refunds', (select jsonb_build_object('count', count(*), 'total', coalesce(sum(total), 0))
                from public.refunds where org_id = p_org and created_at >= v_from and created_at < v_to),
    'gross_profit', (select jsonb_build_object(
                        'revenue', coalesce(sum(l.credit - l.debit) filter (where a.system_key in ('sales_revenue', 'sales_returns')), 0),
                        'cogs', coalesce(sum(l.debit - l.credit) filter (where a.system_key = 'cost_of_goods_sold'), 0))
                     from public.journal_lines l join public.journal_entries e on e.id = l.entry_id join public.accounts a on a.id = l.account_id
                     where e.org_id = p_org and e.entry_date = p_date and a.system_key in ('sales_revenue', 'sales_returns', 'cost_of_goods_sold')),
    'payments', coalesce((select jsonb_agg(x order by x.amount desc) from (
                  select pm.name, sum(p.amount) as amount, count(*) as count
                  from public.payments p join public.sales s on s.id = p.sale_id join public.payment_methods pm on pm.id = p.payment_method_id
                  where s.org_id = p_org and s.sold_at >= v_from and s.sold_at < v_to group by pm.name) x), '[]'::jsonb),
    'branches', coalesce((select jsonb_agg(x order by x.total desc) from (
                  select b.name, b.code, count(s.id) as count, coalesce(sum(s.total), 0) as total
                  from public.branches b left join public.sales s on s.branch_id = b.id and s.sold_at >= v_from and s.sold_at < v_to
                  where b.org_id = p_org and b.status = 'active' group by b.id) x), '[]'::jsonb),
    'top_products', coalesce((select jsonb_agg(x) from (
                  select si.product_name as name, sum(si.base_qty) as qty, sum(si.line_total) as revenue
                  from public.sale_items si join public.sales s on s.id = si.sale_id
                  where s.org_id = p_org and s.sold_at >= v_from and s.sold_at < v_to
                  group by si.product_name order by sum(si.line_total) desc limit 5) x), '[]'::jsonb),
    'cash_sessions', coalesce((select jsonb_agg(x) from (
                  select cs.session_number, pr.full_name as cashier, cs.expected_cash, cs.counted_cash, cs.variance
                  from public.cash_sessions cs left join public.profiles pr on pr.id = cs.opened_by
                  where cs.org_id = p_org and cs.closed_at >= v_from and cs.closed_at < v_to order by abs(coalesce(cs.variance, 0)) desc) x), '[]'::jsonb),
    'open_cash_sessions', (select count(*) from public.cash_sessions where org_id = p_org and status = 'open'),
    'low_stock', (select count(*) from public.products p
                  where p.org_id = p_org and p.status = 'active' and p.reorder_level > 0
                    and coalesce((select sum(b.qty_on_hand) from public.batches b where b.product_id = p.id and b.status = 'available'
                                  and (b.expiry_date is null or b.expiry_date > p_date)), 0) <= p.reorder_level),
    'expiring_30_days', (select count(*) from public.batches b where b.org_id = p_org and b.qty_on_hand > 0 and b.status = 'available'
                         and b.expiry_date > p_date and b.expiry_date <= p_date + 30),
    'expired_in_stock', (select count(*) from public.batches b where b.org_id = p_org and b.qty_on_hand > 0 and b.status <> 'disposed' and b.expiry_date <= p_date),
    'pending_approvals', (select count(*) from public.stock_adjustments where org_id = p_org and status = 'pending_approval')
                       + (select count(*) from public.purchase_orders where org_id = p_org and status = 'pending_approval')
                       + (select count(*) from public.stocktakes where org_id = p_org and status = 'submitted'),
    'open_sync_conflicts', (select count(*) from public.sync_conflicts where org_id = p_org and status = 'open'),
    'expenses', (select coalesce(sum(amount), 0) from public.expenses where org_id = p_org and expense_date = p_date and status = 'posted')
  );
end $$;

-- In-app preview / history for authorised users.
create or replace function public.daily_report(p_org uuid, p_date date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.require_any(p_org, null, array['reports.view', 'finance.view', 'settings.manage']);
  return app.build_daily_report(p_org, p_date);
end $$;

-- Dispatcher (service role only): claims every report that is due and not yet claimed.
-- Looks back one day so a report is still sent if the dispatcher was down at closing time.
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
      on conflict (org_id, report_date) do nothing
      returning * into v_run;
      if found and v_run.status = 'pending' then return next v_run; end if;
    end loop;
  end loop;
  -- Retry failed sends (up to 5 attempts within a day).
  return query update public.daily_report_runs set status = 'pending'
               where status = 'failed' and attempts < 5 and created_at > now() - interval '1 day'
               returning *;
end $$;

create or replace function public.complete_daily_report_run(p_id uuid, p_status text, p_error text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_status not in ('sent', 'failed', 'skipped_no_provider') then raise exception 'invalid_status' using errcode = '22023'; end if;
  update public.daily_report_runs
     set status = p_status, error = p_error, attempts = attempts + 1, sent_at = case when p_status = 'sent' then now() end
   where id = p_id;
end $$;

revoke execute on function public.set_branch_hours(uuid, jsonb), public.set_daily_report_settings(uuid, boolean, text[], int),
  app.org_closing_at(uuid, date), app.build_daily_report(uuid, date), public.daily_report(uuid, date),
  public.claim_due_daily_reports(), public.complete_daily_report_run(uuid, text, text) from anon, public, authenticated;
grant execute on function public.set_branch_hours(uuid, jsonb), public.set_daily_report_settings(uuid, boolean, text[], int),
  public.daily_report(uuid, date) to authenticated;
grant execute on function public.set_branch_hours(uuid, jsonb), public.set_daily_report_settings(uuid, boolean, text[], int),
  app.org_closing_at(uuid, date), app.build_daily_report(uuid, date), public.daily_report(uuid, date),
  public.claim_due_daily_reports(), public.complete_daily_report_run(uuid, text, text) to service_role;
