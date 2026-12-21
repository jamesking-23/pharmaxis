-- Pharmacy access gate (design: "PharmAxis: approving new pharmacies and monitoring activity", step 1).
--
-- Every pharmacy has an access status: trial, active or suspended. "Pending payment" is not stored;
-- it is derived when the trial or the paid period has ended. Only a pharmacy that may write can sell,
-- receive stock or change business data. Reading, exporting, logging in and support always work.
--
-- Enforcement is one trigger function attached to every business table that carries org_id, so a
-- direct Data API call or any RPC is gated the same way. Writes made by other triggers (ledger, audit,
-- price history) ride on the gated statement that caused them. Service-role and database-owner work
-- (migrations, edge functions, tests' admin connection) is not gated.
--
-- Only PharmAxis platform admins (platform_staff.role = 'admin') change access, through the
-- platform_* RPCs below. Every change is logged in platform_actions and the pharmacy's audit trail.

-- ---------------------------------------------------------------------------------------------
-- Settings the platform owner controls
-- ---------------------------------------------------------------------------------------------
create table public.platform_settings (
  id boolean primary key default true check (id),
  trial_days int not null default 14 check (trial_days between 1 and 365),
  offline_grace_hours int not null default 72 check (offline_grace_hours between 0 and 336),
  payment_instructions text,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.platform_settings add constraint platform_settings_updated_by_profile_fkey
  foreign key (updated_by) references public.profiles (id) on delete set null;
insert into public.platform_settings (id) values (true);
alter table public.platform_settings enable row level security;
revoke all on public.platform_settings from anon, authenticated;
-- Read through my_org_access / platform_get_settings only.

-- ---------------------------------------------------------------------------------------------
-- Access columns on organisations
-- ---------------------------------------------------------------------------------------------
alter table public.organisations
  add column access_status text not null default 'trial' check (access_status in ('trial', 'active', 'suspended')),
  add column trial_ends_at timestamptz,
  add column paid_until timestamptz,            -- null while active = lifetime access
  add column suspended_from text check (suspended_from in ('trial', 'active')),
  add column suspended_reason text,
  add column access_changed_at timestamptz;

-- Pharmacies that exist today keep working until 31 Jan 2027 (end of day, Kampala).
update public.organisations
   set access_status = 'active', paid_until = timestamptz '2027-02-01 00:00:00+03', access_changed_at = now();

-- New pharmacies always start on a trial of platform_settings.trial_days, whatever the client sends.
create or replace function app.organisations_access_defaults()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.access_status := 'trial';
  new.trial_ends_at := now() + make_interval(days => (select trial_days from public.platform_settings));
  new.paid_until := null;
  new.suspended_from := null;
  new.suspended_reason := null;
  new.access_changed_at := now();
  return new;
end $$;
create trigger organisations_access_defaults before insert on public.organisations
  for each row execute function app.organisations_access_defaults();

-- Owners can update their pharmacy's details but never its access.
create or replace function app.organisations_guard_access()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (new.access_status, new.trial_ends_at, new.paid_until, new.suspended_from, new.suspended_reason)
     is distinct from (old.access_status, old.trial_ends_at, old.paid_until, old.suspended_from, old.suspended_reason)
     and app.request_role() = 'authenticated'
     and not app.is_platform_staff('admin') then
    raise exception 'permission_denied: only PharmAxis can change a pharmacy''s access' using errcode = '42501';
  end if;
  return new;
end $$;

-- The role the API request runs as ('authenticated', 'anon', 'service_role'), or null for direct
-- database sessions (migrations, the database owner).
create or replace function app.request_role()
returns text language sql stable set search_path = '' as $$
  select nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role';
$$;
revoke all on function app.request_role() from public;
grant execute on function app.request_role() to authenticated, service_role;

create trigger organisations_guard_access before update on public.organisations
  for each row execute function app.organisations_guard_access();

-- ---------------------------------------------------------------------------------------------
-- Access rules
-- ---------------------------------------------------------------------------------------------
-- When the current access ends: trial end, paid-until (infinity for lifetime), or already ended if suspended.
create or replace function app.org_access_end(p_org uuid)
returns timestamptz language sql stable security definer set search_path = '' as $$
  select case o.access_status
           when 'trial' then coalesce(o.trial_ends_at, '-infinity'::timestamptz)
           when 'active' then coalesce(o.paid_until, 'infinity'::timestamptz)
           else '-infinity'::timestamptz end
    from public.organisations o where o.id = p_org;
$$;

-- trial | active | pending_payment | suspended
create or replace function app.org_access_state(p_org uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case when o.access_status = 'suspended' then 'suspended'
              when now() < app.org_access_end(o.id) then o.access_status
              else 'pending_payment' end
    from public.organisations o where o.id = p_org;
$$;

-- May this pharmacy write data stamped at p_at? A sale made offline before access ended is accepted
-- if it reaches the server within the offline grace period after the end.
create or replace function app.org_can_write(p_org uuid, p_at timestamptz default now())
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare v_end timestamptz := app.org_access_end(p_org); v_grace int;
begin
  if v_end is null then return false; end if;           -- unknown pharmacy
  if v_end = 'infinity'::timestamptz then return true; end if;
  if now() < v_end then return true; end if;
  select offline_grace_hours into v_grace from public.platform_settings;
  return least(p_at, now()) < v_end and now() < v_end + make_interval(hours => coalesce(v_grace, 0));
end $$;

create or replace function app.require_org_writable(p_org uuid, p_at timestamptz default now())
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.org_can_write(p_org, p_at) then
    if app.org_access_state(p_org) = 'suspended' then
      raise exception 'account_suspended' using errcode = 'P0001';
    end if;
    raise exception 'account_inactive' using errcode = 'P0001';
  end if;
end $$;

revoke all on function app.org_access_end(uuid), app.org_access_state(uuid), app.org_can_write(uuid, timestamptz),
  app.require_org_writable(uuid, timestamptz) from public;
grant execute on function app.org_access_end(uuid), app.org_access_state(uuid), app.org_can_write(uuid, timestamptz),
  app.require_org_writable(uuid, timestamptz) to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------
-- The gate trigger
-- ---------------------------------------------------------------------------------------------
create or replace function app.gate_org_write()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_row jsonb := to_jsonb(new); v_org uuid; v_at timestamptz := now();
begin
  -- Writes caused by another trigger ride on the statement that caused them.
  if pg_trigger_depth() > 1 then return new; end if;
  -- Only API users are gated; service role, migrations and the database owner are not.
  if coalesce(app.request_role(), '') <> 'authenticated' then return new; end if;
  v_org := (v_row ->> 'org_id')::uuid;
  if v_org is null then return new; end if;
  -- The lines, stock, payments and postings of a sale accepted earlier in this transaction follow that
  -- sale (an offline sale accepted within the grace period). Every sale header is checked on its own.
  if (tg_table_name in ('sale_items', 'sale_item_allocations', 'stock_movements', 'payments', 'journal_entries',
                        'journal_lines', 'dispensing_records', 'customer_account_entries')
      or (tg_table_name = 'sales' and tg_op = 'UPDATE'))
     and current_setting('app.gate_ok_org', true) = v_org::text then
    return new;
  end if;
  if tg_table_name = 'sales' and tg_op = 'INSERT' and v_row ? 'sold_at' then
    v_at := least(coalesce((v_row ->> 'sold_at')::timestamptz, now()), now());
  end if;
  perform app.require_org_writable(v_org, v_at);
  if tg_table_name = 'sales' then perform set_config('app.gate_ok_org', v_org::text, true); end if;
  return new;
end $$;
revoke all on function app.gate_org_write() from public;

-- Business tables. Configuration-free tables that must keep working while read-only are left out
-- on purpose (see app.gate_exempt_tables, which the DB tests compare against).
do $$
declare t text;
begin
  foreach t in array array[
    'accounts', 'batches', 'branches', 'customer_account_entries', 'customers', 'dispensing_records',
    'disposal_records', 'dosage_forms', 'expenses', 'goods_receipts', 'inspection_records', 'journal_entries',
    'journal_lines', 'payment_methods', 'payments', 'prescriptions', 'price_adjustments', 'product_barcodes',
    'product_brands', 'product_categories', 'product_price_history', 'product_units', 'products',
    'purchase_orders', 'purchase_returns', 'refunds', 'sale_item_allocations', 'sale_items', 'sales',
    'staff_invitations', 'stock_adjustments', 'stock_movements', 'stock_transfers', 'stocktakes',
    'supplier_contacts', 'supplier_invoices', 'supplier_payments', 'suppliers', 'tax_rates']
  loop
    execute format('create trigger %I before insert or update on public.%I for each row execute function app.gate_org_write()',
                   'a0_gate_' || t, t);
  end loop;
end $$;

-- Tables with org_id that stay writable while a pharmacy is read-only, and why.
create or replace function app.gate_exempt_tables()
returns text[] language sql immutable set search_path = '' as $$
  select array[
    'audit_events',          -- logins and reads are still audited
    'branch_hours',          -- harmless setting
    'cash_movements', 'cash_sessions', -- retired feature
    'daily_report_runs',     -- report emails keep going out
    'devices',               -- terminals can still sign in to read
    'document_counters',     -- numbering runs before an offline sale is inserted
    'help_feedback', 'support_tickets', -- support must always work
    'memberships', 'roles', 'user_roles', 'staff_credentials', -- owners can still remove or lock out staff
    'organisation_settings', -- report recipients etc.
    'regulatory_requirements',
    'sync_conflicts', 'sync_operations' -- the sync log records refused offline sales
  ]::text[];
$$;

-- ---------------------------------------------------------------------------------------------
-- Platform logs
-- ---------------------------------------------------------------------------------------------
create table public.platform_actions (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.organisations (id) on delete cascade,
  action text not null check (action in ('grant_access', 'extend_trial', 'suspend', 'reinstate')),
  note text,
  before_data jsonb,
  after_data jsonb,
  actor_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.platform_actions add constraint platform_actions_actor_profile_fkey
  foreign key (actor_id) references public.profiles (id) on delete set null;
create index platform_actions_org on public.platform_actions (org_id, created_at desc);

create table public.platform_payments (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.organisations (id) on delete cascade,
  amount numeric(14, 2) not null check (amount > 0),
  currency_code text,
  reference text,
  period text not null check (period in ('1m', '2m', '3m', '6m', '12m', 'custom', 'lifetime')),
  paid_until_after timestamptz,  -- null = lifetime
  recorded_by uuid references auth.users (id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);
alter table public.platform_payments add constraint platform_payments_recorded_by_profile_fkey
  foreign key (recorded_by) references public.profiles (id) on delete set null;
create index platform_payments_org on public.platform_payments (org_id, created_at desc);

alter table public.platform_actions enable row level security;
alter table public.platform_payments enable row level security;
revoke all on public.platform_actions, public.platform_payments from anon, authenticated;
grant select on public.platform_actions, public.platform_payments to authenticated;
create policy platform_actions_read on public.platform_actions for select to authenticated
  using (app.is_platform_staff('admin'));
create policy platform_payments_read on public.platform_payments for select to authenticated
  using (app.is_platform_staff('admin'));

create or replace function app.platform_append_only()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'platform records are append-only' using errcode = 'P0001';
end $$;
create trigger platform_actions_immutable before update or delete on public.platform_actions
  for each row execute function app.platform_append_only();
create trigger platform_payments_immutable before update or delete on public.platform_payments
  for each row execute function app.platform_append_only();

-- Indexes for activity monitoring in the console.
create index if not exists audit_events_org_time on public.audit_events (org_id, created_at desc);

-- ---------------------------------------------------------------------------------------------
-- Platform RPCs (PharmAxis admins only)
-- ---------------------------------------------------------------------------------------------
create or replace function app.require_platform_admin()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if not app.is_platform_staff('admin') then raise exception 'permission_denied' using errcode = '42501'; end if;
end $$;

create or replace function app.org_access_snapshot(p_org uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('access_status', o.access_status, 'state', app.org_access_state(o.id),
                            'trial_ends_at', o.trial_ends_at, 'paid_until', o.paid_until,
                            'suspended_reason', o.suspended_reason)
    from public.organisations o where o.id = p_org;
$$;

create or replace function app.log_platform_action(p_org uuid, p_action text, p_note text, p_before jsonb, p_summary text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_after jsonb := app.org_access_snapshot(p_org);
begin
  insert into public.platform_actions (org_id, action, note, before_data, after_data, actor_id)
  values (p_org, p_action, nullif(trim(p_note), ''), p_before, v_after, auth.uid());
  insert into public.audit_events (org_id, actor_id, action, entity_type, entity_id, summary, before_data, after_data)
  values (p_org, auth.uid(), 'platform.' || p_action, 'organisation', p_org::text, p_summary, p_before, v_after);
end $$;

-- Grant (or change) paid access: 1, 2, 3, 6 or 12 months from today or from the current end date if
-- later; a custom end date (earlier dates shorten access); or lifetime. Amount 0 = a free grant.
create or replace function public.platform_grant_access(
  p_org uuid, p_period text, p_until timestamptz default null, p_amount numeric default 0,
  p_reference text default null, p_note text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_org public.organisations; v_before jsonb; v_base timestamptz; v_until timestamptz;
begin
  perform app.require_platform_admin();
  select * into v_org from public.organisations where id = p_org for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if p_period not in ('1m', '2m', '3m', '6m', '12m', 'custom', 'lifetime') then
    raise exception 'invalid_period' using errcode = '22023';
  end if;
  if coalesce(p_amount, 0) < 0 then raise exception 'invalid_amount' using errcode = '22023'; end if;
  v_before := app.org_access_snapshot(p_org);
  v_base := greatest(now(), case when v_org.access_status = 'active' and v_org.paid_until is not null
                                 then v_org.paid_until else now() end);
  v_until := case p_period
               when 'lifetime' then null
               when 'custom' then p_until
               else v_base + make_interval(months => replace(p_period, 'm', '')::int) end;
  if p_period = 'custom' and p_until is null then raise exception 'end_date_required' using errcode = '22023'; end if;

  update public.organisations
     set access_status = 'active', paid_until = v_until, suspended_from = null, suspended_reason = null,
         access_changed_at = now()
   where id = p_org;
  if coalesce(p_amount, 0) > 0 then
    insert into public.platform_payments (org_id, amount, currency_code, reference, period, paid_until_after, recorded_by, note)
    values (p_org, p_amount, v_org.currency_code, nullif(trim(p_reference), ''), p_period, v_until, auth.uid(), nullif(trim(p_note), ''));
  end if;
  perform app.log_platform_action(p_org, 'grant_access', p_note, v_before,
    case when v_until is null then 'PharmAxis granted lifetime access'
         else 'PharmAxis granted access until ' || to_char(v_until at time zone v_org.timezone, 'DD Mon YYYY') end);
  return app.org_access_snapshot(p_org);
end $$;

create or replace function public.platform_extend_trial(p_org uuid, p_until timestamptz, p_note text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_org public.organisations; v_before jsonb;
begin
  perform app.require_platform_admin();
  select * into v_org from public.organisations where id = p_org for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if v_org.access_status <> 'trial' then raise exception 'invalid_status_transition' using errcode = 'P0001'; end if;
  if p_until is null or p_until <= now() then raise exception 'end_date_required' using errcode = '22023'; end if;
  v_before := app.org_access_snapshot(p_org);
  update public.organisations set trial_ends_at = p_until, access_changed_at = now() where id = p_org;
  perform app.log_platform_action(p_org, 'extend_trial', p_note, v_before,
    'PharmAxis extended the trial to ' || to_char(p_until at time zone v_org.timezone, 'DD Mon YYYY'));
  return app.org_access_snapshot(p_org);
end $$;

create or replace function public.platform_suspend(p_org uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_org public.organisations; v_before jsonb;
begin
  perform app.require_platform_admin();
  if nullif(trim(p_reason), '') is null then raise exception 'reason_required' using errcode = '22023'; end if;
  select * into v_org from public.organisations where id = p_org for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if v_org.access_status = 'suspended' then raise exception 'invalid_status_transition' using errcode = 'P0001'; end if;
  v_before := app.org_access_snapshot(p_org);
  update public.organisations
     set access_status = 'suspended', suspended_from = v_org.access_status, suspended_reason = trim(p_reason),
         access_changed_at = now()
   where id = p_org;
  perform app.log_platform_action(p_org, 'suspend', p_reason, v_before, 'PharmAxis put this account on hold');
  return app.org_access_snapshot(p_org);
end $$;

create or replace function public.platform_reinstate(p_org uuid, p_note text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_org public.organisations; v_before jsonb;
begin
  perform app.require_platform_admin();
  select * into v_org from public.organisations where id = p_org for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if v_org.access_status <> 'suspended' then raise exception 'invalid_status_transition' using errcode = 'P0001'; end if;
  v_before := app.org_access_snapshot(p_org);
  update public.organisations
     set access_status = coalesce(v_org.suspended_from, 'trial'), suspended_from = null, suspended_reason = null,
         access_changed_at = now()
   where id = p_org;
  perform app.log_platform_action(p_org, 'reinstate', p_note, v_before, 'PharmAxis lifted the hold on this account');
  return app.org_access_snapshot(p_org);
end $$;

create or replace function public.platform_get_settings()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.require_platform_admin();
  return (select jsonb_build_object('trial_days', s.trial_days, 'offline_grace_hours', s.offline_grace_hours,
                                    'payment_instructions', s.payment_instructions, 'updated_at', s.updated_at)
            from public.platform_settings s);
end $$;

create or replace function public.platform_update_settings(
  p_trial_days int, p_offline_grace_hours int, p_payment_instructions text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform app.require_platform_admin();
  update public.platform_settings
     set trial_days = p_trial_days, offline_grace_hours = p_offline_grace_hours,
         payment_instructions = nullif(trim(p_payment_instructions), ''), updated_by = auth.uid(), updated_at = now();
  return public.platform_get_settings();
end $$;

-- One row per pharmacy for the console: access, owner, activity and size. Counts and totals only:
-- no patient, prescription or sale-line detail.
create or replace function public.platform_list_pharmacies()
returns table (
  id uuid, name text, currency_code text, access_status text, state text, trial_ends_at timestamptz,
  paid_until timestamptz, suspended_reason text, created_at timestamptz, owner_name text, owner_email text,
  last_activity_at timestamptz, sales_7d bigint, sales_7d_total numeric, sales_30d bigint, sales_30d_total numeric,
  branches bigint, users bigint, products bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.require_platform_admin();
  return query
  select o.id, o.name, o.currency_code::text, o.access_status, app.org_access_state(o.id), o.trial_ends_at, o.paid_until,
         o.suspended_reason, o.created_at, ow.full_name, ow.email,
         (select max(a.created_at) from public.audit_events a where a.org_id = o.id),
         s.c7, s.t7, s.c30, s.t30,
         (select count(*) from public.branches b where b.org_id = o.id),
         (select count(*) from public.memberships m where m.org_id = o.id),
         (select count(*) from public.products p where p.org_id = o.id)
    from public.organisations o
    left join lateral (
      select p.full_name, p.email from public.memberships m join public.profiles p on p.id = m.user_id
       where m.org_id = o.id and m.is_owner order by m.created_at limit 1) ow on true
    left join lateral (
      select count(*) filter (where x.sold_at >= now() - interval '7 days') as c7,
             coalesce(sum(x.total) filter (where x.sold_at >= now() - interval '7 days'), 0) as t7,
             count(*) as c30, coalesce(sum(x.total), 0) as t30
        from public.sales x
       where x.org_id = o.id and x.status in ('completed', 'partially_refunded') and x.sold_at >= now() - interval '30 days') s on true
   order by o.created_at desc;
end $$;

-- For the pharmacy's own banner: any member can read their pharmacy's access; only owners get the
-- payment instructions.
create or replace function public.my_org_access(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_end timestamptz;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if not exists (select 1 from public.memberships m where m.org_id = p_org and m.user_id = auth.uid()) then
    raise exception 'permission_denied' using errcode = '42501';
  end if;
  v_end := app.org_access_end(p_org);
  return app.org_access_snapshot(p_org) || jsonb_build_object(
    'can_write', app.org_can_write(p_org),
    'ends_at', case when v_end in ('infinity'::timestamptz, '-infinity'::timestamptz) then null else v_end end,
    'lifetime', v_end = 'infinity'::timestamptz,
    'payment_instructions', case when app.is_org_owner(p_org)
                                 then (select payment_instructions from public.platform_settings) end);
end $$;

revoke all on function public.platform_grant_access(uuid, text, timestamptz, numeric, text, text),
  public.platform_extend_trial(uuid, timestamptz, text), public.platform_suspend(uuid, text),
  public.platform_reinstate(uuid, text), public.platform_get_settings(),
  public.platform_update_settings(int, int, text), public.platform_list_pharmacies(),
  public.my_org_access(uuid) from public, anon;
grant execute on function public.platform_grant_access(uuid, text, timestamptz, numeric, text, text),
  public.platform_extend_trial(uuid, timestamptz, text), public.platform_suspend(uuid, text),
  public.platform_reinstate(uuid, text), public.platform_get_settings(),
  public.platform_update_settings(int, int, text), public.platform_list_pharmacies(),
  public.my_org_access(uuid) to authenticated;
revoke all on function app.require_platform_admin(), app.org_access_snapshot(uuid),
  app.log_platform_action(uuid, text, text, jsonb, text), app.gate_exempt_tables() from public;
grant execute on function app.require_platform_admin(), app.org_access_snapshot(uuid), app.gate_exempt_tables()
  to authenticated, service_role;
revoke all on function app.organisations_access_defaults(), app.organisations_guard_access(), app.platform_append_only() from public;
