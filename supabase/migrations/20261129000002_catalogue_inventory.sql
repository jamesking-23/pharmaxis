-- =============================================================================
-- PharmAxis — Migration 0002: Catalogue, suppliers, customers, inventory ledger
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Tax rates (none seeded: tax rules are NOT assumed — see docs/BUSINESS-RULES.md)
-- ---------------------------------------------------------------------------
create table public.tax_rates (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  name text not null,
  rate_pct numeric(6,3) not null check (rate_pct between 0 and 100),
  is_inclusive boolean not null default true,
  status public.record_status not null default 'active',
  created_at timestamptz not null default now(),
  unique (org_id, name)
);

-- ---------------------------------------------------------------------------
-- Catalogue reference data
-- ---------------------------------------------------------------------------
create table public.product_categories (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  parent_id uuid references public.product_categories (id) on delete set null,
  status public.record_status not null default 'active',
  created_at timestamptz not null default now(),
  unique (org_id, name)
);

create table public.product_brands (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  manufacturer text,
  created_at timestamptz not null default now(),
  unique (org_id, name)
);

create table public.dosage_forms (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  name text not null,
  unique (org_id, name)
);

create type public.product_kind as enum ('medicine', 'medical_device', 'cosmetic', 'supplement', 'consumable', 'other');
create type public.prescription_class as enum ('none', 'pharmacy_only', 'prescription_only', 'controlled');

-- ---------------------------------------------------------------------------
-- Products. Quantities are tracked in integer BASE UNITS (e.g. tablet, bottle).
-- Selling price is per base unit; pack units carry their own price & factor.
-- ---------------------------------------------------------------------------
create table public.products (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  sku text not null check (length(trim(sku)) between 1 and 60),
  name text not null check (length(trim(name)) between 2 and 200),
  generic_name text,
  brand_id uuid references public.product_brands (id) on delete set null,
  category_id uuid references public.product_categories (id) on delete set null,
  kind public.product_kind not null default 'medicine',
  active_ingredients text,
  strength text,
  dosage_form text,
  base_unit text not null default 'unit',
  pack_size_description text,
  prescription_class public.prescription_class not null default 'none',
  is_batch_tracked boolean not null default true,
  requires_expiry boolean not null default true,
  selling_price numeric(18,2) not null default 0 check (selling_price >= 0),
  default_purchase_price numeric(18,4) check (default_purchase_price >= 0),
  tax_rate_id uuid references public.tax_rates (id) on delete set null,
  reorder_level int not null default 0 check (reorder_level >= 0),
  reorder_quantity int not null default 0 check (reorder_quantity >= 0),
  status public.record_status not null default 'active',
  notes text,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, sku),
  unique (org_id, id)
);
create index products_org_name on public.products (org_id, lower(name));
create index products_org_generic on public.products (org_id, lower(generic_name));
create index products_category on public.products (category_id);
create trigger products_touch before update on public.products
  for each row execute function app.touch_updated_at();

create table public.product_units (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  name text not null,
  factor int not null check (factor >= 1),
  selling_price numeric(18,2) not null check (selling_price >= 0),
  is_default_sale_unit boolean not null default false,
  status public.record_status not null default 'active',
  created_at timestamptz not null default now(),
  unique (product_id, name)
);

create table public.product_barcodes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  unit_id uuid references public.product_units (id) on delete cascade,
  barcode text not null check (length(trim(barcode)) between 3 and 64),
  created_at timestamptz not null default now(),
  -- A barcode identifies exactly one product/unit within an organisation.
  unique (org_id, barcode)
);
create index product_barcodes_product on public.product_barcodes (product_id);

-- Price history (append-only, written by trigger)
create table public.product_price_history (
  id bigint generated always as identity primary key,
  org_id uuid not null,
  product_id uuid not null references public.products (id) on delete cascade,
  old_price numeric(18,2),
  new_price numeric(18,2) not null,
  changed_by uuid references auth.users (id),
  changed_at timestamptz not null default now()
);
create index product_price_history_product on public.product_price_history (product_id, changed_at desc);

create or replace function app.track_price_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.selling_price is distinct from old.selling_price then
    insert into public.product_price_history (org_id, product_id, old_price, new_price, changed_by)
    values (new.org_id, new.id, case when tg_op = 'UPDATE' then old.selling_price end, new.selling_price, auth.uid());
  end if;
  return null;
end $$;
create trigger products_price_history after insert or update of selling_price on public.products
  for each row execute function app.track_price_change();

-- ---------------------------------------------------------------------------
-- Suppliers
-- ---------------------------------------------------------------------------
create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  code text,
  name text not null check (length(trim(name)) between 2 and 200),
  contact_person text,
  phone text,
  email text,
  address text,
  tax_identification_number text,
  license_number text,
  payment_terms_days int not null default 30 check (payment_terms_days between 0 and 365),
  notes text,
  status public.record_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, name)
);
create trigger suppliers_touch before update on public.suppliers
  for each row execute function app.touch_updated_at();

create table public.supplier_contacts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  supplier_id uuid not null references public.suppliers (id) on delete cascade,
  name text not null,
  role text,
  phone text,
  email text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Customers / patients
-- ---------------------------------------------------------------------------
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  full_name text not null check (length(trim(full_name)) between 2 and 200),
  phone text,
  email text,
  date_of_birth date,
  sex text check (sex in ('female', 'male', 'other', 'unspecified')),
  address text,
  allergies text,
  notes text,
  allow_credit boolean not null default false,
  credit_limit numeric(18,2) not null default 0 check (credit_limit >= 0),
  status public.record_status not null default 'active',
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index customers_org_name on public.customers (org_id, lower(full_name));
create index customers_org_phone on public.customers (org_id, phone);
create trigger customers_touch before update on public.customers
  for each row execute function app.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Batches. qty_on_hand is a cache maintained ONLY by the stock ledger trigger.
-- ---------------------------------------------------------------------------
create type public.batch_status as enum ('available', 'quarantined', 'recalled', 'damaged', 'disposed');

create table public.batches (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete restrict,
  product_id uuid not null references public.products (id) on delete restrict,
  batch_number text not null check (length(trim(batch_number)) between 1 and 80),
  expiry_date date,
  manufacture_date date,
  supplier_id uuid references public.suppliers (id) on delete set null,
  source_type text not null check (source_type in ('goods_receipt', 'opening_balance', 'transfer', 'customer_return', 'adjustment')),
  source_id uuid,
  parent_batch_id uuid references public.batches (id) on delete set null,
  received_at timestamptz not null default now(),
  unit_cost numeric(18,4) not null check (unit_cost >= 0),
  qty_received int not null check (qty_received >= 0),
  qty_on_hand int not null default 0 check (qty_on_hand >= 0),
  status public.batch_status not null default 'available',
  status_reason text,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (manufacture_date is null or expiry_date is null or manufacture_date <= expiry_date)
);
create index batches_fefo on public.batches (branch_id, product_id, status, expiry_date nulls last, received_at)
  where qty_on_hand > 0;
create index batches_product on public.batches (product_id);
create index batches_number on public.batches (org_id, batch_number);
create index batches_expiry on public.batches (org_id, expiry_date) where qty_on_hand > 0;
create trigger batches_touch before update on public.batches
  for each row execute function app.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Stock movement ledger — the authoritative record of every inventory change.
-- ---------------------------------------------------------------------------
create type public.movement_type as enum (
  'opening_balance', 'receipt', 'sale', 'customer_return', 'adjustment_in', 'adjustment_out',
  'transfer_out', 'transfer_in', 'stocktake_gain', 'stocktake_loss', 'disposal',
  'purchase_return', 'sale_reversal');

create table public.stock_movements (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.organisations (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete restrict,
  batch_id uuid not null references public.batches (id) on delete restrict,
  product_id uuid not null references public.products (id) on delete restrict,
  movement_type public.movement_type not null,
  qty_change int not null check (qty_change <> 0),
  balance_after int not null default 0,
  unit_cost numeric(18,4) not null,
  reference_type text not null,
  reference_id uuid,
  reason text,
  created_by uuid references auth.users (id),
  device_id uuid references public.devices (id) on delete set null,
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index stock_movements_batch on public.stock_movements (batch_id, id);
create index stock_movements_product on public.stock_movements (branch_id, product_id, occurred_at desc);
create index stock_movements_ref on public.stock_movements (reference_type, reference_id);
create index stock_movements_org_time on public.stock_movements (org_id, occurred_at desc);

-- Apply each movement to its batch under a row lock. Negative stock is impossible.
create or replace function app.apply_stock_movement()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_batch public.batches%rowtype;
  v_new int;
begin
  select * into v_batch from public.batches where id = new.batch_id for update;
  if not found then
    raise exception 'batch_not_found' using errcode = 'P0002';
  end if;
  if v_batch.branch_id <> new.branch_id or v_batch.product_id <> new.product_id or v_batch.org_id <> new.org_id then
    raise exception 'movement_batch_mismatch' using errcode = 'P0001';
  end if;
  v_new := v_batch.qty_on_hand + new.qty_change;
  if v_new < 0 then
    raise exception 'insufficient_stock: batch % has %, change %', v_batch.batch_number, v_batch.qty_on_hand, new.qty_change
      using errcode = 'P0001';
  end if;
  -- Session flag lets the guard trigger distinguish ledger updates from direct edits.
  perform set_config('pharmaxis.ledger_write', 'on', true);
  update public.batches set qty_on_hand = v_new where id = new.batch_id;
  perform set_config('pharmaxis.ledger_write', 'off', true);
  new.balance_after := v_new;
  if new.created_by is null then new.created_by := auth.uid(); end if;
  return new;
end $$;

create trigger stock_movements_apply before insert on public.stock_movements
  for each row execute function app.apply_stock_movement();
create trigger stock_movements_immutable before update or delete on public.stock_movements
  for each row execute function app.prevent_mutation();

-- Guard: qty_on_hand may only change through the ledger.
create or replace function app.guard_batch_quantity()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.qty_on_hand is distinct from old.qty_on_hand
     and coalesce(current_setting('pharmaxis.ledger_write', true), 'off') <> 'on' then
    raise exception 'batch_quantity_is_ledger_controlled' using errcode = 'P0001';
  end if;
  if new.unit_cost is distinct from old.unit_cost or new.product_id is distinct from old.product_id
     or new.branch_id is distinct from old.branch_id then
    raise exception 'batch_identity_fields_are_immutable' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger batches_guard before update on public.batches
  for each row execute function app.guard_batch_quantity();

-- Batches start at zero; their opening quantity arrives through a movement.
create or replace function app.guard_batch_insert()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.qty_on_hand <> 0 then
    raise exception 'batch_must_start_empty' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger batches_guard_insert before insert on public.batches
  for each row execute function app.guard_batch_insert();

-- Sellability: available status, not expired (with configurable minimum shelf life).
create or replace function app.batch_is_sellable(p_status public.batch_status, p_expiry date, p_min_days int, p_on date)
returns boolean language sql immutable as $$
  select p_status = 'available' and (p_expiry is null or p_expiry > p_on + coalesce(p_min_days, 0));
$$;

-- Insert a movement; returns its id.
create or replace function app.record_movement(
  p_batch uuid, p_type public.movement_type, p_qty int, p_ref_type text, p_ref_id uuid,
  p_reason text default null, p_device uuid default null, p_occurred_at timestamptz default null)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  v_b public.batches%rowtype;
  v_id bigint;
begin
  select * into v_b from public.batches where id = p_batch;
  if not found then raise exception 'batch_not_found' using errcode = 'P0002'; end if;
  insert into public.stock_movements
    (org_id, branch_id, batch_id, product_id, movement_type, qty_change, unit_cost, reference_type, reference_id, reason, device_id, occurred_at)
  values
    (v_b.org_id, v_b.branch_id, v_b.id, v_b.product_id, p_type, p_qty, v_b.unit_cost, p_ref_type, p_ref_id, p_reason, p_device, coalesce(p_occurred_at, now()))
  returning id into v_id;
  return v_id;
end $$;

-- FEFO allocation with row locks. Raises insufficient_stock if not enough sellable stock.
-- p_preferred_batch: allocate from this batch first (e.g. batch scanned/selected or recorded offline).
create or replace function app.allocate_fefo(
  p_branch uuid, p_product uuid, p_qty int, p_on date, p_min_days int,
  p_preferred_batch uuid default null, p_allow_partial boolean default false)
returns table (batch_id uuid, qty int, unit_cost numeric)
language plpgsql security definer set search_path = '' as $$
declare
  v_remaining int := p_qty;
  r record;
  v_take int;
begin
  if p_qty <= 0 then
    raise exception 'invalid_quantity' using errcode = '22023';
  end if;
  for r in
    select b.id, b.qty_on_hand, b.unit_cost
    from public.batches b
    where b.branch_id = p_branch and b.product_id = p_product and b.qty_on_hand > 0
      and app.batch_is_sellable(b.status, b.expiry_date, p_min_days, p_on)
    order by (b.id = p_preferred_batch) desc nulls last, b.expiry_date asc nulls last, b.received_at asc, b.id
    for update
  loop
    exit when v_remaining = 0;
    v_take := least(v_remaining, r.qty_on_hand);
    batch_id := r.id; qty := v_take; unit_cost := r.unit_cost;
    return next;
    v_remaining := v_remaining - v_take;
  end loop;
  if v_remaining > 0 and not p_allow_partial then
    raise exception 'insufficient_stock: % units short', v_remaining using errcode = 'P0001';
  end if;
  if v_remaining > 0 then
    batch_id := null; qty := v_remaining; unit_cost := null;
    return next;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Stock levels (per product/branch), visible quantities only (no costs)
-- ---------------------------------------------------------------------------
create or replace view public.v_stock_levels with (security_invoker = true) as
select
  p.org_id,
  b.branch_id,
  p.id as product_id,
  p.sku,
  p.name,
  p.generic_name,
  p.base_unit,
  p.reorder_level,
  p.category_id,
  coalesce(sum(b.qty_on_hand) filter (where b.status = 'available' and (b.expiry_date is null or b.expiry_date > current_date)), 0)::int as qty_sellable,
  coalesce(sum(b.qty_on_hand) filter (where b.status = 'available' and b.expiry_date <= current_date), 0)::int as qty_expired,
  coalesce(sum(b.qty_on_hand) filter (where b.status <> 'available'), 0)::int as qty_restricted,
  coalesce(sum(b.qty_on_hand), 0)::int as qty_total,
  min(b.expiry_date) filter (where b.qty_on_hand > 0 and b.status = 'available' and b.expiry_date > current_date) as next_expiry
from public.products p
join public.batches b on b.product_id = p.id
group by p.org_id, b.branch_id, p.id;

-- ---------------------------------------------------------------------------
-- Stock adjustments (request → approve → post)
-- ---------------------------------------------------------------------------
create type public.approval_status as enum ('draft', 'pending_approval', 'approved', 'rejected', 'posted', 'cancelled');

create table public.adjustment_reasons (
  code text primary key,
  label text not null,
  direction text not null check (direction in ('in', 'out', 'either'))
);
insert into public.adjustment_reasons (code, label, direction) values
  ('damaged', 'Damaged / broken', 'out'),
  ('expired_writeoff', 'Expired stock write-off', 'out'),
  ('theft_loss', 'Theft or unexplained loss', 'out'),
  ('count_correction', 'Count correction', 'either'),
  ('found_stock', 'Found stock', 'in'),
  ('sample_or_internal_use', 'Sample / internal use', 'out'),
  ('data_entry_error', 'Data entry correction', 'either');

create table public.stock_adjustments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete restrict,
  adjustment_number text not null,
  status public.approval_status not null default 'pending_approval',
  notes text,
  requested_by uuid not null references auth.users (id),
  requested_at timestamptz not null default now(),
  decided_by uuid references auth.users (id),
  decided_at timestamptz,
  decision_notes text,
  unique (org_id, adjustment_number)
);
create table public.stock_adjustment_lines (
  id uuid primary key default gen_random_uuid(),
  adjustment_id uuid not null references public.stock_adjustments (id) on delete cascade,
  batch_id uuid not null references public.batches (id) on delete restrict,
  qty_change int not null check (qty_change <> 0),
  reason_code text not null references public.adjustment_reasons (code),
  note text
);
create index stock_adjustment_lines_adj on public.stock_adjustment_lines (adjustment_id);

-- ---------------------------------------------------------------------------
-- Stock transfers between branches
-- ---------------------------------------------------------------------------
create type public.transfer_status as enum ('draft', 'in_transit', 'received', 'cancelled');

create table public.stock_transfers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  transfer_number text not null,
  from_branch_id uuid not null references public.branches (id),
  to_branch_id uuid not null references public.branches (id),
  status public.transfer_status not null default 'draft',
  notes text,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  dispatched_by uuid references auth.users (id),
  dispatched_at timestamptz,
  received_by uuid references auth.users (id),
  received_at timestamptz,
  check (from_branch_id <> to_branch_id),
  unique (org_id, transfer_number)
);
create table public.stock_transfer_lines (
  id uuid primary key default gen_random_uuid(),
  transfer_id uuid not null references public.stock_transfers (id) on delete cascade,
  product_id uuid not null references public.products (id),
  qty_requested int not null check (qty_requested > 0)
);
create index stock_transfer_lines_transfer on public.stock_transfer_lines (transfer_id);

-- One row per source batch allocated at dispatch (FEFO).
create table public.stock_transfer_items (
  id uuid primary key default gen_random_uuid(),
  transfer_id uuid not null references public.stock_transfers (id) on delete cascade,
  transfer_line_id uuid not null references public.stock_transfer_lines (id) on delete cascade,
  source_batch_id uuid not null references public.batches (id),
  qty_dispatched int not null check (qty_dispatched > 0),
  qty_received int check (qty_received >= 0),
  destination_batch_id uuid references public.batches (id),
  unit_cost numeric(18,4) not null
);
create index stock_transfer_items_transfer on public.stock_transfer_items (transfer_id);

-- ---------------------------------------------------------------------------
-- Stocktakes
-- ---------------------------------------------------------------------------
create type public.stocktake_status as enum ('counting', 'submitted', 'approved', 'posted', 'cancelled');

create table public.stocktakes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  branch_id uuid not null references public.branches (id),
  stocktake_number text not null,
  title text not null,
  category_id uuid references public.product_categories (id),
  status public.stocktake_status not null default 'counting',
  started_by uuid not null references auth.users (id),
  started_at timestamptz not null default now(),
  submitted_by uuid references auth.users (id),
  submitted_at timestamptz,
  approved_by uuid references auth.users (id),
  approved_at timestamptz,
  notes text,
  unique (org_id, stocktake_number)
);
create table public.stocktake_lines (
  id uuid primary key default gen_random_uuid(),
  stocktake_id uuid not null references public.stocktakes (id) on delete cascade,
  batch_id uuid not null references public.batches (id),
  product_id uuid not null references public.products (id),
  expected_qty int not null,
  counted_qty int check (counted_qty >= 0),
  counted_by uuid references auth.users (id),
  counted_at timestamptz,
  note text,
  unique (stocktake_id, batch_id)
);

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.tax_rates enable row level security;
alter table public.product_categories enable row level security;
alter table public.product_brands enable row level security;
alter table public.dosage_forms enable row level security;
alter table public.products enable row level security;
alter table public.product_units enable row level security;
alter table public.product_barcodes enable row level security;
alter table public.product_price_history enable row level security;
alter table public.suppliers enable row level security;
alter table public.supplier_contacts enable row level security;
alter table public.customers enable row level security;
alter table public.batches enable row level security;
alter table public.stock_movements enable row level security;
alter table public.adjustment_reasons enable row level security;
alter table public.stock_adjustments enable row level security;
alter table public.stock_adjustment_lines enable row level security;
alter table public.stock_transfers enable row level security;
alter table public.stock_transfer_lines enable row level security;
alter table public.stock_transfer_items enable row level security;
alter table public.stocktakes enable row level security;
alter table public.stocktake_lines enable row level security;

-- Organisation-level master data: members read; permission holders write.
create policy tax_rates_select on public.tax_rates for select to authenticated using (app.is_org_member(org_id));
create policy tax_rates_write on public.tax_rates for all to authenticated
  using (app.has_permission(org_id, 'settings.manage')) with check (app.has_permission(org_id, 'settings.manage'));

create policy product_categories_select on public.product_categories for select to authenticated using (app.is_org_member(org_id));
create policy product_categories_write on public.product_categories for all to authenticated
  using (app.has_permission_any_branch(org_id, 'products.manage')) with check (app.has_permission_any_branch(org_id, 'products.manage'));

create policy product_brands_select on public.product_brands for select to authenticated using (app.is_org_member(org_id));
create policy product_brands_write on public.product_brands for all to authenticated
  using (app.has_permission_any_branch(org_id, 'products.manage')) with check (app.has_permission_any_branch(org_id, 'products.manage'));

create policy dosage_forms_select on public.dosage_forms for select to authenticated using (app.is_org_member(org_id));
create policy dosage_forms_write on public.dosage_forms for all to authenticated
  using (app.has_permission_any_branch(org_id, 'products.manage')) with check (app.has_permission_any_branch(org_id, 'products.manage'));

create policy products_select on public.products for select to authenticated using (app.is_org_member(org_id));
create policy products_insert on public.products for insert to authenticated
  with check (app.has_permission_any_branch(org_id, 'products.manage'));
create policy products_update on public.products for update to authenticated
  using (app.has_permission_any_branch(org_id, 'products.manage')) with check (app.has_permission_any_branch(org_id, 'products.manage'));

create policy product_units_select on public.product_units for select to authenticated using (app.is_org_member(org_id));
create policy product_units_write on public.product_units for all to authenticated
  using (app.has_permission_any_branch(org_id, 'products.manage')) with check (app.has_permission_any_branch(org_id, 'products.manage'));

create policy product_barcodes_select on public.product_barcodes for select to authenticated using (app.is_org_member(org_id));
create policy product_barcodes_write on public.product_barcodes for all to authenticated
  using (app.has_permission_any_branch(org_id, 'products.manage')) with check (app.has_permission_any_branch(org_id, 'products.manage'));

create policy product_price_history_select on public.product_price_history for select to authenticated using (app.is_org_member(org_id));

create policy suppliers_select on public.suppliers for select to authenticated
  using (app.has_permission_any_branch(org_id, 'purchasing.view') or app.has_permission_any_branch(org_id, 'inventory.view'));
create policy suppliers_write on public.suppliers for all to authenticated
  using (app.has_permission_any_branch(org_id, 'suppliers.manage')) with check (app.has_permission_any_branch(org_id, 'suppliers.manage'));
create policy supplier_contacts_select on public.supplier_contacts for select to authenticated
  using (app.has_permission_any_branch(org_id, 'purchasing.view'));
create policy supplier_contacts_write on public.supplier_contacts for all to authenticated
  using (app.has_permission_any_branch(org_id, 'suppliers.manage')) with check (app.has_permission_any_branch(org_id, 'suppliers.manage'));

create policy customers_select on public.customers for select to authenticated
  using (app.has_permission_any_branch(org_id, 'customers.view'));
create policy customers_insert on public.customers for insert to authenticated
  with check (app.has_permission_any_branch(org_id, 'customers.manage'));
create policy customers_update on public.customers for update to authenticated
  using (app.has_permission_any_branch(org_id, 'customers.manage')) with check (app.has_permission_any_branch(org_id, 'customers.manage'));

-- Branch-scoped inventory: read only where the user can access the branch.
-- All writes go through SECURITY DEFINER functions (no write policies).
create policy batches_select on public.batches for select to authenticated
  using (app.can_access_branch(branch_id));
create policy stock_movements_select on public.stock_movements for select to authenticated
  using (app.can_access_branch(branch_id) and app.has_permission(org_id, 'inventory.view', branch_id));
create policy adjustment_reasons_select on public.adjustment_reasons for select to authenticated using (true);
create policy stock_adjustments_select on public.stock_adjustments for select to authenticated
  using (app.can_access_branch(branch_id) and app.has_permission(org_id, 'inventory.view', branch_id));
create policy stock_adjustment_lines_select on public.stock_adjustment_lines for select to authenticated
  using (exists (select 1 from public.stock_adjustments a where a.id = adjustment_id
                 and app.can_access_branch(a.branch_id) and app.has_permission(a.org_id, 'inventory.view', a.branch_id)));
create policy stock_transfers_select on public.stock_transfers for select to authenticated
  using (app.can_access_branch(from_branch_id) or app.can_access_branch(to_branch_id));
create policy stock_transfer_lines_select on public.stock_transfer_lines for select to authenticated
  using (exists (select 1 from public.stock_transfers t where t.id = transfer_id
                 and (app.can_access_branch(t.from_branch_id) or app.can_access_branch(t.to_branch_id))));
create policy stock_transfer_items_select on public.stock_transfer_items for select to authenticated
  using (exists (select 1 from public.stock_transfers t where t.id = transfer_id
                 and (app.can_access_branch(t.from_branch_id) or app.can_access_branch(t.to_branch_id))));
create policy stocktakes_select on public.stocktakes for select to authenticated
  using (app.can_access_branch(branch_id) and app.has_permission(org_id, 'inventory.view', branch_id));
create policy stocktake_lines_select on public.stocktake_lines for select to authenticated
  using (exists (select 1 from public.stocktakes s where s.id = stocktake_id
                 and app.can_access_branch(s.branch_id) and app.has_permission(s.org_id, 'inventory.view', s.branch_id)));

-- ---------------------------------------------------------------------------
-- Cost confidentiality: cost columns are hidden from the Data API roles by
-- column grants; authorised users read them through cost views below.
-- ---------------------------------------------------------------------------
revoke select on public.batches from authenticated, anon;
grant select (id, org_id, branch_id, product_id, batch_number, expiry_date, manufacture_date, supplier_id,
              source_type, source_id, parent_batch_id, received_at, qty_received, qty_on_hand, status,
              status_reason, created_by, created_at, updated_at) on public.batches to authenticated;

revoke select on public.stock_movements from authenticated, anon;
grant select (id, org_id, branch_id, batch_id, product_id, movement_type, qty_change, balance_after,
              reference_type, reference_id, reason, created_by, device_id, occurred_at, created_at)
  on public.stock_movements to authenticated;

revoke select on public.products from authenticated, anon;
grant select (id, org_id, sku, name, generic_name, brand_id, category_id, kind, active_ingredients, strength,
              dosage_form, base_unit, pack_size_description, prescription_class, is_batch_tracked,
              requires_expiry, selling_price, tax_rate_id, reorder_level, reorder_quantity, status, notes,
              created_by, created_at, updated_at) on public.products to authenticated;
grant insert, update on public.products to authenticated;

-- Cost views: owner-privileged (security_invoker = false) with explicit permission filters.
create or replace view public.v_batch_costs with (security_barrier = true) as
select b.id as batch_id, b.org_id, b.branch_id, b.product_id, b.unit_cost,
       (b.qty_on_hand * b.unit_cost)::numeric(18,2) as stock_value
from public.batches b
where app.can_access_branch(b.branch_id) and app.has_permission(b.org_id, 'inventory.view_costs', b.branch_id);

create or replace view public.v_product_costs with (security_barrier = true) as
select p.id as product_id, p.org_id, p.default_purchase_price
from public.products p
where app.has_permission_any_branch(p.org_id, 'inventory.view_costs');

create or replace view public.v_movement_costs with (security_barrier = true) as
select m.id as movement_id, m.org_id, m.branch_id, m.unit_cost, (m.qty_change * m.unit_cost)::numeric(18,2) as value_change
from public.stock_movements m
where app.can_access_branch(m.branch_id) and app.has_permission(m.org_id, 'inventory.view_costs', m.branch_id);

grant select on public.v_batch_costs, public.v_product_costs, public.v_movement_costs to authenticated;
revoke all on public.v_batch_costs, public.v_product_costs, public.v_movement_costs from anon;
grant select on public.v_stock_levels to authenticated;
revoke all on public.v_stock_levels from anon;

-- Audit master data changes
create trigger audit_products after insert or update on public.products
  for each row execute function app.audit_row_change();
create trigger audit_suppliers after insert or update on public.suppliers
  for each row execute function app.audit_row_change();
create trigger audit_customers after insert or update on public.customers
  for each row execute function app.audit_row_change();
create trigger audit_batches after update of status on public.batches
  for each row execute function app.audit_row_change();
create trigger audit_tax_rates after insert or update or delete on public.tax_rates
  for each row execute function app.audit_row_change();
create trigger audit_barcodes after insert or update or delete on public.product_barcodes
  for each row execute function app.audit_row_change();
