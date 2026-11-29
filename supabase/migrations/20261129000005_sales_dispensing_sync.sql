-- =============================================================================
-- PharmAxis — Migration 0005: Cash sessions, sales, payments, refunds,
-- customer credit, prescriptions & dispensing, devices & offline sync.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Cash sessions
-- ---------------------------------------------------------------------------
create table public.cash_sessions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  branch_id uuid not null references public.branches (id),
  device_id uuid references public.devices (id),
  session_number text not null,
  opened_by uuid not null references auth.users (id),
  opened_at timestamptz not null default now(),
  opening_float numeric(18,2) not null default 0 check (opening_float >= 0),
  status text not null default 'open' check (status in ('open', 'closed')),
  closed_by uuid references auth.users (id),
  closed_at timestamptz,
  expected_cash numeric(18,2),
  counted_cash numeric(18,2),
  variance numeric(18,2),
  closing_notes text,
  unique (org_id, session_number)
);
-- One open session per cashier per branch.
create unique index cash_sessions_one_open on public.cash_sessions (branch_id, opened_by) where status = 'open';

create table public.cash_movements (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  branch_id uuid not null references public.branches (id),
  cash_session_id uuid not null references public.cash_sessions (id),
  kind text not null check (kind in ('paid_in', 'paid_out')),
  amount numeric(18,2) not null check (amount > 0),
  counter_account_id uuid not null references public.accounts (id),
  reason text not null,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Sales
-- ---------------------------------------------------------------------------
create type public.sale_status as enum ('completed', 'partially_refunded', 'refunded');

create table public.sales (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  branch_id uuid not null references public.branches (id),
  sale_number text not null,
  client_txn_id uuid not null,
  device_id uuid references public.devices (id),
  cash_session_id uuid references public.cash_sessions (id),
  customer_id uuid references public.customers (id),
  cashier_id uuid not null references auth.users (id),
  status public.sale_status not null default 'completed',
  origin text not null default 'online' check (origin in ('online', 'offline')),
  sold_at timestamptz not null default now(),
  synced_at timestamptz,
  subtotal numeric(18,2) not null,
  discount_total numeric(18,2) not null default 0,
  tax_total numeric(18,2) not null default 0,
  total numeric(18,2) not null check (total >= 0),
  amount_tendered numeric(18,2) not null default 0,
  change_given numeric(18,2) not null default 0,
  refunded_total numeric(18,2) not null default 0,
  has_sync_conflict boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  unique (org_id, client_txn_id),
  unique (org_id, sale_number)
);
create index sales_branch_time on public.sales (branch_id, sold_at desc);
create index sales_org_time on public.sales (org_id, sold_at desc);
create index sales_customer on public.sales (customer_id);
create index sales_session on public.sales (cash_session_id);

create table public.sale_items (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales (id) on delete restrict,
  org_id uuid not null,
  branch_id uuid not null,
  line_no int not null,
  product_id uuid not null references public.products (id),
  product_name text not null,
  unit_id uuid references public.product_units (id),
  unit_name text not null,
  unit_factor int not null check (unit_factor >= 1),
  quantity int not null check (quantity > 0),
  base_qty int not null check (base_qty > 0),
  list_unit_price numeric(18,2) not null,
  unit_price numeric(18,2) not null check (unit_price >= 0),
  price_overridden boolean not null default false,
  discount_amount numeric(18,2) not null default 0 check (discount_amount >= 0),
  tax_rate_pct numeric(6,3) not null default 0,
  tax_inclusive boolean not null default true,
  tax_amount numeric(18,2) not null default 0,
  line_total numeric(18,2) not null check (line_total >= 0),
  prescription_item_id uuid,
  qty_refunded int not null default 0 check (qty_refunded >= 0),
  check (qty_refunded <= base_qty),
  unique (sale_id, line_no)
);
create index sale_items_sale on public.sale_items (sale_id);
create index sale_items_product on public.sale_items (product_id);

-- Batch-level allocation with cost (cost-confidential). batch_id NULL = offline
-- quantity that could not be matched to recorded stock (see sync conflicts).
create table public.sale_item_allocations (
  id uuid primary key default gen_random_uuid(),
  sale_item_id uuid not null references public.sale_items (id) on delete restrict,
  sale_id uuid not null references public.sales (id) on delete restrict,
  org_id uuid not null,
  branch_id uuid not null,
  batch_id uuid references public.batches (id),
  batch_number text,
  qty int not null check (qty > 0),
  unit_cost numeric(18,4) not null,
  cost_total numeric(18,2) not null,
  qty_returned int not null default 0 check (qty_returned >= 0),
  check (qty_returned <= qty)
);
create index sale_item_allocations_item on public.sale_item_allocations (sale_item_id);
create index sale_item_allocations_batch on public.sale_item_allocations (batch_id);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  branch_id uuid not null,
  sale_id uuid not null references public.sales (id) on delete restrict,
  payment_method_id uuid not null references public.payment_methods (id),
  method_kind public.payment_kind not null,
  amount numeric(18,2) not null check (amount > 0),
  tendered numeric(18,2),
  change_given numeric(18,2) not null default 0,
  reference text,
  -- 'recorded' = entered by staff; 'provider_confirmed' only via a verified provider callback.
  status text not null default 'recorded' check (status in ('recorded', 'provider_confirmed', 'failed')),
  verification_source text not null default 'manual' check (verification_source in ('manual', 'provider')),
  provider_txn_id text,
  created_at timestamptz not null default now()
);
create index payments_sale on public.payments (sale_id);
create index payments_org_time on public.payments (org_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Refunds & reversals
-- ---------------------------------------------------------------------------
create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  branch_id uuid not null references public.branches (id),
  sale_id uuid not null references public.sales (id),
  refund_number text not null,
  client_refund_id uuid not null,
  kind text not null check (kind in ('refund', 'reversal')),
  reason text not null,
  total numeric(18,2) not null,
  tax_total numeric(18,2) not null default 0,
  payment_method_id uuid not null references public.payment_methods (id),
  cash_session_id uuid references public.cash_sessions (id),
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  unique (org_id, client_refund_id),
  unique (org_id, refund_number)
);
create index refunds_sale on public.refunds (sale_id);

create table public.refund_items (
  id uuid primary key default gen_random_uuid(),
  refund_id uuid not null references public.refunds (id) on delete restrict,
  sale_item_id uuid not null references public.sale_items (id),
  base_qty int not null check (base_qty > 0),
  amount numeric(18,2) not null,
  tax_amount numeric(18,2) not null default 0,
  cost_total numeric(18,2) not null default 0
);

-- ---------------------------------------------------------------------------
-- Customer credit accounts (receivables)
-- ---------------------------------------------------------------------------
create table public.customer_account_entries (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  branch_id uuid not null references public.branches (id),
  customer_id uuid not null references public.customers (id),
  entry_type text not null check (entry_type in ('credit_sale', 'payment', 'refund_credit')),
  amount numeric(18,2) not null check (amount <> 0), -- positive increases amount owed
  sale_id uuid references public.sales (id),
  payment_method_id uuid references public.payment_methods (id),
  reference text,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);
create index customer_account_entries_customer on public.customer_account_entries (customer_id);

create or replace view public.v_customer_balances with (security_invoker = true) as
select c.org_id, c.id as customer_id, c.full_name, c.credit_limit,
       coalesce(sum(e.amount), 0)::numeric(18,2) as balance
from public.customers c
left join public.customer_account_entries e on e.customer_id = c.id
group by c.id;

-- ---------------------------------------------------------------------------
-- Prescriptions & dispensing
-- ---------------------------------------------------------------------------
create type public.prescription_status as enum ('received', 'verified', 'partially_dispensed', 'dispensed', 'closed', 'cancelled');

create table public.prescriptions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  branch_id uuid not null references public.branches (id),
  prescription_number text not null,
  customer_id uuid not null references public.customers (id),
  prescriber_name text not null,
  prescriber_registration_no text,
  prescriber_facility text,
  prescriber_phone text,
  prescription_date date not null,
  status public.prescription_status not null default 'received',
  notes text,
  attachment_path text,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  verified_by uuid references auth.users (id),
  verified_at timestamptz,
  verification_notes text,
  closed_by uuid references auth.users (id),
  closed_at timestamptz,
  close_reason text,
  unique (org_id, prescription_number)
);
create index prescriptions_customer on public.prescriptions (customer_id);
create index prescriptions_branch_status on public.prescriptions (branch_id, status);

create table public.prescription_items (
  id uuid primary key default gen_random_uuid(),
  prescription_id uuid not null references public.prescriptions (id) on delete cascade,
  product_id uuid references public.products (id),
  prescribed_text text not null,
  strength text,
  dosage_instructions text not null,
  duration text,
  qty_prescribed int not null check (qty_prescribed > 0),
  qty_dispensed int not null default 0 check (qty_dispensed >= 0),
  check (qty_dispensed <= qty_prescribed)
);
create index prescription_items_rx on public.prescription_items (prescription_id);

alter table public.sale_items add constraint sale_items_rx_fk
  foreign key (prescription_item_id) references public.prescription_items (id);

create table public.dispensing_records (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  branch_id uuid not null references public.branches (id),
  prescription_id uuid not null references public.prescriptions (id),
  prescription_item_id uuid not null references public.prescription_items (id),
  sale_id uuid not null references public.sales (id),
  sale_item_id uuid not null references public.sale_items (id),
  product_id uuid not null references public.products (id),
  qty int not null check (qty > 0),
  batch_numbers text,
  dispensed_by uuid not null references auth.users (id),
  dispensed_at timestamptz not null default now()
);
create index dispensing_records_rx on public.dispensing_records (prescription_id);
create index dispensing_records_time on public.dispensing_records (org_id, dispensed_at desc);

-- ---------------------------------------------------------------------------
-- Sync conflicts (offline operations accepted with business-rule exceptions)
-- ---------------------------------------------------------------------------
create table public.sync_conflicts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  branch_id uuid not null references public.branches (id),
  device_id uuid references public.devices (id),
  sale_id uuid references public.sales (id),
  kind text not null,
  details jsonb not null default '{}'::jsonb,
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  resolution_notes text,
  resolved_by uuid references auth.users (id),
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
create index sync_conflicts_open on public.sync_conflicts (org_id, status);

-- Every operation received from a device (idempotency log + diagnostics).
create table public.sync_operations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  device_id uuid not null references public.devices (id),
  op_id uuid not null,
  op_type text not null,
  status text not null check (status in ('applied', 'duplicate', 'rejected')),
  result jsonb,
  error text,
  received_at timestamptz not null default now(),
  submitted_by uuid references auth.users (id)
);
create index sync_operations_device on public.sync_operations (device_id, received_at desc);
create index sync_operations_op on public.sync_operations (org_id, op_id);

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.cash_sessions enable row level security;
alter table public.cash_movements enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.sale_item_allocations enable row level security;
alter table public.payments enable row level security;
alter table public.refunds enable row level security;
alter table public.refund_items enable row level security;
alter table public.customer_account_entries enable row level security;
alter table public.prescriptions enable row level security;
alter table public.prescription_items enable row level security;
alter table public.dispensing_records enable row level security;
alter table public.sync_conflicts enable row level security;
alter table public.sync_operations enable row level security;

create policy cash_sessions_select on public.cash_sessions for select to authenticated
  using (opened_by = (select auth.uid()) or app.has_permission(org_id, 'cash.view_all_sessions', branch_id));
create policy cash_movements_select on public.cash_movements for select to authenticated
  using (created_by = (select auth.uid()) or app.has_permission(org_id, 'cash.view_all_sessions', branch_id));
create policy sales_select on public.sales for select to authenticated
  using (app.has_permission(org_id, 'sales.view', branch_id));
create policy sale_items_select on public.sale_items for select to authenticated
  using (app.has_permission(org_id, 'sales.view', branch_id));
create policy sale_item_allocations_select on public.sale_item_allocations for select to authenticated
  using (app.has_permission(org_id, 'inventory.view_costs', branch_id));
create policy payments_select on public.payments for select to authenticated
  using (app.has_permission(org_id, 'sales.view', branch_id));
create policy refunds_select on public.refunds for select to authenticated
  using (app.has_permission(org_id, 'sales.view', branch_id));
create policy refund_items_select on public.refund_items for select to authenticated
  using (exists (select 1 from public.refunds r where r.id = refund_id and app.has_permission(r.org_id, 'sales.view', r.branch_id)));
create policy customer_account_entries_select on public.customer_account_entries for select to authenticated
  using (app.has_permission_any_branch(org_id, 'customers.view'));
create policy prescriptions_select on public.prescriptions for select to authenticated
  using (app.has_permission(org_id, 'patients.view', branch_id));
create policy prescription_items_select on public.prescription_items for select to authenticated
  using (exists (select 1 from public.prescriptions p where p.id = prescription_id and app.has_permission(p.org_id, 'patients.view', p.branch_id)));
create policy dispensing_records_select on public.dispensing_records for select to authenticated
  using (app.has_permission(org_id, 'patients.view', branch_id) or app.has_permission(org_id, 'compliance.view', branch_id));
create policy sync_conflicts_select on public.sync_conflicts for select to authenticated
  using (app.has_permission(org_id, 'sync.resolve_conflicts', branch_id) or app.has_permission(org_id, 'inventory.view', branch_id));
create policy sync_operations_select on public.sync_operations for select to authenticated
  using (submitted_by = (select auth.uid()) or app.has_permission_any_branch(org_id, 'devices.manage'));

grant select on public.v_customer_balances to authenticated;
revoke all on public.v_customer_balances from anon;

-- Ledger immutability
create trigger sales_no_delete before delete on public.sales for each row execute function app.prevent_mutation();
create trigger sale_items_no_delete before delete on public.sale_items for each row execute function app.prevent_mutation();
create trigger payments_immutable before update or delete on public.payments for each row execute function app.prevent_mutation();
create trigger refunds_immutable before update or delete on public.refunds for each row execute function app.prevent_mutation();
create trigger customer_entries_immutable before update or delete on public.customer_account_entries for each row execute function app.prevent_mutation();
create trigger dispensing_immutable before update or delete on public.dispensing_records for each row execute function app.prevent_mutation();

-- Sales may only change through refunds (status/refunded_total/sync flag).
create or replace function app.guard_sale_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  -- complete_sale finalises totals once, inside its own transaction.
  if current_setting('pharmaxis.sale_finalise', true) = old.id::text then
    return new;
  end if;
  if (new.total, new.subtotal, new.discount_total, new.tax_total, new.branch_id, new.cashier_id, new.sold_at, new.client_txn_id, new.sale_number)
     is distinct from
     (old.total, old.subtotal, old.discount_total, old.tax_total, old.branch_id, old.cashier_id, old.sold_at, old.client_txn_id, old.sale_number) then
    raise exception 'completed_sales_are_immutable' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger sales_guard before update on public.sales for each row execute function app.guard_sale_update();

-- ---------------------------------------------------------------------------
-- Devices
-- ---------------------------------------------------------------------------
create or replace function public.register_device(p_branch uuid, p_name text, p_platform public.device_platform, p_user_agent text default null)
returns public.devices language plpgsql security definer set search_path = '' as $$
declare
  v_org uuid := app.branch_org(p_branch);
  v_n int;
  v public.devices%rowtype;
begin
  perform app.require_permission(v_org, 'devices.manage', p_branch);
  select count(*) + 1 into v_n from public.devices where org_id = v_org;
  loop
    begin
      insert into public.devices (org_id, branch_id, code, name, platform, registered_by, user_agent, last_seen_at)
      values (v_org, p_branch, 'D' || lpad(v_n::text, 2, '0'), coalesce(nullif(trim(p_name), ''), 'Terminal ' || v_n), p_platform, auth.uid(), p_user_agent, now())
      returning * into v;
      exit;
    exception when unique_violation then
      v_n := v_n + 1;
    end;
  end loop;
  perform app.audit(v_org, p_branch, 'device.registered', 'devices', v.id::text, v.name);
  return v;
end $$;

create or replace function public.revoke_device(p_device uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.devices%rowtype;
begin
  select * into v from public.devices where id = p_device for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_permission(v.org_id, 'devices.manage', v.branch_id);
  update public.devices set status = 'revoked', revoked_at = now() where id = p_device;
  perform app.audit(v.org_id, v.branch_id, 'device.revoked', 'devices', p_device::text, v.name);
end $$;

-- ---------------------------------------------------------------------------
-- Cash session RPCs
-- ---------------------------------------------------------------------------
create or replace function public.open_cash_session(p_branch uuid, p_opening_float numeric, p_device uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_org uuid := app.branch_org(p_branch); v_id uuid;
begin
  perform app.require_permission(v_org, 'cash.manage_session', p_branch);
  if coalesce(p_opening_float, 0) < 0 then raise exception 'invalid_amount' using errcode = '22023'; end if;
  if exists (select 1 from public.cash_sessions where branch_id = p_branch and opened_by = auth.uid() and status = 'open') then
    raise exception 'cash_session_already_open' using errcode = 'P0001';
  end if;
  insert into public.cash_sessions (org_id, branch_id, device_id, session_number, opened_by, opening_float)
  values (v_org, p_branch, p_device, app.next_document_number(v_org, app.branch_code(p_branch), 'cash_session', 'CS-' || app.branch_code(p_branch)),
          auth.uid(), round(coalesce(p_opening_float, 0), 2))
  returning id into v_id;
  perform app.audit(v_org, p_branch, 'cash_session.opened', 'cash_sessions', v_id::text);
  return v_id;
end $$;

create or replace function app.cash_session_expected(p_session uuid)
returns numeric language sql stable security definer set search_path = '' as $$
  select s.opening_float
    + coalesce((select sum(p.amount) from public.payments p join public.sales sa on sa.id = p.sale_id
                where sa.cash_session_id = s.id and p.method_kind = 'cash'), 0)
    - coalesce((select sum(r.total) from public.refunds r join public.payment_methods pm on pm.id = r.payment_method_id
                where r.cash_session_id = s.id and pm.kind = 'cash'), 0)
    + coalesce((select sum(case when m.kind = 'paid_in' then m.amount else -m.amount end) from public.cash_movements m
                where m.cash_session_id = s.id), 0)
  from public.cash_sessions s where s.id = p_session;
$$;

create or replace function public.record_cash_movement(p_session uuid, p_kind text, p_amount numeric, p_counter_account uuid, p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v public.cash_sessions%rowtype; v_id uuid; v_amt numeric(18,2) := round(p_amount, 2);
begin
  select * into v from public.cash_sessions where id = p_session for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_permission(v.org_id, 'cash.manage_session', v.branch_id);
  if v.status <> 'open' then raise exception 'cash_session_closed' using errcode = 'P0001'; end if;
  if v.opened_by <> auth.uid() and not app.has_permission(v.org_id, 'cash.view_all_sessions', v.branch_id) then
    raise exception 'permission_denied: not your session' using errcode = '42501';
  end if;
  if v_amt <= 0 then raise exception 'invalid_amount' using errcode = '22023'; end if;
  if not exists (select 1 from public.accounts where id = p_counter_account and org_id = v.org_id) then
    raise exception 'invalid_account' using errcode = '22023';
  end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'reason_required' using errcode = '22023'; end if;
  insert into public.cash_movements (org_id, branch_id, cash_session_id, kind, amount, counter_account_id, reason, created_by)
  values (v.org_id, v.branch_id, p_session, p_kind, v_amt, p_counter_account, p_reason, auth.uid()) returning id into v_id;
  perform app.post_journal(v.org_id, v.branch_id, current_date, 'cash_movement', v_id, 'Cash ' || replace(p_kind, '_', ' ') || ': ' || p_reason,
    case when p_kind = 'paid_in' then jsonb_build_array(
        jsonb_build_object('account_key', 'cash', 'debit', v_amt),
        jsonb_build_object('account_id', p_counter_account, 'credit', v_amt))
    else jsonb_build_array(
        jsonb_build_object('account_id', p_counter_account, 'debit', v_amt),
        jsonb_build_object('account_key', 'cash', 'credit', v_amt)) end);
  perform app.audit(v.org_id, v.branch_id, 'cash.' || p_kind, 'cash_movements', v_id::text, p_reason);
  return v_id;
end $$;

create or replace function public.close_cash_session(p_session uuid, p_counted_cash numeric, p_notes text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v public.cash_sessions%rowtype;
  v_expected numeric(18,2);
  v_var numeric(18,2);
begin
  select * into v from public.cash_sessions where id = p_session for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_permission(v.org_id, 'cash.manage_session', v.branch_id);
  if v.opened_by <> auth.uid() and not app.has_permission(v.org_id, 'cash.view_all_sessions', v.branch_id) then
    raise exception 'permission_denied: not your session' using errcode = '42501';
  end if;
  if v.status <> 'open' then raise exception 'cash_session_closed' using errcode = 'P0001'; end if;
  if p_counted_cash is null or p_counted_cash < 0 then raise exception 'invalid_amount' using errcode = '22023'; end if;
  v_expected := round(app.cash_session_expected(p_session), 2);
  v_var := round(p_counted_cash, 2) - v_expected;
  update public.cash_sessions set status = 'closed', closed_by = auth.uid(), closed_at = now(),
         expected_cash = v_expected, counted_cash = round(p_counted_cash, 2), variance = v_var, closing_notes = p_notes
   where id = p_session;
  if v_var <> 0 then
    perform app.post_journal(v.org_id, v.branch_id, current_date, 'cash_session_variance', p_session, 'Cash over/short ' || v.session_number,
      jsonb_build_array(
        jsonb_build_object('account_key', 'cash', 'debit', v_var),
        jsonb_build_object('account_key', 'cash_over_short', 'credit', v_var)));
  end if;
  perform app.audit(v.org_id, v.branch_id, 'cash_session.closed', 'cash_sessions', p_session::text, 'Variance ' || v_var);
  return jsonb_build_object('expected_cash', v_expected, 'counted_cash', round(p_counted_cash, 2), 'variance', v_var);
end $$;

-- ---------------------------------------------------------------------------
-- complete_sale — atomic, idempotent sale transaction.
--
-- p: {
--   client_txn_id uuid (required, idempotency key), branch_id, device_id?, cash_session_id?,
--   customer_id?, origin 'online'|'offline', sold_at?, receipt_number? (offline device number), notes?,
--   items: [{product_id, unit_id?, quantity, unit_price, discount_amount?, batch_id?, prescription_item_id?}],
--   payments: [{payment_method_id, amount, tendered?, reference?}]
-- }
-- Online: any business-rule violation aborts the whole transaction.
-- Offline: the sale already happened physically, so business-rule exceptions
--   (stock shortfall, restricted batch, price change, Rx link) are recorded as
--   sync_conflicts for review instead of silently discarding the sale.
-- ---------------------------------------------------------------------------
create or replace function app.sale_violation(p_offline boolean, p_conflicts jsonb, p_kind text, p_details jsonb)
returns jsonb language plpgsql set search_path = '' as $$
begin
  if not p_offline then
    raise exception '%: %', p_kind, coalesce(p_details ->> 'message', p_details::text) using errcode = 'P0001';
  end if;
  return p_conflicts || jsonb_build_array(jsonb_build_object('kind', p_kind, 'details', p_details));
end $$;

create or replace function public.complete_sale(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_txn uuid := (p ->> 'client_txn_id')::uuid;
  v_branch uuid := (p ->> 'branch_id')::uuid;
  v_org uuid;
  v_offline boolean := coalesce(p ->> 'origin', 'online') = 'offline';
  v_sold_at timestamptz := case when coalesce(p ->> 'origin', 'online') = 'offline' then coalesce((p ->> 'sold_at')::timestamptz, now()) else now() end;
  v_device uuid := nullif(p ->> 'device_id', '')::uuid;
  v_session uuid := nullif(p ->> 'cash_session_id', '')::uuid;
  v_customer uuid := nullif(p ->> 'customer_id', '')::uuid;
  v_settings public.organisation_settings%rowtype;
  v_existing public.sales%rowtype;
  v_sale uuid := gen_random_uuid();
  v_number text;
  v_conflicts jsonb := '[]'::jsonb;
  it jsonb;
  pay jsonb;
  v_line int := 0;
  v_prod public.products%rowtype;
  v_unit public.product_units%rowtype;
  v_factor int;
  v_unit_name text;
  v_list numeric(18,2);
  v_price numeric(18,2);
  v_qty int;
  v_base int;
  v_gross numeric(18,2);
  v_disc numeric(18,2);
  v_net numeric(18,2);
  v_tax numeric(18,2);
  v_rate numeric(6,3);
  v_incl boolean;
  v_line_total numeric(18,2);
  v_item uuid;
  a record;
  v_cost numeric(18,2);
  v_cost_total numeric(18,2) := 0;
  v_unalloc_cost numeric(18,2) := 0;
  v_subtotal numeric(18,2) := 0;
  v_disc_total numeric(18,2) := 0;
  v_tax_total numeric(18,2) := 0;
  v_total numeric(18,2) := 0;
  v_paid numeric(18,2) := 0;
  v_tendered numeric(18,2) := 0;
  v_change numeric(18,2) := 0;
  v_pm public.payment_methods%rowtype;
  v_amt numeric(18,2);
  v_journal jsonb := '[]'::jsonb;
  v_rx public.prescription_items%rowtype;
  v_rx_status public.prescription_status;
  v_batches text;
  v_fallback_cost numeric(18,4);
  v_credit numeric(18,2) := 0;
  v_balance numeric(18,2);
  v_dev public.devices%rowtype;
  v_sess public.cash_sessions%rowtype;
  v_has_cash boolean := false;
  v_cashier uuid := auth.uid();
  c jsonb;
begin
  if v_txn is null or v_branch is null then raise exception 'client_txn_id_and_branch_required' using errcode = '22023'; end if;
  v_org := app.branch_org(v_branch);
  if v_org is null then raise exception 'invalid_branch' using errcode = '22023'; end if;
  perform app.require_permission(v_org, 'sales.create', v_branch);

  -- Idempotency: serialise on the transaction id, then return any existing sale.
  perform pg_advisory_xact_lock(hashtextextended(v_org::text || v_txn::text, 0));
  select * into v_existing from public.sales where org_id = v_org and client_txn_id = v_txn;
  if found then
    return jsonb_build_object('sale_id', v_existing.id, 'sale_number', v_existing.sale_number, 'status', 'duplicate', 'total', v_existing.total);
  end if;

  select * into v_settings from public.organisation_settings where org_id = v_org;

  if v_device is not null then
    select * into v_dev from public.devices where id = v_device;
    if not found or v_dev.org_id <> v_org or v_dev.branch_id <> v_branch then raise exception 'invalid_device' using errcode = '22023'; end if;
    if v_dev.status <> 'active' then raise exception 'device_revoked' using errcode = '42501'; end if;
  elsif v_offline then
    raise exception 'offline_sales_require_registered_device' using errcode = '22023';
  end if;

  -- Offline sales keep the cashier who made them (shared terminals), if that person
  -- is an active member allowed to sell at this branch. The pushing user is logged in sync_operations.
  if v_offline and nullif(p ->> 'offline_cashier_id', '') is not null and (p ->> 'offline_cashier_id')::uuid <> auth.uid() then
    if exists (
      select 1 from public.memberships m
      where m.org_id = v_org and m.user_id = (p ->> 'offline_cashier_id')::uuid and m.status = 'active'
        and (m.is_owner or exists (
          select 1 from public.user_roles ur join public.role_permissions rp on rp.role_id = ur.role_id
          where ur.user_id = m.user_id and ur.org_id = v_org and rp.permission_code = 'sales.create'
            and (ur.branch_id is null or ur.branch_id = v_branch)))) then
      v_cashier := (p ->> 'offline_cashier_id')::uuid;
    else
      v_conflicts := v_conflicts || jsonb_build_array(jsonb_build_object('kind', 'offline_cashier_not_authorised',
        'details', jsonb_build_object('claimed_cashier', p ->> 'offline_cashier_id')));
    end if;
  end if;

  if v_customer is not null and not exists (select 1 from public.customers where id = v_customer and org_id = v_org) then
    raise exception 'invalid_customer' using errcode = '22023';
  end if;
  if jsonb_typeof(p -> 'items') <> 'array' or jsonb_array_length(p -> 'items') = 0 then
    raise exception 'items_required' using errcode = '22023';
  end if;
  if jsonb_typeof(p -> 'payments') <> 'array' or jsonb_array_length(p -> 'payments') = 0 then
    raise exception 'payments_required' using errcode = '22023';
  end if;

  -- Sale number: device-issued receipt numbers are preserved for offline sales.
  v_number := nullif(trim(p ->> 'receipt_number'), '');
  if v_number is null or exists (select 1 from public.sales where org_id = v_org and sale_number = v_number) then
    if v_number is not null then
      v_conflicts := v_conflicts || jsonb_build_array(jsonb_build_object('kind', 'receipt_number_collision', 'details', jsonb_build_object('device_number', v_number)));
    end if;
    v_number := app.next_document_number(v_org, app.branch_code(v_branch), 'sale', app.branch_code(v_branch));
  end if;

  insert into public.sales (id, org_id, branch_id, sale_number, client_txn_id, device_id, customer_id, cashier_id, origin, sold_at,
                            synced_at, subtotal, total, notes)
  values (v_sale, v_org, v_branch, v_number, v_txn, v_device, v_customer, v_cashier, case when v_offline then 'offline' else 'online' end,
          v_sold_at, case when v_offline then now() end, 0, 0, p ->> 'notes');

  -- -------------------------------------------------------------- lines
  for it in select * from jsonb_array_elements(p -> 'items') loop
    v_line := v_line + 1;
    select * into v_prod from public.products where id = (it ->> 'product_id')::uuid and org_id = v_org;
    if not found then raise exception 'invalid_product' using errcode = '22023'; end if;
    if v_prod.status <> 'active' then
      v_conflicts := app.sale_violation(v_offline, v_conflicts, 'product_inactive', jsonb_build_object('message', v_prod.name, 'product_id', v_prod.id));
    end if;
    v_qty := (it ->> 'quantity')::int;
    if v_qty is null or v_qty <= 0 then raise exception 'invalid_quantity' using errcode = '22023'; end if;

    if nullif(it ->> 'unit_id', '') is not null then
      select * into v_unit from public.product_units where id = (it ->> 'unit_id')::uuid and product_id = v_prod.id;
      if not found then raise exception 'invalid_unit' using errcode = '22023'; end if;
      v_factor := v_unit.factor; v_unit_name := v_unit.name; v_list := v_unit.selling_price;
    else
      v_unit.id := null; v_factor := 1; v_unit_name := v_prod.base_unit; v_list := v_prod.selling_price;
    end if;
    v_base := v_qty * v_factor;
    v_price := round(coalesce((it ->> 'unit_price')::numeric, v_list), 2);
    if v_price < 0 then raise exception 'invalid_price' using errcode = '22023'; end if;
    if v_price <> v_list and not app.has_permission(v_org, 'sales.override_price', v_branch) then
      v_conflicts := app.sale_violation(v_offline, v_conflicts, 'price_override_not_permitted',
        jsonb_build_object('message', v_prod.name, 'product_id', v_prod.id, 'list_price', v_list, 'charged_price', v_price));
    end if;

    v_gross := round(v_price * v_qty, 2);
    v_disc := round(coalesce((it ->> 'discount_amount')::numeric, 0), 2);
    if v_disc < 0 or v_disc > v_gross then raise exception 'invalid_discount' using errcode = '22023'; end if;
    if v_disc > 0 then
      if not app.has_permission(v_org, 'sales.discount', v_branch) then
        v_conflicts := app.sale_violation(v_offline, v_conflicts, 'discount_not_permitted', jsonb_build_object('message', v_prod.name, 'discount', v_disc));
      elsif v_gross > 0 and (v_disc / v_gross) * 100 > v_settings.max_discount_pct and not app.is_org_owner(v_org) then
        v_conflicts := app.sale_violation(v_offline, v_conflicts, 'discount_exceeds_limit',
          jsonb_build_object('message', v_prod.name, 'discount_pct', round((v_disc / v_gross) * 100, 2), 'limit_pct', v_settings.max_discount_pct));
      end if;
    end if;
    v_net := v_gross - v_disc;

    -- Tax (only if the organisation configured a rate on the product)
    v_rate := 0; v_incl := true; v_tax := 0;
    if v_prod.tax_rate_id is not null then
      select rate_pct, is_inclusive into v_rate, v_incl from public.tax_rates where id = v_prod.tax_rate_id and status = 'active';
      v_rate := coalesce(v_rate, 0); v_incl := coalesce(v_incl, true);
      if v_incl then v_tax := round(v_net * v_rate / (100 + v_rate), 2);
      else v_tax := round(v_net * v_rate / 100, 2); end if;
    end if;
    v_line_total := v_net + case when v_incl then 0 else v_tax end;

    -- Prescription control
    v_rx.id := null;
    if nullif(it ->> 'prescription_item_id', '') is not null then
      select pi.* into v_rx from public.prescription_items pi join public.prescriptions pr on pr.id = pi.prescription_id
       where pi.id = (it ->> 'prescription_item_id')::uuid and pr.org_id = v_org for update of pi;
      if not found then raise exception 'invalid_prescription_item' using errcode = '22023'; end if;
      select status into v_rx_status from public.prescriptions where id = v_rx.prescription_id;
      if v_rx_status not in ('verified', 'partially_dispensed') then
        v_conflicts := app.sale_violation(v_offline, v_conflicts, 'prescription_not_verified', jsonb_build_object('message', v_prod.name, 'prescription_item_id', v_rx.id));
      end if;
      if v_rx.product_id is not null and v_rx.product_id <> v_prod.id then
        v_conflicts := app.sale_violation(v_offline, v_conflicts, 'prescription_product_mismatch', jsonb_build_object('message', v_prod.name));
      end if;
      if v_rx.qty_dispensed + v_base > v_rx.qty_prescribed then
        v_conflicts := app.sale_violation(v_offline, v_conflicts, 'prescription_quantity_exceeded',
          jsonb_build_object('message', v_prod.name, 'remaining', v_rx.qty_prescribed - v_rx.qty_dispensed, 'requested', v_base));
      end if;
      if not app.has_permission(v_org, 'dispensing.dispense', v_branch) then
        v_conflicts := app.sale_violation(v_offline, v_conflicts, 'dispensing_not_permitted', jsonb_build_object('message', v_prod.name));
      end if;
    elsif v_prod.prescription_class in ('prescription_only', 'controlled') and v_settings.enforce_prescription_link then
      v_conflicts := app.sale_violation(v_offline, v_conflicts, 'prescription_required', jsonb_build_object('message', v_prod.name, 'product_id', v_prod.id));
    end if;

    insert into public.sale_items (sale_id, org_id, branch_id, line_no, product_id, product_name, unit_id, unit_name, unit_factor,
                                   quantity, base_qty, list_unit_price, unit_price, price_overridden, discount_amount,
                                   tax_rate_pct, tax_inclusive, tax_amount, line_total, prescription_item_id)
    values (v_sale, v_org, v_branch, v_line, v_prod.id, v_prod.name, v_unit.id, v_unit_name, v_factor, v_qty, v_base, v_list,
            v_price, v_price <> v_list, v_disc, v_rate, v_incl, v_tax, v_line_total, v_rx.id)
    returning id into v_item;

    -- FEFO allocation (row-locked). Offline: preferred batch = device's batch; shortfalls recorded.
    if v_offline and nullif(it ->> 'batch_id', '') is not null and not exists (
        select 1 from public.batches b where b.id = (it ->> 'batch_id')::uuid and b.branch_id = v_branch
          and app.batch_is_sellable(b.status, b.expiry_date, v_settings.min_days_to_expiry_for_sale, v_sold_at::date)) then
      v_conflicts := v_conflicts || jsonb_build_array(jsonb_build_object('kind', 'batch_restricted_at_sync',
        'details', jsonb_build_object('product_id', v_prod.id, 'batch_id', it ->> 'batch_id', 'message', v_prod.name)));
    end if;
    v_batches := null;
    for a in select * from app.allocate_fefo(v_branch, v_prod.id, v_base, v_sold_at::date, v_settings.min_days_to_expiry_for_sale,
                                             nullif(it ->> 'batch_id', '')::uuid, v_offline) loop
      if a.batch_id is not null then
        v_cost := round(a.qty * a.unit_cost, 2);
        insert into public.sale_item_allocations (sale_item_id, sale_id, org_id, branch_id, batch_id, batch_number, qty, unit_cost, cost_total)
        select v_item, v_sale, v_org, v_branch, a.batch_id, b.batch_number, a.qty, a.unit_cost, v_cost from public.batches b where b.id = a.batch_id;
        perform app.record_movement(a.batch_id, 'sale', -a.qty, 'sale', v_sale, null, v_device, v_sold_at);
        v_cost_total := v_cost_total + v_cost;
        v_batches := concat_ws(', ', v_batches, (select batch_number from public.batches where id = a.batch_id));
      else
        -- Offline shortfall: cost at the device's batch cost, else latest known cost.
        select b.unit_cost into v_fallback_cost from public.batches b
         where b.id = nullif(it ->> 'batch_id', '')::uuid or (b.product_id = v_prod.id and b.branch_id = v_branch)
         order by (b.id = nullif(it ->> 'batch_id', '')::uuid) desc nulls last, b.received_at desc limit 1;
        v_fallback_cost := coalesce(v_fallback_cost, v_prod.default_purchase_price, 0);
        v_cost := round(a.qty * v_fallback_cost, 2);
        insert into public.sale_item_allocations (sale_item_id, sale_id, org_id, branch_id, batch_id, batch_number, qty, unit_cost, cost_total)
        values (v_item, v_sale, v_org, v_branch, null, null, a.qty, v_fallback_cost, v_cost);
        v_unalloc_cost := v_unalloc_cost + v_cost;
        v_conflicts := v_conflicts || jsonb_build_array(jsonb_build_object('kind', 'oversold_offline',
          'details', jsonb_build_object('product_id', v_prod.id, 'product', v_prod.name, 'unallocated_qty', a.qty, 'sale_item_id', v_item)));
      end if;
    end loop;

    if v_rx.id is not null then
      update public.prescription_items set qty_dispensed = least(qty_prescribed, qty_dispensed + v_base) where id = v_rx.id;
      insert into public.dispensing_records (org_id, branch_id, prescription_id, prescription_item_id, sale_id, sale_item_id, product_id, qty, batch_numbers, dispensed_by, dispensed_at)
      values (v_org, v_branch, v_rx.prescription_id, v_rx.id, v_sale, v_item, v_prod.id, v_base, v_batches, auth.uid(), v_sold_at);
      update public.prescriptions pr set status = case
          when not exists (select 1 from public.prescription_items x where x.prescription_id = pr.id and x.qty_dispensed < x.qty_prescribed) then 'dispensed'::public.prescription_status
          else 'partially_dispensed'::public.prescription_status end
       where pr.id = v_rx.prescription_id and pr.status in ('verified', 'partially_dispensed');
    end if;

    v_subtotal := v_subtotal + v_gross;
    v_disc_total := v_disc_total + v_disc;
    v_tax_total := v_tax_total + v_tax;
    v_total := v_total + v_line_total;
  end loop;

  -- -------------------------------------------------------------- payments
  for pay in select * from jsonb_array_elements(p -> 'payments') loop
    select * into v_pm from public.payment_methods where id = (pay ->> 'payment_method_id')::uuid and org_id = v_org;
    if not found then raise exception 'invalid_payment_method' using errcode = '22023'; end if;
    if v_pm.status <> 'active' then
      v_conflicts := app.sale_violation(v_offline, v_conflicts, 'payment_method_inactive', jsonb_build_object('message', v_pm.name));
    end if;
    v_amt := round((pay ->> 'amount')::numeric, 2);
    if v_amt is null or v_amt <= 0 then raise exception 'invalid_payment_amount' using errcode = '22023'; end if;
    if v_pm.requires_reference and coalesce(trim(pay ->> 'reference'), '') = '' then
      v_conflicts := app.sale_violation(v_offline, v_conflicts, 'payment_reference_required', jsonb_build_object('message', v_pm.name));
    end if;
    v_change := 0;
    if v_pm.kind = 'cash' then
      v_has_cash := true;
      v_tendered := coalesce(round((pay ->> 'tendered')::numeric, 2), v_amt);
      if v_tendered < v_amt then raise exception 'tendered_less_than_amount' using errcode = '22023'; end if;
      v_change := v_tendered - v_amt;
    end if;
    if v_pm.kind = 'credit' then
      if v_customer is null then raise exception 'credit_sale_requires_customer' using errcode = '22023'; end if;
      if not v_settings.allow_credit_sales or not app.has_permission(v_org, 'sales.credit', v_branch)
         or not exists (select 1 from public.customers where id = v_customer and allow_credit) then
        v_conflicts := app.sale_violation(v_offline, v_conflicts, 'credit_not_permitted', jsonb_build_object('message', 'Credit sale not permitted'));
      end if;
      select coalesce(sum(amount), 0) into v_balance from public.customer_account_entries where customer_id = v_customer;
      if v_balance + v_amt > (select credit_limit from public.customers where id = v_customer) then
        v_conflicts := app.sale_violation(v_offline, v_conflicts, 'credit_limit_exceeded',
          jsonb_build_object('message', 'Credit limit exceeded', 'balance', v_balance, 'amount', v_amt));
      end if;
      v_credit := v_credit + v_amt;
    end if;
    insert into public.payments (org_id, branch_id, sale_id, payment_method_id, method_kind, amount, tendered, change_given, reference)
    values (v_org, v_branch, v_sale, v_pm.id, v_pm.kind, v_amt, case when v_pm.kind = 'cash' then v_tendered end, v_change, nullif(trim(pay ->> 'reference'), ''));
    v_paid := v_paid + v_amt;
    v_journal := v_journal || jsonb_build_array(jsonb_build_object('account_id', v_pm.account_id, 'debit', v_amt, 'memo', v_pm.name));
    v_tendered := 0;
  end loop;

  if v_paid <> v_total then
    raise exception 'payment_total_mismatch: paid % expected %', v_paid, v_total using errcode = 'P0001';
  end if;

  -- Cash session linkage
  if v_session is not null then
    select * into v_sess from public.cash_sessions where id = v_session;
    if not found or v_sess.branch_id <> v_branch then raise exception 'invalid_cash_session' using errcode = '22023'; end if;
    if v_sess.status <> 'open' then
      if v_offline then
        v_conflicts := v_conflicts || jsonb_build_array(jsonb_build_object('kind', 'synced_after_session_close',
          'details', jsonb_build_object('cash_session_id', v_session)));
      else
        raise exception 'cash_session_closed' using errcode = 'P0001';
      end if;
    end if;
  elsif v_has_cash and not v_offline then
    select id into v_session from public.cash_sessions where branch_id = v_branch and opened_by = auth.uid() and status = 'open';
    if v_session is null then raise exception 'cash_session_required' using errcode = 'P0001'; end if;
  end if;

  perform set_config('pharmaxis.sale_finalise', v_sale::text, true);
  update public.sales set subtotal = v_subtotal, discount_total = v_disc_total, tax_total = v_tax_total, total = v_total,
         amount_tendered = v_paid + (select coalesce(sum(change_given), 0) from public.payments where sale_id = v_sale),
         change_given = (select coalesce(sum(change_given), 0) from public.payments where sale_id = v_sale),
         cash_session_id = v_session, has_sync_conflict = jsonb_array_length(v_conflicts) > 0
   where id = v_sale;
  perform set_config('pharmaxis.sale_finalise', '', true);

  if v_credit > 0 then
    insert into public.customer_account_entries (org_id, branch_id, customer_id, entry_type, amount, sale_id, created_by)
    values (v_org, v_branch, v_customer, 'credit_sale', v_credit, v_sale, auth.uid());
  end if;

  -- -------------------------------------------------------------- journal
  v_journal := v_journal || jsonb_build_array(
    jsonb_build_object('account_key', 'sales_revenue', 'credit', v_total - v_tax_total),
    jsonb_build_object('account_key', 'tax_payable', 'credit', v_tax_total),
    jsonb_build_object('account_key', 'cost_of_goods_sold', 'debit', v_cost_total + v_unalloc_cost),
    jsonb_build_object('account_key', 'inventory', 'credit', v_cost_total),
    jsonb_build_object('account_key', 'inventory_adjustments', 'credit', v_unalloc_cost, 'memo', 'Unrecorded stock sold offline'));
  perform app.post_journal(v_org, v_branch, (v_sold_at at time zone (select timezone from public.organisations where id = v_org))::date,
                           'sale', v_sale, 'Sale ' || v_number, v_journal);

  for c in select * from jsonb_array_elements(v_conflicts) loop
    insert into public.sync_conflicts (org_id, branch_id, device_id, sale_id, kind, details)
    values (v_org, v_branch, v_device, v_sale, c ->> 'kind', coalesce(c -> 'details', '{}'::jsonb));
  end loop;

  return jsonb_build_object('sale_id', v_sale, 'sale_number', v_number, 'status', 'created', 'total', v_total,
                            'change_given', (select change_given from public.sales where id = v_sale),
                            'conflicts', v_conflicts);
end $$;

-- ---------------------------------------------------------------------------
-- refund_sale — refunds or reverses (part of) a completed sale.
-- p: {client_refund_id, sale_id, kind 'refund'|'reversal', reason, payment_method_id,
--     cash_session_id?, items: [{sale_item_id, base_qty}] (omit for full)}
-- Refund: returned stock goes into a QUARANTINED return batch pending inspection.
-- Reversal (error correction; goods never left): stock returns to its original batch.
-- ---------------------------------------------------------------------------
create or replace function public.refund_sale(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_client uuid := (p ->> 'client_refund_id')::uuid;
  v_kind text := coalesce(p ->> 'kind', 'refund');
  v_sale public.sales%rowtype;
  v_existing public.refunds%rowtype;
  v_refund uuid := gen_random_uuid();
  v_pm public.payment_methods%rowtype;
  v_session uuid := nullif(p ->> 'cash_session_id', '')::uuid;
  si record;
  al record;
  v_req int;
  v_left int;
  v_take int;
  v_amount numeric(18,2);
  v_tax numeric(18,2);
  v_cost numeric(18,2);
  v_total numeric(18,2) := 0;
  v_tax_total numeric(18,2) := 0;
  v_cost_returned numeric(18,2) := 0;
  v_cost_unalloc numeric(18,2) := 0;
  v_ret_batch uuid;
  v_src public.batches%rowtype;
  v_line_cost numeric(18,2);
  v_number text;
  v_remaining int;
begin
  if v_client is null then raise exception 'client_refund_id_required' using errcode = '22023'; end if;
  if v_kind not in ('refund', 'reversal') then raise exception 'invalid_kind' using errcode = '22023'; end if;
  select * into v_sale from public.sales where id = (p ->> 'sale_id')::uuid for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_permission(v_sale.org_id, case when v_kind = 'reversal' then 'sales.reverse' else 'sales.refund' end, v_sale.branch_id);

  select * into v_existing from public.refunds where org_id = v_sale.org_id and client_refund_id = v_client;
  if found then
    return jsonb_build_object('refund_id', v_existing.id, 'refund_number', v_existing.refund_number, 'status', 'duplicate', 'total', v_existing.total);
  end if;
  if v_sale.status = 'refunded' then raise exception 'sale_already_fully_refunded' using errcode = 'P0001'; end if;
  if coalesce(trim(p ->> 'reason'), '') = '' then raise exception 'reason_required' using errcode = '22023'; end if;

  select * into v_pm from public.payment_methods where id = (p ->> 'payment_method_id')::uuid and org_id = v_sale.org_id and status = 'active';
  if not found then raise exception 'invalid_payment_method' using errcode = '22023'; end if;
  if v_pm.kind = 'credit' and v_sale.customer_id is null then raise exception 'credit_refund_requires_customer' using errcode = '22023'; end if;
  if v_pm.kind = 'cash' then
    if v_session is null then
      select id into v_session from public.cash_sessions where branch_id = v_sale.branch_id and opened_by = auth.uid() and status = 'open';
    end if;
    if v_session is null or not exists (select 1 from public.cash_sessions where id = v_session and status = 'open' and branch_id = v_sale.branch_id) then
      raise exception 'cash_session_required' using errcode = 'P0001';
    end if;
  end if;

  v_number := app.next_document_number(v_sale.org_id, app.branch_code(v_sale.branch_id), 'refund', 'RF-' || app.branch_code(v_sale.branch_id));
  insert into public.refunds (id, org_id, branch_id, sale_id, refund_number, client_refund_id, kind, reason, total, payment_method_id, cash_session_id, created_by)
  values (v_refund, v_sale.org_id, v_sale.branch_id, v_sale.id, v_number, v_client, v_kind, p ->> 'reason', 0, v_pm.id,
          case when v_pm.kind = 'cash' then v_session end, auth.uid());

  for si in select * from public.sale_items where sale_id = v_sale.id order by line_no for update loop
    if jsonb_typeof(p -> 'items') = 'array' and jsonb_array_length(p -> 'items') > 0 then
      select (x ->> 'base_qty')::int into v_req from jsonb_array_elements(p -> 'items') x where (x ->> 'sale_item_id')::uuid = si.id;
    else
      v_req := si.base_qty - si.qty_refunded;
    end if;
    continue when v_req is null or v_req = 0;
    if v_req < 0 or v_req > si.base_qty - si.qty_refunded then
      raise exception 'refund_quantity_exceeds_remaining: % (remaining %)', si.product_name, si.base_qty - si.qty_refunded using errcode = 'P0001';
    end if;
    -- Amount: final line refunds the exact remainder to avoid rounding drift.
    if si.qty_refunded + v_req = si.base_qty then
      v_amount := si.line_total - coalesce((select sum(ri.amount) from public.refund_items ri join public.refunds r on r.id = ri.refund_id
                                            where ri.sale_item_id = si.id), 0);
      v_tax := si.tax_amount - coalesce((select sum(ri.tax_amount) from public.refund_items ri where ri.sale_item_id = si.id), 0);
    else
      v_amount := round(si.line_total * v_req / si.base_qty, 2);
      v_tax := round(si.tax_amount * v_req / si.base_qty, 2);
    end if;

    -- Return stock against allocations, latest allocations first.
    v_left := v_req; v_line_cost := 0;
    for al in select * from public.sale_item_allocations where sale_item_id = si.id and qty_returned < qty order by batch_id nulls first, id desc for update loop
      exit when v_left = 0;
      v_take := least(v_left, al.qty - al.qty_returned);
      v_cost := round(v_take * al.unit_cost, 2);
      update public.sale_item_allocations set qty_returned = qty_returned + v_take where id = al.id;
      if al.batch_id is null then
        v_cost_unalloc := v_cost_unalloc + v_cost;
      elsif v_kind = 'reversal' then
        perform app.record_movement(al.batch_id, 'sale_reversal', v_take, 'refund', v_refund, p ->> 'reason');
        v_cost_returned := v_cost_returned + v_cost;
      else
        select * into v_src from public.batches where id = al.batch_id;
        insert into public.batches (org_id, branch_id, product_id, batch_number, expiry_date, manufacture_date, supplier_id,
                                    source_type, source_id, parent_batch_id, unit_cost, qty_received, status, status_reason, created_by)
        values (v_src.org_id, v_src.branch_id, v_src.product_id, v_src.batch_number, v_src.expiry_date, v_src.manufacture_date, v_src.supplier_id,
                'customer_return', v_refund, v_src.id, v_src.unit_cost, v_take, 'quarantined', 'Customer return pending inspection', auth.uid())
        returning id into v_ret_batch;
        perform app.record_movement(v_ret_batch, 'customer_return', v_take, 'refund', v_refund, p ->> 'reason');
        v_cost_returned := v_cost_returned + v_cost;
      end if;
      v_line_cost := v_line_cost + v_cost;
      v_left := v_left - v_take;
    end loop;

    insert into public.refund_items (refund_id, sale_item_id, base_qty, amount, tax_amount, cost_total)
    values (v_refund, si.id, v_req, v_amount, v_tax, v_line_cost);
    update public.sale_items set qty_refunded = qty_refunded + v_req where id = si.id;
    v_total := v_total + v_amount;
    v_tax_total := v_tax_total + v_tax;
  end loop;

  if v_total = 0 and v_cost_returned = 0 and v_cost_unalloc = 0 then
    raise exception 'nothing_to_refund' using errcode = '22023';
  end if;

  -- Refunds to the original credit account reduce the receivable.
  if v_pm.kind = 'credit' then
    insert into public.customer_account_entries (org_id, branch_id, customer_id, entry_type, amount, sale_id, created_by)
    values (v_sale.org_id, v_sale.branch_id, v_sale.customer_id, 'refund_credit', -v_total, v_sale.id, auth.uid());
  end if;

  select coalesce(sum(base_qty - qty_refunded), 0) into v_remaining from public.sale_items where sale_id = v_sale.id;
  update public.sales set refunded_total = refunded_total + v_total,
         status = case when v_remaining = 0 then 'refunded'::public.sale_status else 'partially_refunded'::public.sale_status end
   where id = v_sale.id;
  -- Totals are only known after processing lines: one guarded finalisation update is allowed.
  perform set_config('pharmaxis.refund_finalise', v_refund::text, true);
  update public.refunds set total = v_total, tax_total = v_tax_total where id = v_refund;

  perform app.post_journal(v_sale.org_id, v_sale.branch_id, current_date, 'refund', v_refund,
    initcap(v_kind) || ' ' || v_number || ' of sale ' || v_sale.sale_number,
    jsonb_build_array(
      jsonb_build_object('account_key', 'sales_returns', 'debit', v_total - v_tax_total),
      jsonb_build_object('account_key', 'tax_payable', 'debit', v_tax_total),
      jsonb_build_object('account_id', v_pm.account_id, 'credit', v_total),
      jsonb_build_object('account_key', 'inventory', 'debit', v_cost_returned),
      jsonb_build_object('account_key', 'inventory_adjustments', 'debit', v_cost_unalloc),
      jsonb_build_object('account_key', 'cost_of_goods_sold', 'credit', v_cost_returned + v_cost_unalloc)));
  perform app.audit(v_sale.org_id, v_sale.branch_id, 'sale.' || v_kind, 'refunds', v_refund::text,
                    v_number || ' for ' || v_sale.sale_number || ': ' || (p ->> 'reason'));
  return jsonb_build_object('refund_id', v_refund, 'refund_number', v_number, 'status', 'created', 'total', v_total);
end $$;

-- Refunds are immutable except for the single finalisation update inside refund_sale.
drop trigger refunds_immutable on public.refunds;
create or replace function app.guard_refund()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and current_setting('pharmaxis.refund_finalise', true) = old.id::text
     and (new.sale_id, new.kind, new.payment_method_id, new.refund_number) is not distinct from (old.sale_id, old.kind, old.payment_method_id, old.refund_number) then
    return new;
  end if;
  raise exception 'immutable_record: refunds' using errcode = 'P0001';
end $$;
create trigger refunds_guard before update or delete on public.refunds for each row execute function app.guard_refund();

-- ---------------------------------------------------------------------------
-- Customer payments (settling credit)
-- ---------------------------------------------------------------------------
create or replace function public.record_customer_payment(p_branch uuid, p_customer uuid, p_amount numeric, p_payment_method uuid, p_reference text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_org uuid := app.branch_org(p_branch);
  v_pm public.payment_methods%rowtype;
  v_id uuid;
  v_amt numeric(18,2) := round(p_amount, 2);
begin
  perform app.require_permission(v_org, 'sales.credit', p_branch);
  if v_amt is null or v_amt <= 0 then raise exception 'invalid_amount' using errcode = '22023'; end if;
  if not exists (select 1 from public.customers where id = p_customer and org_id = v_org) then raise exception 'invalid_customer' using errcode = '22023'; end if;
  select * into v_pm from public.payment_methods where id = p_payment_method and org_id = v_org and status = 'active';
  if not found or v_pm.kind = 'credit' then raise exception 'invalid_payment_method' using errcode = '22023'; end if;
  insert into public.customer_account_entries (org_id, branch_id, customer_id, entry_type, amount, payment_method_id, reference, created_by)
  values (v_org, p_branch, p_customer, 'payment', -v_amt, v_pm.id, p_reference, auth.uid()) returning id into v_id;
  perform app.post_journal(v_org, p_branch, current_date, 'customer_payment', v_id, 'Customer account payment',
    jsonb_build_array(
      jsonb_build_object('account_id', v_pm.account_id, 'debit', v_amt),
      jsonb_build_object('account_key', 'accounts_receivable', 'credit', v_amt)));
  perform app.audit(v_org, p_branch, 'customer.payment_recorded', 'customer_account_entries', v_id::text);
  return v_id;
end $$;

-- ---------------------------------------------------------------------------
-- Prescriptions
-- p: {branch_id, customer_id, prescriber_name, prescriber_registration_no?, prescriber_facility?,
--     prescriber_phone?, prescription_date, notes?, attachment_path?,
--     items: [{product_id?, prescribed_text, strength?, dosage_instructions, duration?, qty_prescribed}]}
-- ---------------------------------------------------------------------------
create or replace function public.create_prescription(p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_branch uuid := (p ->> 'branch_id')::uuid;
  v_org uuid := app.branch_org(v_branch);
  v_id uuid;
  it jsonb;
begin
  perform app.require_permission(v_org, 'prescriptions.manage', v_branch);
  if not exists (select 1 from public.customers where id = (p ->> 'customer_id')::uuid and org_id = v_org) then
    raise exception 'invalid_customer' using errcode = '22023';
  end if;
  if coalesce(trim(p ->> 'prescriber_name'), '') = '' then raise exception 'prescriber_required' using errcode = '22023'; end if;
  if (p ->> 'prescription_date')::date > current_date then raise exception 'prescription_date_in_future' using errcode = '22023'; end if;
  if jsonb_typeof(p -> 'items') <> 'array' or jsonb_array_length(p -> 'items') = 0 then raise exception 'items_required' using errcode = '22023'; end if;
  insert into public.prescriptions (org_id, branch_id, prescription_number, customer_id, prescriber_name, prescriber_registration_no,
                                    prescriber_facility, prescriber_phone, prescription_date, notes, attachment_path, created_by)
  values (v_org, v_branch, app.next_document_number(v_org, app.branch_code(v_branch), 'prescription', 'RX-' || app.branch_code(v_branch)),
          (p ->> 'customer_id')::uuid, trim(p ->> 'prescriber_name'), p ->> 'prescriber_registration_no', p ->> 'prescriber_facility',
          p ->> 'prescriber_phone', (p ->> 'prescription_date')::date, p ->> 'notes', p ->> 'attachment_path', auth.uid())
  returning id into v_id;
  for it in select * from jsonb_array_elements(p -> 'items') loop
    if nullif(it ->> 'product_id', '') is not null and not exists (select 1 from public.products where id = (it ->> 'product_id')::uuid and org_id = v_org) then
      raise exception 'invalid_product' using errcode = '22023';
    end if;
    insert into public.prescription_items (prescription_id, product_id, prescribed_text, strength, dosage_instructions, duration, qty_prescribed)
    values (v_id, nullif(it ->> 'product_id', '')::uuid, it ->> 'prescribed_text', it ->> 'strength', it ->> 'dosage_instructions',
            it ->> 'duration', (it ->> 'qty_prescribed')::int);
  end loop;
  perform app.audit(v_org, v_branch, 'prescription.received', 'prescriptions', v_id::text);
  return v_id;
end $$;

create or replace function public.verify_prescription(p_id uuid, p_notes text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.prescriptions%rowtype;
begin
  select * into v from public.prescriptions where id = p_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_permission(v.org_id, 'prescriptions.verify', v.branch_id);
  if v.status <> 'received' then raise exception 'invalid_status_transition' using errcode = 'P0001'; end if;
  if exists (select 1 from public.prescription_items where prescription_id = p_id and product_id is null) then
    raise exception 'map_all_items_to_products_before_verifying' using errcode = 'P0001';
  end if;
  update public.prescriptions set status = 'verified', verified_by = auth.uid(), verified_at = now(), verification_notes = p_notes where id = p_id;
  perform app.audit(v.org_id, v.branch_id, 'prescription.verified', 'prescriptions', p_id::text, p_notes);
end $$;

create or replace function public.close_prescription(p_id uuid, p_cancel boolean, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.prescriptions%rowtype;
begin
  select * into v from public.prescriptions where id = p_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_permission(v.org_id, 'prescriptions.manage', v.branch_id);
  if v.status in ('closed', 'cancelled') then raise exception 'invalid_status_transition' using errcode = 'P0001'; end if;
  if p_cancel and exists (select 1 from public.dispensing_records where prescription_id = p_id) then
    raise exception 'cannot_cancel_dispensed_prescription' using errcode = 'P0001';
  end if;
  update public.prescriptions set status = case when p_cancel then 'cancelled'::public.prescription_status else 'closed'::public.prescription_status end,
         closed_by = auth.uid(), closed_at = now(), close_reason = p_reason where id = p_id;
  perform app.audit(v.org_id, v.branch_id, case when p_cancel then 'prescription.cancelled' else 'prescription.closed' end, 'prescriptions', p_id::text, p_reason);
end $$;

-- ---------------------------------------------------------------------------
-- Offline sync endpoint.
-- p_ops: [{"op_id": uuid, "type": "sale.complete", "payload": {...}}]
-- Each op runs in its own subtransaction; a failure does not block others.
-- ---------------------------------------------------------------------------
create or replace function public.sync_push(p_device uuid, p_ops jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_dev public.devices%rowtype;
  op jsonb;
  v_res jsonb;
  v_out jsonb := '[]'::jsonb;
  v_status text;
  v_payload jsonb;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select * into v_dev from public.devices where id = p_device;
  if not found or not app.can_access_branch(v_dev.branch_id) then raise exception 'invalid_device' using errcode = '42501'; end if;
  if v_dev.status <> 'active' then raise exception 'device_revoked' using errcode = '42501'; end if;
  if jsonb_typeof(p_ops) <> 'array' then raise exception 'ops_must_be_array' using errcode = '22023'; end if;
  if jsonb_array_length(p_ops) > 200 then raise exception 'too_many_ops' using errcode = '22023'; end if;

  for op in select * from jsonb_array_elements(p_ops) loop
    begin
      if op ->> 'type' = 'sale.complete' then
        v_payload := (op -> 'payload') || jsonb_build_object('client_txn_id', op ->> 'op_id', 'device_id', p_device, 'branch_id', v_dev.branch_id);
        v_res := public.complete_sale(v_payload);
      elsif op ->> 'type' = 'refund.create' then
        v_res := public.refund_sale((op -> 'payload') || jsonb_build_object('client_refund_id', op ->> 'op_id'));
      else
        raise exception 'unsupported_op_type: %', op ->> 'type' using errcode = '22023';
      end if;
      v_status := case when v_res ->> 'status' = 'duplicate' then 'duplicate' else 'applied' end;
      insert into public.sync_operations (org_id, device_id, op_id, op_type, status, result, submitted_by)
      values (v_dev.org_id, p_device, (op ->> 'op_id')::uuid, op ->> 'type', v_status, v_res, auth.uid());
      v_out := v_out || jsonb_build_array(jsonb_build_object('op_id', op ->> 'op_id', 'status', v_status, 'result', v_res));
    exception when others then
      insert into public.sync_operations (org_id, device_id, op_id, op_type, status, error, submitted_by)
      values (v_dev.org_id, p_device, (op ->> 'op_id')::uuid, coalesce(op ->> 'type', 'unknown'), 'rejected', sqlerrm, auth.uid());
      v_out := v_out || jsonb_build_array(jsonb_build_object('op_id', op ->> 'op_id', 'status', 'rejected', 'error', sqlerrm, 'code', sqlstate));
    end;
  end loop;
  update public.devices set last_sync_at = now(), last_seen_at = now() where id = p_device;
  return v_out;
end $$;

create or replace function public.resolve_sync_conflict(p_id uuid, p_dismiss boolean, p_notes text)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.sync_conflicts%rowtype;
begin
  select * into v from public.sync_conflicts where id = p_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_permission(v.org_id, 'sync.resolve_conflicts', v.branch_id);
  if v.status <> 'open' then raise exception 'conflict_not_open' using errcode = 'P0001'; end if;
  if coalesce(trim(p_notes), '') = '' then raise exception 'notes_required' using errcode = '22023'; end if;
  update public.sync_conflicts set status = case when p_dismiss then 'dismissed' else 'resolved' end,
         resolution_notes = p_notes, resolved_by = auth.uid(), resolved_at = now() where id = p_id;
  perform app.audit(v.org_id, v.branch_id, 'sync_conflict.' || case when p_dismiss then 'dismissed' else 'resolved' end,
                    'sync_conflicts', p_id::text, p_notes);
end $$;

-- ---------------------------------------------------------------------------
-- POS offline snapshot: everything a terminal needs to sell without network.
-- ---------------------------------------------------------------------------
create or replace function public.get_pos_snapshot(p_branch uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_org uuid := app.branch_org(p_branch);
begin
  perform app.require_permission(v_org, 'sales.create', p_branch);
  return jsonb_build_object(
    'generated_at', now(),
    'branch_id', p_branch,
    'org_id', v_org,
    'settings', (select to_jsonb(s) - 'updated_at' from public.organisation_settings s where s.org_id = v_org),
    'products', coalesce((select jsonb_agg(jsonb_build_object(
        'id', p.id, 'sku', p.sku, 'name', p.name, 'generic_name', p.generic_name, 'strength', p.strength,
        'dosage_form', p.dosage_form, 'base_unit', p.base_unit, 'selling_price', p.selling_price,
        'prescription_class', p.prescription_class, 'tax_rate_pct', tr.rate_pct, 'tax_inclusive', tr.is_inclusive,
        'status', p.status, 'category_id', p.category_id))
      from public.products p left join public.tax_rates tr on tr.id = p.tax_rate_id and tr.status = 'active'
      where p.org_id = v_org and p.status = 'active'), '[]'::jsonb),
    'units', coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'product_id', u.product_id, 'name', u.name,
        'factor', u.factor, 'selling_price', u.selling_price, 'is_default_sale_unit', u.is_default_sale_unit))
      from public.product_units u where u.org_id = v_org and u.status = 'active'), '[]'::jsonb),
    'barcodes', coalesce((select jsonb_agg(jsonb_build_object('barcode', b.barcode, 'product_id', b.product_id, 'unit_id', b.unit_id))
      from public.product_barcodes b where b.org_id = v_org), '[]'::jsonb),
    'batches', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'product_id', b.product_id, 'batch_number', b.batch_number,
        'expiry_date', b.expiry_date, 'qty_on_hand', b.qty_on_hand, 'status', b.status, 'received_at', b.received_at))
      from public.batches b where b.branch_id = p_branch and b.qty_on_hand > 0), '[]'::jsonb),
    'payment_methods', coalesce((select jsonb_agg(jsonb_build_object('id', pm.id, 'code', pm.code, 'name', pm.name, 'kind', pm.kind,
        'requires_reference', pm.requires_reference) order by pm.sort_order)
      from public.payment_methods pm where pm.org_id = v_org and pm.status = 'active'), '[]'::jsonb)
  );
end $$;
