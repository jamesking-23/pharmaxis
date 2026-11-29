-- =============================================================================
-- PharmAxis — Migration 0004: Purchasing, payables and inventory workflows
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Purchase orders
-- ---------------------------------------------------------------------------
create type public.po_status as enum ('draft', 'pending_approval', 'approved', 'partially_received', 'received', 'cancelled', 'closed');

create table public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  branch_id uuid not null references public.branches (id),
  supplier_id uuid not null references public.suppliers (id),
  po_number text not null,
  status public.po_status not null default 'draft',
  order_date date not null default current_date,
  expected_date date,
  notes text,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  submitted_at timestamptz,
  approved_by uuid references auth.users (id),
  approved_at timestamptz,
  decision_notes text,
  cancelled_reason text,
  updated_at timestamptz not null default now(),
  unique (org_id, po_number)
);
create index purchase_orders_branch on public.purchase_orders (branch_id, status);
create trigger purchase_orders_touch before update on public.purchase_orders
  for each row execute function app.touch_updated_at();

create table public.purchase_order_lines (
  id uuid primary key default gen_random_uuid(),
  po_id uuid not null references public.purchase_orders (id) on delete cascade,
  product_id uuid not null references public.products (id),
  qty_ordered int not null check (qty_ordered > 0),
  unit_cost_estimate numeric(18,4) not null default 0 check (unit_cost_estimate >= 0),
  qty_received int not null default 0 check (qty_received >= 0),
  note text
);
create index purchase_order_lines_po on public.purchase_order_lines (po_id);

-- ---------------------------------------------------------------------------
-- Goods receipts (GRN). Only POSTED receipts change inventory.
-- ---------------------------------------------------------------------------
create table public.goods_receipts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  branch_id uuid not null references public.branches (id),
  supplier_id uuid not null references public.suppliers (id),
  po_id uuid references public.purchase_orders (id),
  grn_number text not null,
  status text not null default 'draft' check (status in ('draft', 'posted', 'cancelled')),
  supplier_invoice_number text,
  supplier_invoice_date date,
  received_date date not null default current_date,
  notes text,
  total_cost numeric(18,2) not null default 0,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  posted_by uuid references auth.users (id),
  posted_at timestamptz,
  unique (org_id, grn_number)
);
create index goods_receipts_branch on public.goods_receipts (branch_id, status);

create table public.goods_receipt_lines (
  id uuid primary key default gen_random_uuid(),
  grn_id uuid not null references public.goods_receipts (id) on delete cascade,
  po_line_id uuid references public.purchase_order_lines (id),
  product_id uuid not null references public.products (id),
  batch_number text not null check (length(trim(batch_number)) between 1 and 80),
  expiry_date date,
  manufacture_date date,
  qty_received int not null check (qty_received > 0),
  qty_free int not null default 0 check (qty_free >= 0),
  unit_cost numeric(18,4) not null check (unit_cost >= 0),
  batch_id uuid references public.batches (id),
  discrepancy_note text
);
create index goods_receipt_lines_grn on public.goods_receipt_lines (grn_id);

-- ---------------------------------------------------------------------------
-- Payables
-- ---------------------------------------------------------------------------
create table public.supplier_invoices (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  branch_id uuid not null references public.branches (id),
  supplier_id uuid not null references public.suppliers (id),
  goods_receipt_id uuid references public.goods_receipts (id),
  invoice_number text,
  invoice_date date not null,
  due_date date not null,
  amount numeric(18,2) not null check (amount >= 0),
  amount_paid numeric(18,2) not null default 0 check (amount_paid >= 0),
  amount_credited numeric(18,2) not null default 0 check (amount_credited >= 0),
  status text not null default 'open' check (status in ('open', 'partially_paid', 'paid')),
  created_at timestamptz not null default now(),
  check (amount_paid + amount_credited <= amount)
);
create index supplier_invoices_supplier on public.supplier_invoices (supplier_id, status);

create table public.supplier_payments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  branch_id uuid not null references public.branches (id),
  supplier_id uuid not null references public.suppliers (id),
  invoice_id uuid references public.supplier_invoices (id),
  payment_number text not null,
  payment_date date not null,
  amount numeric(18,2) not null check (amount > 0),
  payment_method_id uuid not null references public.payment_methods (id),
  reference text,
  notes text,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  unique (org_id, payment_number)
);
create index supplier_payments_supplier on public.supplier_payments (supplier_id);

create table public.purchase_returns (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  branch_id uuid not null references public.branches (id),
  supplier_id uuid not null references public.suppliers (id),
  return_number text not null,
  reason text not null,
  total_cost numeric(18,2) not null default 0,
  invoice_id uuid references public.supplier_invoices (id),
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  unique (org_id, return_number)
);
create table public.purchase_return_lines (
  id uuid primary key default gen_random_uuid(),
  return_id uuid not null references public.purchase_returns (id) on delete cascade,
  batch_id uuid not null references public.batches (id),
  qty int not null check (qty > 0),
  unit_cost numeric(18,4) not null
);

-- Supplier balances (amount owed) — derived, never stored.
create or replace view public.v_supplier_balances with (security_invoker = true) as
select s.org_id, s.id as supplier_id, s.name,
  coalesce((select sum(i.amount) from public.supplier_invoices i where i.supplier_id = s.id), 0)::numeric(18,2) as total_invoiced,
  coalesce((select sum(p.amount) from public.supplier_payments p where p.supplier_id = s.id), 0)::numeric(18,2) as total_paid,
  coalesce((select sum(r.total_cost) from public.purchase_returns r where r.supplier_id = s.id), 0)::numeric(18,2) as total_returned,
  (coalesce((select sum(i.amount) from public.supplier_invoices i where i.supplier_id = s.id), 0)
   - coalesce((select sum(p.amount) from public.supplier_payments p where p.supplier_id = s.id), 0)
   - coalesce((select sum(r.total_cost) from public.purchase_returns r where r.supplier_id = s.id), 0))::numeric(18,2) as balance_due,
  (select min(i.due_date) from public.supplier_invoices i where i.supplier_id = s.id and i.status <> 'paid') as oldest_due_date
from public.suppliers s;

-- ---------------------------------------------------------------------------
-- Disposal records (compliance)
-- ---------------------------------------------------------------------------
create table public.disposal_records (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  branch_id uuid not null references public.branches (id),
  disposal_number text not null,
  batch_id uuid not null references public.batches (id),
  product_id uuid not null references public.products (id),
  qty int not null check (qty > 0),
  unit_cost numeric(18,4) not null,
  reason text not null,
  method text not null,
  witness_name text,
  authority_reference text,
  disposed_at timestamptz not null default now(),
  created_by uuid not null references auth.users (id),
  unique (org_id, disposal_number)
);

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.purchase_orders enable row level security;
alter table public.purchase_order_lines enable row level security;
alter table public.goods_receipts enable row level security;
alter table public.goods_receipt_lines enable row level security;
alter table public.supplier_invoices enable row level security;
alter table public.supplier_payments enable row level security;
alter table public.purchase_returns enable row level security;
alter table public.purchase_return_lines enable row level security;
alter table public.disposal_records enable row level security;

create policy purchase_orders_select on public.purchase_orders for select to authenticated
  using (app.has_permission(org_id, 'purchasing.view', branch_id));
create policy purchase_order_lines_select on public.purchase_order_lines for select to authenticated
  using (exists (select 1 from public.purchase_orders po where po.id = po_id and app.has_permission(po.org_id, 'purchasing.view', po.branch_id)));
create policy goods_receipts_select on public.goods_receipts for select to authenticated
  using (app.has_permission(org_id, 'purchasing.view', branch_id) or app.has_permission(org_id, 'inventory.receive', branch_id));
create policy goods_receipt_lines_select on public.goods_receipt_lines for select to authenticated
  using (exists (select 1 from public.goods_receipts g where g.id = grn_id
     and (app.has_permission(g.org_id, 'purchasing.view', g.branch_id) or app.has_permission(g.org_id, 'inventory.receive', g.branch_id))));
create policy supplier_invoices_select on public.supplier_invoices for select to authenticated
  using (app.has_permission(org_id, 'purchasing.view', branch_id) or app.has_permission(org_id, 'finance.view', branch_id));
create policy supplier_payments_select on public.supplier_payments for select to authenticated
  using (app.has_permission(org_id, 'purchasing.view', branch_id) or app.has_permission(org_id, 'finance.view', branch_id));
create policy purchase_returns_select on public.purchase_returns for select to authenticated
  using (app.has_permission(org_id, 'purchasing.view', branch_id));
create policy purchase_return_lines_select on public.purchase_return_lines for select to authenticated
  using (exists (select 1 from public.purchase_returns r where r.id = return_id and app.has_permission(r.org_id, 'purchasing.view', r.branch_id)));
create policy disposal_records_select on public.disposal_records for select to authenticated
  using (app.has_permission(org_id, 'compliance.view', branch_id) or app.has_permission(org_id, 'inventory.view', branch_id));

grant select on public.v_supplier_balances to authenticated;
revoke all on public.v_supplier_balances from anon;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function app.branch_code(p_branch uuid)
returns text language sql stable security definer set search_path = '' as $$
  select code from public.branches where id = p_branch;
$$;

create or replace function app.settings(p_org uuid)
returns public.organisation_settings language sql stable security definer set search_path = '' as $$
  select * from public.organisation_settings where org_id = p_org;
$$;

-- Segregation of duties: approver must differ from requester unless allowed.
create or replace function app.assert_can_approve(p_org uuid, p_requester uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if p_requester = auth.uid() and not app.is_org_owner(p_org) and not (app.settings(p_org)).allow_self_approval then
    raise exception 'self_approval_not_allowed' using errcode = '42501';
  end if;
end $$;

create or replace function app.assert_branch_in_org(p_branch uuid, p_org uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.branches where id = p_branch and org_id = p_org and status = 'active') then
    raise exception 'invalid_branch' using errcode = '22023';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Purchase order RPCs
-- ---------------------------------------------------------------------------
-- p_lines: [{"product_id", "qty_ordered", "unit_cost_estimate", "note"}]
create or replace function public.save_purchase_order(
  p_id uuid, p_branch uuid, p_supplier uuid, p_expected_date date, p_notes text, p_lines jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_org uuid := app.branch_org(p_branch);
  v_id uuid := p_id;
  v_po public.purchase_orders%rowtype;
  l jsonb;
begin
  perform app.require_permission(v_org, 'purchasing.create_po', p_branch);
  if not exists (select 1 from public.suppliers where id = p_supplier and org_id = v_org and status = 'active') then
    raise exception 'invalid_supplier' using errcode = '22023';
  end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'lines_required' using errcode = '22023';
  end if;
  if v_id is null then
    insert into public.purchase_orders (org_id, branch_id, supplier_id, po_number, expected_date, notes, created_by)
    values (v_org, p_branch, p_supplier, app.next_document_number(v_org, app.branch_code(p_branch), 'po', 'PO-' || app.branch_code(p_branch)),
            p_expected_date, p_notes, auth.uid())
    returning id into v_id;
  else
    select * into v_po from public.purchase_orders where id = v_id for update;
    if not found or v_po.org_id <> v_org then raise exception 'not_found' using errcode = 'P0002'; end if;
    if v_po.status <> 'draft' then raise exception 'only_draft_orders_can_be_edited' using errcode = 'P0001'; end if;
    update public.purchase_orders set supplier_id = p_supplier, expected_date = p_expected_date, notes = p_notes, branch_id = p_branch where id = v_id;
    delete from public.purchase_order_lines where po_id = v_id;
  end if;
  for l in select * from jsonb_array_elements(p_lines) loop
    if not exists (select 1 from public.products where id = (l ->> 'product_id')::uuid and org_id = v_org) then
      raise exception 'invalid_product' using errcode = '22023';
    end if;
    insert into public.purchase_order_lines (po_id, product_id, qty_ordered, unit_cost_estimate, note)
    values (v_id, (l ->> 'product_id')::uuid, (l ->> 'qty_ordered')::int, coalesce((l ->> 'unit_cost_estimate')::numeric, 0), l ->> 'note');
  end loop;
  perform app.audit(v_org, p_branch, case when p_id is null then 'po.created' else 'po.updated' end, 'purchase_orders', v_id::text);
  return v_id;
end $$;

create or replace function public.submit_purchase_order(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.purchase_orders%rowtype;
begin
  select * into v from public.purchase_orders where id = p_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_permission(v.org_id, 'purchasing.create_po', v.branch_id);
  if v.status <> 'draft' then raise exception 'invalid_status_transition' using errcode = 'P0001'; end if;
  update public.purchase_orders set status = 'pending_approval', submitted_at = now() where id = p_id;
  perform app.audit(v.org_id, v.branch_id, 'po.submitted', 'purchase_orders', p_id::text);
end $$;

create or replace function public.decide_purchase_order(p_id uuid, p_approve boolean, p_notes text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.purchase_orders%rowtype;
begin
  select * into v from public.purchase_orders where id = p_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_permission(v.org_id, 'purchasing.approve_po', v.branch_id);
  if v.status <> 'pending_approval' then raise exception 'invalid_status_transition' using errcode = 'P0001'; end if;
  perform app.assert_can_approve(v.org_id, v.created_by);
  update public.purchase_orders
     set status = case when p_approve then 'approved'::public.po_status else 'draft'::public.po_status end,
         approved_by = case when p_approve then auth.uid() end,
         approved_at = case when p_approve then now() end,
         decision_notes = p_notes
   where id = p_id;
  perform app.audit(v.org_id, v.branch_id, case when p_approve then 'po.approved' else 'po.returned_to_draft' end, 'purchase_orders', p_id::text, p_notes);
end $$;

create or replace function public.cancel_purchase_order(p_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.purchase_orders%rowtype;
begin
  select * into v from public.purchase_orders where id = p_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_permission(v.org_id, 'purchasing.create_po', v.branch_id);
  if v.status in ('received', 'cancelled', 'closed') then raise exception 'invalid_status_transition' using errcode = 'P0001'; end if;
  if v.status = 'partially_received' then
    update public.purchase_orders set status = 'closed', cancelled_reason = p_reason where id = p_id;
  else
    update public.purchase_orders set status = 'cancelled', cancelled_reason = p_reason where id = p_id;
  end if;
  perform app.audit(v.org_id, v.branch_id, 'po.cancelled', 'purchase_orders', p_id::text, p_reason);
end $$;

-- ---------------------------------------------------------------------------
-- Goods receipt RPCs
-- ---------------------------------------------------------------------------
-- p_lines: [{"po_line_id"?, "product_id", "batch_number", "expiry_date", "manufacture_date",
--            "qty_received", "qty_free", "unit_cost", "discrepancy_note"}]
create or replace function public.save_goods_receipt(
  p_id uuid, p_branch uuid, p_supplier uuid, p_po uuid, p_invoice_number text, p_invoice_date date,
  p_received_date date, p_notes text, p_lines jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_org uuid := app.branch_org(p_branch);
  v_id uuid := p_id;
  v_g public.goods_receipts%rowtype;
  v_po public.purchase_orders%rowtype;
  v_prod public.products%rowtype;
  l jsonb;
begin
  perform app.require_permission(v_org, 'inventory.receive', p_branch);
  if not exists (select 1 from public.suppliers where id = p_supplier and org_id = v_org) then
    raise exception 'invalid_supplier' using errcode = '22023';
  end if;
  if p_po is not null then
    select * into v_po from public.purchase_orders where id = p_po;
    if not found or v_po.org_id <> v_org or v_po.branch_id <> p_branch or v_po.supplier_id <> p_supplier then
      raise exception 'purchase_order_mismatch' using errcode = '22023';
    end if;
    if v_po.status not in ('approved', 'partially_received') then
      raise exception 'purchase_order_not_approved' using errcode = 'P0001';
    end if;
  end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'lines_required' using errcode = '22023';
  end if;
  if p_received_date > current_date then raise exception 'received_date_in_future' using errcode = '22023'; end if;

  if v_id is null then
    insert into public.goods_receipts (org_id, branch_id, supplier_id, po_id, grn_number, supplier_invoice_number,
                                       supplier_invoice_date, received_date, notes, created_by)
    values (v_org, p_branch, p_supplier, p_po,
            app.next_document_number(v_org, app.branch_code(p_branch), 'grn', 'GRN-' || app.branch_code(p_branch)),
            p_invoice_number, p_invoice_date, coalesce(p_received_date, current_date), p_notes, auth.uid())
    returning id into v_id;
  else
    select * into v_g from public.goods_receipts where id = v_id for update;
    if not found or v_g.org_id <> v_org then raise exception 'not_found' using errcode = 'P0002'; end if;
    if v_g.status <> 'draft' then raise exception 'only_draft_receipts_can_be_edited' using errcode = 'P0001'; end if;
    update public.goods_receipts set supplier_id = p_supplier, po_id = p_po, supplier_invoice_number = p_invoice_number,
      supplier_invoice_date = p_invoice_date, received_date = coalesce(p_received_date, current_date), notes = p_notes, branch_id = p_branch
     where id = v_id;
    delete from public.goods_receipt_lines where grn_id = v_id;
  end if;

  for l in select * from jsonb_array_elements(p_lines) loop
    select * into v_prod from public.products where id = (l ->> 'product_id')::uuid and org_id = v_org;
    if not found then raise exception 'invalid_product' using errcode = '22023'; end if;
    if v_prod.requires_expiry and nullif(l ->> 'expiry_date', '') is null then
      raise exception 'expiry_date_required: %', v_prod.name using errcode = '22023';
    end if;
    if nullif(l ->> 'po_line_id', '') is not null and not exists (
      select 1 from public.purchase_order_lines pl where pl.id = (l ->> 'po_line_id')::uuid and pl.po_id = p_po and pl.product_id = v_prod.id) then
      raise exception 'invalid_po_line' using errcode = '22023';
    end if;
    insert into public.goods_receipt_lines (grn_id, po_line_id, product_id, batch_number, expiry_date, manufacture_date,
                                            qty_received, qty_free, unit_cost, discrepancy_note)
    values (v_id, nullif(l ->> 'po_line_id', '')::uuid, v_prod.id, trim(l ->> 'batch_number'),
            nullif(l ->> 'expiry_date', '')::date, nullif(l ->> 'manufacture_date', '')::date,
            (l ->> 'qty_received')::int, coalesce((l ->> 'qty_free')::int, 0), (l ->> 'unit_cost')::numeric,
            l ->> 'discrepancy_note');
  end loop;
  update public.goods_receipts g set total_cost = (
    select coalesce(sum(round(gl.qty_received * gl.unit_cost, 2)), 0) from public.goods_receipt_lines gl where gl.grn_id = g.id)
  where g.id = v_id;
  return v_id;
end $$;

-- Posting: creates batches + receipt movements, updates PO, creates payable, journals.
-- Free goods (qty_free) enter stock at zero cost in the same batch by blending:
-- batch unit_cost = (qty_received * unit_cost) / (qty_received + qty_free).
create or replace function public.post_goods_receipt(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v public.goods_receipts%rowtype;
  l record;
  v_batch uuid;
  v_total numeric(18,2) := 0;
  v_qty int;
  v_cost numeric(18,4);
  v_line_value numeric(18,2);
  v_terms int;
  v_open int;
begin
  select * into v from public.goods_receipts where id = p_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_permission(v.org_id, 'inventory.receive', v.branch_id);
  if v.status <> 'draft' then raise exception 'receipt_already_posted' using errcode = 'P0001'; end if;

  for l in
    select gl.*, p.requires_expiry, p.name as product_name
    from public.goods_receipt_lines gl join public.products p on p.id = gl.product_id
    where gl.grn_id = p_id order by gl.id
  loop
    if l.expiry_date is not null and l.expiry_date <= v.received_date then
      raise exception 'cannot_receive_expired_stock: % batch %', l.product_name, l.batch_number using errcode = 'P0001';
    end if;
    v_qty := l.qty_received + l.qty_free;
    v_line_value := round(l.qty_received * l.unit_cost, 2);
    v_cost := round((l.qty_received * l.unit_cost) / v_qty, 4);
    insert into public.batches (org_id, branch_id, product_id, batch_number, expiry_date, manufacture_date, supplier_id,
                                source_type, source_id, unit_cost, qty_received, created_by, received_at)
    values (v.org_id, v.branch_id, l.product_id, l.batch_number, l.expiry_date, l.manufacture_date, v.supplier_id,
            'goods_receipt', p_id, v_cost, v_qty, auth.uid(), now())
    returning id into v_batch;
    perform app.record_movement(v_batch, 'receipt', v_qty, 'goods_receipt', p_id, 'GRN ' || v.grn_number);
    update public.goods_receipt_lines set batch_id = v_batch where id = l.id;
    if l.po_line_id is not null then
      update public.purchase_order_lines set qty_received = qty_received + l.qty_received where id = l.po_line_id;
    end if;
    v_total := v_total + v_line_value;
  end loop;

  update public.goods_receipts set status = 'posted', posted_by = auth.uid(), posted_at = now(), total_cost = v_total where id = p_id;

  if v.po_id is not null then
    select count(*) into v_open from public.purchase_order_lines where po_id = v.po_id and qty_received < qty_ordered;
    update public.purchase_orders set status = case when v_open = 0 then 'received'::public.po_status else 'partially_received'::public.po_status end
     where id = v.po_id;
  end if;

  select payment_terms_days into v_terms from public.suppliers where id = v.supplier_id;
  if v_total > 0 then
    insert into public.supplier_invoices (org_id, branch_id, supplier_id, goods_receipt_id, invoice_number, invoice_date, due_date, amount)
    values (v.org_id, v.branch_id, v.supplier_id, p_id, v.supplier_invoice_number,
            coalesce(v.supplier_invoice_date, v.received_date), coalesce(v.supplier_invoice_date, v.received_date) + coalesce(v_terms, 30), v_total);
  end if;

  perform app.post_journal(v.org_id, v.branch_id, v.received_date, 'goods_receipt', p_id, 'Goods received ' || v.grn_number,
    jsonb_build_array(
      jsonb_build_object('account_key', 'inventory', 'debit', v_total),
      jsonb_build_object('account_key', 'accounts_payable', 'credit', v_total)));
  perform app.audit(v.org_id, v.branch_id, 'grn.posted', 'goods_receipts', p_id::text, v.grn_number);
end $$;

create or replace function public.cancel_goods_receipt(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.goods_receipts%rowtype;
begin
  select * into v from public.goods_receipts where id = p_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_permission(v.org_id, 'inventory.receive', v.branch_id);
  if v.status <> 'draft' then raise exception 'only_draft_receipts_can_be_cancelled' using errcode = 'P0001'; end if;
  update public.goods_receipts set status = 'cancelled' where id = p_id;
end $$;

-- ---------------------------------------------------------------------------
-- Supplier payments & purchase returns
-- ---------------------------------------------------------------------------
create or replace function public.record_supplier_payment(
  p_branch uuid, p_supplier uuid, p_amount numeric, p_payment_method uuid, p_payment_date date,
  p_reference text default null, p_invoice uuid default null, p_notes text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_org uuid := app.branch_org(p_branch);
  v_id uuid;
  v_pm public.payment_methods%rowtype;
  v_inv public.supplier_invoices%rowtype;
  v_amt numeric(18,2) := round(p_amount, 2);
begin
  perform app.require_permission(v_org, 'purchasing.pay_suppliers', p_branch);
  if v_amt is null or v_amt <= 0 then raise exception 'invalid_amount' using errcode = '22023'; end if;
  if p_payment_date > current_date then raise exception 'payment_date_in_future' using errcode = '22023'; end if;
  if not exists (select 1 from public.suppliers where id = p_supplier and org_id = v_org) then
    raise exception 'invalid_supplier' using errcode = '22023';
  end if;
  select * into v_pm from public.payment_methods where id = p_payment_method and org_id = v_org and status = 'active';
  if not found or v_pm.kind = 'credit' then raise exception 'invalid_payment_method' using errcode = '22023'; end if;
  if p_invoice is not null then
    select * into v_inv from public.supplier_invoices where id = p_invoice for update;
    if not found or v_inv.supplier_id <> p_supplier then raise exception 'invalid_invoice' using errcode = '22023'; end if;
    if v_inv.amount_paid + v_inv.amount_credited + v_amt > v_inv.amount then
      raise exception 'payment_exceeds_invoice_balance' using errcode = 'P0001';
    end if;
    update public.supplier_invoices
       set amount_paid = amount_paid + v_amt,
           status = case when amount_paid + amount_credited + v_amt >= amount then 'paid' else 'partially_paid' end
     where id = p_invoice;
  end if;
  insert into public.supplier_payments (org_id, branch_id, supplier_id, invoice_id, payment_number, payment_date, amount,
                                        payment_method_id, reference, notes, created_by)
  values (v_org, p_branch, p_supplier, p_invoice, app.next_document_number(v_org, 'org', 'supplier_payment', 'SP'),
          p_payment_date, v_amt, p_payment_method, p_reference, p_notes, auth.uid())
  returning id into v_id;
  perform app.post_journal(v_org, p_branch, p_payment_date, 'supplier_payment', v_id, 'Supplier payment',
    jsonb_build_array(
      jsonb_build_object('account_key', 'accounts_payable', 'debit', v_amt),
      jsonb_build_object('account_id', v_pm.account_id, 'credit', v_amt)));
  perform app.audit(v_org, p_branch, 'supplier.payment_recorded', 'supplier_payments', v_id::text);
  return v_id;
end $$;

-- p_lines: [{"batch_id", "qty"}]
create or replace function public.create_purchase_return(
  p_branch uuid, p_supplier uuid, p_reason text, p_lines jsonb, p_invoice uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_org uuid := app.branch_org(p_branch);
  v_id uuid;
  l jsonb;
  v_b public.batches%rowtype;
  v_total numeric(18,2) := 0;
begin
  perform app.require_permission(v_org, 'inventory.receive', p_branch);
  if coalesce(trim(p_reason), '') = '' then raise exception 'reason_required' using errcode = '22023'; end if;
  insert into public.purchase_returns (org_id, branch_id, supplier_id, return_number, reason, invoice_id, created_by)
  values (v_org, p_branch, p_supplier, app.next_document_number(v_org, app.branch_code(p_branch), 'purchase_return', 'PR-' || app.branch_code(p_branch)),
          p_reason, p_invoice, auth.uid())
  returning id into v_id;
  for l in select * from jsonb_array_elements(p_lines) loop
    select * into v_b from public.batches where id = (l ->> 'batch_id')::uuid;
    if not found or v_b.branch_id <> p_branch then raise exception 'invalid_batch' using errcode = '22023'; end if;
    insert into public.purchase_return_lines (return_id, batch_id, qty, unit_cost) values (v_id, v_b.id, (l ->> 'qty')::int, v_b.unit_cost);
    perform app.record_movement(v_b.id, 'purchase_return', -((l ->> 'qty')::int), 'purchase_return', v_id, p_reason);
    v_total := v_total + round((l ->> 'qty')::int * v_b.unit_cost, 2);
  end loop;
  update public.purchase_returns set total_cost = v_total where id = v_id;
  if p_invoice is not null then
    update public.supplier_invoices
       set amount_credited = amount_credited + least(v_total, amount - amount_paid - amount_credited),
           status = case when amount_paid + amount_credited + least(v_total, amount - amount_paid - amount_credited) >= amount then 'paid' else status end
     where id = p_invoice and supplier_id = p_supplier;
  end if;
  perform app.post_journal(v_org, p_branch, current_date, 'purchase_return', v_id, 'Return to supplier',
    jsonb_build_array(
      jsonb_build_object('account_key', 'accounts_payable', 'debit', v_total),
      jsonb_build_object('account_key', 'inventory', 'credit', v_total)));
  perform app.audit(v_org, p_branch, 'purchase_return.posted', 'purchase_returns', v_id::text, p_reason);
  return v_id;
end $$;

-- ---------------------------------------------------------------------------
-- Opening stock (onboarding / migration from previous system)
-- p_lines: [{"product_id", "batch_number", "expiry_date", "qty", "unit_cost"}]
-- ---------------------------------------------------------------------------
create or replace function public.post_opening_stock(p_branch uuid, p_lines jsonb)
returns int language plpgsql security definer set search_path = '' as $$
declare
  v_org uuid := app.branch_org(p_branch);
  l jsonb;
  v_batch uuid;
  v_prod public.products%rowtype;
  v_total numeric(18,2) := 0;
  v_n int := 0;
  v_ref uuid := gen_random_uuid();
begin
  perform app.require_permission(v_org, 'inventory.receive', p_branch);
  for l in select * from jsonb_array_elements(p_lines) loop
    select * into v_prod from public.products where id = (l ->> 'product_id')::uuid and org_id = v_org;
    if not found then raise exception 'invalid_product' using errcode = '22023'; end if;
    if (l ->> 'qty')::int <= 0 then raise exception 'invalid_quantity' using errcode = '22023'; end if;
    if v_prod.requires_expiry and nullif(l ->> 'expiry_date', '') is null then
      raise exception 'expiry_date_required: %', v_prod.name using errcode = '22023';
    end if;
    insert into public.batches (org_id, branch_id, product_id, batch_number, expiry_date, source_type, source_id, unit_cost, qty_received, created_by)
    values (v_org, p_branch, v_prod.id, coalesce(nullif(trim(l ->> 'batch_number'), ''), 'OPENING'),
            nullif(l ->> 'expiry_date', '')::date, 'opening_balance', v_ref, coalesce((l ->> 'unit_cost')::numeric, 0), (l ->> 'qty')::int, auth.uid())
    returning id into v_batch;
    perform app.record_movement(v_batch, 'opening_balance', (l ->> 'qty')::int, 'opening_balance', v_ref, 'Opening stock');
    v_total := v_total + round((l ->> 'qty')::int * coalesce((l ->> 'unit_cost')::numeric, 0), 2);
    v_n := v_n + 1;
  end loop;
  perform app.post_journal(v_org, p_branch, current_date, 'opening_balance', v_ref, 'Opening stock',
    jsonb_build_array(
      jsonb_build_object('account_key', 'inventory', 'debit', v_total),
      jsonb_build_object('account_key', 'opening_balance_equity', 'credit', v_total)));
  perform app.audit(v_org, p_branch, 'inventory.opening_stock', 'stock_movements', v_ref::text, v_n || ' batches');
  return v_n;
end $$;

-- ---------------------------------------------------------------------------
-- Stock adjustments
-- p_lines: [{"batch_id", "qty_change", "reason_code", "note"}]
-- ---------------------------------------------------------------------------
create or replace function app.post_stock_adjustment(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v public.stock_adjustments%rowtype;
  l record;
  v_value numeric(18,2) := 0;
begin
  select * into v from public.stock_adjustments where id = p_id for update;
  for l in select al.*, b.unit_cost from public.stock_adjustment_lines al join public.batches b on b.id = al.batch_id where al.adjustment_id = p_id loop
    perform app.record_movement(l.batch_id,
      case when l.qty_change > 0 then 'adjustment_in'::public.movement_type else 'adjustment_out'::public.movement_type end,
      l.qty_change, 'stock_adjustment', p_id, l.reason_code || coalesce(': ' || l.note, ''));
    v_value := v_value + round(l.qty_change * l.unit_cost, 2);
  end loop;
  update public.stock_adjustments set status = 'posted' where id = p_id;
  perform app.post_journal(v.org_id, v.branch_id, current_date, 'stock_adjustment', p_id, 'Stock adjustment ' || v.adjustment_number,
    jsonb_build_array(
      jsonb_build_object('account_key', 'inventory', 'debit', v_value),
      jsonb_build_object('account_key', 'inventory_adjustments', 'credit', v_value)));
end $$;

create or replace function public.request_stock_adjustment(p_branch uuid, p_notes text, p_lines jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_org uuid := app.branch_org(p_branch);
  v_id uuid;
  l jsonb;
  v_dir text;
  v_b public.batches%rowtype;
begin
  perform app.require_permission(v_org, 'inventory.adjust', p_branch);
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then raise exception 'lines_required' using errcode = '22023'; end if;
  insert into public.stock_adjustments (org_id, branch_id, adjustment_number, notes, requested_by)
  values (v_org, p_branch, app.next_document_number(v_org, app.branch_code(p_branch), 'adjustment', 'ADJ-' || app.branch_code(p_branch)), p_notes, auth.uid())
  returning id into v_id;
  for l in select * from jsonb_array_elements(p_lines) loop
    select * into v_b from public.batches where id = (l ->> 'batch_id')::uuid;
    if not found or v_b.branch_id <> p_branch then raise exception 'invalid_batch' using errcode = '22023'; end if;
    select direction into v_dir from public.adjustment_reasons where code = l ->> 'reason_code';
    if v_dir is null then raise exception 'invalid_reason' using errcode = '22023'; end if;
    if (v_dir = 'in' and (l ->> 'qty_change')::int < 0) or (v_dir = 'out' and (l ->> 'qty_change')::int > 0) then
      raise exception 'reason_direction_mismatch' using errcode = '22023';
    end if;
    insert into public.stock_adjustment_lines (adjustment_id, batch_id, qty_change, reason_code, note)
    values (v_id, v_b.id, (l ->> 'qty_change')::int, l ->> 'reason_code', l ->> 'note');
  end loop;
  perform app.audit(v_org, p_branch, 'adjustment.requested', 'stock_adjustments', v_id::text, p_notes);
  if not (app.settings(v_org)).require_adjustment_approval and app.has_permission(v_org, 'inventory.approve_adjustment', p_branch) then
    update public.stock_adjustments set status = 'approved', decided_by = auth.uid(), decided_at = now() where id = v_id;
    perform app.post_stock_adjustment(v_id);
  end if;
  return v_id;
end $$;

create or replace function public.decide_stock_adjustment(p_id uuid, p_approve boolean, p_notes text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.stock_adjustments%rowtype;
begin
  select * into v from public.stock_adjustments where id = p_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_permission(v.org_id, 'inventory.approve_adjustment', v.branch_id);
  if v.status <> 'pending_approval' then raise exception 'invalid_status_transition' using errcode = 'P0001'; end if;
  perform app.assert_can_approve(v.org_id, v.requested_by);
  update public.stock_adjustments
     set status = case when p_approve then 'approved'::public.approval_status else 'rejected'::public.approval_status end,
         decided_by = auth.uid(), decided_at = now(), decision_notes = p_notes
   where id = p_id;
  if p_approve then perform app.post_stock_adjustment(p_id); end if;
  perform app.audit(v.org_id, v.branch_id, case when p_approve then 'adjustment.approved' else 'adjustment.rejected' end,
                    'stock_adjustments', p_id::text, p_notes);
end $$;

-- ---------------------------------------------------------------------------
-- Batch status (quarantine / recall / damage / release)
-- ---------------------------------------------------------------------------
create or replace function public.set_batch_status(p_batch uuid, p_status public.batch_status, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.batches%rowtype;
begin
  select * into v from public.batches where id = p_batch for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_permission(v.org_id, 'inventory.manage_batches', v.branch_id);
  if p_status = 'disposed' then raise exception 'use_dispose_stock' using errcode = '22023'; end if;
  if v.status = 'disposed' then raise exception 'batch_disposed' using errcode = 'P0001'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'reason_required' using errcode = '22023'; end if;
  update public.batches set status = p_status, status_reason = p_reason where id = p_batch;
  perform app.audit(v.org_id, v.branch_id, 'batch.status_changed', 'batches', p_batch::text,
                    v.status || ' -> ' || p_status || ': ' || p_reason);
end $$;

-- Recall a batch number across every branch of the organisation.
create or replace function public.recall_batch_number(p_product uuid, p_batch_number text, p_reason text)
returns int language plpgsql security definer set search_path = '' as $$
declare v_org uuid; v_n int;
begin
  select org_id into v_org from public.products where id = p_product;
  perform app.require_permission(v_org, 'inventory.manage_batches');
  update public.batches set status = 'recalled', status_reason = p_reason
   where product_id = p_product and batch_number = p_batch_number and status not in ('disposed', 'recalled');
  get diagnostics v_n = row_count;
  perform app.audit(v_org, null, 'batch.recalled', 'products', p_product::text, p_batch_number || ': ' || p_reason);
  return v_n;
end $$;

create or replace function public.dispose_stock(
  p_batch uuid, p_qty int, p_reason text, p_method text, p_witness text default null, p_authority_reference text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v public.batches%rowtype;
  v_id uuid;
  v_value numeric(18,2);
begin
  select * into v from public.batches where id = p_batch for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_permission(v.org_id, 'inventory.dispose', v.branch_id);
  if p_qty <= 0 or p_qty > v.qty_on_hand then raise exception 'invalid_quantity' using errcode = '22023'; end if;
  if coalesce(trim(p_reason), '') = '' or coalesce(trim(p_method), '') = '' then raise exception 'reason_and_method_required' using errcode = '22023'; end if;
  insert into public.disposal_records (org_id, branch_id, disposal_number, batch_id, product_id, qty, unit_cost, reason, method,
                                       witness_name, authority_reference, created_by)
  values (v.org_id, v.branch_id, app.next_document_number(v.org_id, app.branch_code(v.branch_id), 'disposal', 'DSP-' || app.branch_code(v.branch_id)),
          v.id, v.product_id, p_qty, v.unit_cost, p_reason, p_method, p_witness, p_authority_reference, auth.uid())
  returning id into v_id;
  perform app.record_movement(v.id, 'disposal', -p_qty, 'disposal', v_id, p_reason);
  if p_qty = v.qty_on_hand then
    update public.batches set status = 'disposed', status_reason = p_reason where id = v.id;
  end if;
  v_value := round(p_qty * v.unit_cost, 2);
  perform app.post_journal(v.org_id, v.branch_id, current_date, 'disposal', v_id, 'Stock disposal',
    jsonb_build_array(
      jsonb_build_object('account_key', 'inventory_writeoffs', 'debit', v_value),
      jsonb_build_object('account_key', 'inventory', 'credit', v_value)));
  perform app.audit(v.org_id, v.branch_id, 'stock.disposed', 'disposal_records', v_id::text, p_reason);
  return v_id;
end $$;

-- ---------------------------------------------------------------------------
-- Transfers
-- ---------------------------------------------------------------------------
-- p_lines: [{"product_id", "qty"}]
create or replace function public.create_stock_transfer(p_from uuid, p_to uuid, p_notes text, p_lines jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_org uuid := app.branch_org(p_from);
  v_id uuid;
  l jsonb;
begin
  perform app.require_permission(v_org, 'inventory.transfer', p_from);
  perform app.assert_branch_in_org(p_to, v_org);
  if p_from = p_to then raise exception 'same_branch' using errcode = '22023'; end if;
  insert into public.stock_transfers (org_id, transfer_number, from_branch_id, to_branch_id, notes, created_by)
  values (v_org, app.next_document_number(v_org, 'org', 'transfer', 'TRF'), p_from, p_to, p_notes, auth.uid())
  returning id into v_id;
  for l in select * from jsonb_array_elements(p_lines) loop
    if not exists (select 1 from public.products where id = (l ->> 'product_id')::uuid and org_id = v_org) then
      raise exception 'invalid_product' using errcode = '22023';
    end if;
    insert into public.stock_transfer_lines (transfer_id, product_id, qty_requested) values (v_id, (l ->> 'product_id')::uuid, (l ->> 'qty')::int);
  end loop;
  perform app.audit(v_org, p_from, 'transfer.created', 'stock_transfers', v_id::text);
  return v_id;
end $$;

create or replace function public.dispatch_stock_transfer(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v public.stock_transfers%rowtype;
  l record;
  a record;
  v_value numeric(18,2) := 0;
begin
  select * into v from public.stock_transfers where id = p_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_permission(v.org_id, 'inventory.transfer', v.from_branch_id);
  if v.status <> 'draft' then raise exception 'invalid_status_transition' using errcode = 'P0001'; end if;
  for l in select * from public.stock_transfer_lines where transfer_id = p_id loop
    for a in select * from app.allocate_fefo(v.from_branch_id, l.product_id, l.qty_requested, current_date, 0) loop
      insert into public.stock_transfer_items (transfer_id, transfer_line_id, source_batch_id, qty_dispatched, unit_cost)
      values (p_id, l.id, a.batch_id, a.qty, a.unit_cost);
      perform app.record_movement(a.batch_id, 'transfer_out', -a.qty, 'stock_transfer', p_id, 'Transfer ' || v.transfer_number);
      v_value := v_value + round(a.qty * a.unit_cost, 2);
    end loop;
  end loop;
  update public.stock_transfers set status = 'in_transit', dispatched_by = auth.uid(), dispatched_at = now() where id = p_id;
  perform app.post_journal(v.org_id, v.from_branch_id, current_date, 'stock_transfer_dispatch', p_id, 'Transfer dispatched ' || v.transfer_number,
    jsonb_build_array(
      jsonb_build_object('account_key', 'inventory_in_transit', 'debit', v_value),
      jsonb_build_object('account_key', 'inventory', 'credit', v_value)));
  perform app.audit(v.org_id, v.from_branch_id, 'transfer.dispatched', 'stock_transfers', p_id::text);
end $$;

-- p_items: [{"item_id", "qty_received"}]; omitted items are treated as fully received.
create or replace function public.receive_stock_transfer(p_id uuid, p_items jsonb default '[]'::jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v public.stock_transfers%rowtype;
  i record;
  v_src public.batches%rowtype;
  v_qty int;
  v_new uuid;
  v_received_value numeric(18,2) := 0;
  v_short_value numeric(18,2) := 0;
begin
  select * into v from public.stock_transfers where id = p_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_permission(v.org_id, 'inventory.receive', v.to_branch_id);
  if v.status <> 'in_transit' then raise exception 'invalid_status_transition' using errcode = 'P0001'; end if;
  for i in select * from public.stock_transfer_items where transfer_id = p_id loop
    select (x ->> 'qty_received')::int into v_qty from jsonb_array_elements(p_items) x where (x ->> 'item_id')::uuid = i.id;
    v_qty := coalesce(v_qty, i.qty_dispatched);
    if v_qty < 0 or v_qty > i.qty_dispatched then raise exception 'invalid_received_quantity' using errcode = '22023'; end if;
    select * into v_src from public.batches where id = i.source_batch_id;
    if v_qty > 0 then
      insert into public.batches (org_id, branch_id, product_id, batch_number, expiry_date, manufacture_date, supplier_id,
                                  source_type, source_id, parent_batch_id, unit_cost, qty_received, status, created_by)
      values (v.org_id, v.to_branch_id, v_src.product_id, v_src.batch_number, v_src.expiry_date, v_src.manufacture_date,
              v_src.supplier_id, 'transfer', p_id, v_src.id, v_src.unit_cost, v_qty,
              case when v_src.status = 'recalled' then 'recalled'::public.batch_status else 'available'::public.batch_status end, auth.uid())
      returning id into v_new;
      perform app.record_movement(v_new, 'transfer_in', v_qty, 'stock_transfer', p_id, 'Transfer ' || v.transfer_number);
    end if;
    update public.stock_transfer_items set qty_received = v_qty, destination_batch_id = v_new where id = i.id;
    v_received_value := v_received_value + round(v_qty * i.unit_cost, 2);
    v_short_value := v_short_value + round((i.qty_dispatched - v_qty) * i.unit_cost, 2);
    v_new := null;
  end loop;
  update public.stock_transfers set status = 'received', received_by = auth.uid(), received_at = now() where id = p_id;
  perform app.post_journal(v.org_id, v.to_branch_id, current_date, 'stock_transfer_receipt', p_id, 'Transfer received ' || v.transfer_number,
    jsonb_build_array(
      jsonb_build_object('account_key', 'inventory', 'debit', v_received_value),
      jsonb_build_object('account_key', 'inventory_adjustments', 'debit', v_short_value, 'memo', 'Transfer shortfall'),
      jsonb_build_object('account_key', 'inventory_in_transit', 'credit', v_received_value + v_short_value)));
  perform app.audit(v.org_id, v.to_branch_id, 'transfer.received', 'stock_transfers', p_id::text);
end $$;

create or replace function public.cancel_stock_transfer(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.stock_transfers%rowtype;
begin
  select * into v from public.stock_transfers where id = p_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_permission(v.org_id, 'inventory.transfer', v.from_branch_id);
  if v.status <> 'draft' then raise exception 'only_draft_transfers_can_be_cancelled' using errcode = 'P0001'; end if;
  update public.stock_transfers set status = 'cancelled' where id = p_id;
end $$;

-- ---------------------------------------------------------------------------
-- Stocktakes
-- ---------------------------------------------------------------------------
create or replace function public.start_stocktake(p_branch uuid, p_title text, p_category uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_org uuid := app.branch_org(p_branch); v_id uuid;
begin
  perform app.require_permission(v_org, 'inventory.stocktake', p_branch);
  insert into public.stocktakes (org_id, branch_id, stocktake_number, title, category_id, started_by)
  values (v_org, p_branch, app.next_document_number(v_org, app.branch_code(p_branch), 'stocktake', 'STK-' || app.branch_code(p_branch)),
          coalesce(nullif(trim(p_title), ''), 'Stocktake'), p_category, auth.uid())
  returning id into v_id;
  insert into public.stocktake_lines (stocktake_id, batch_id, product_id, expected_qty)
  select v_id, b.id, b.product_id, b.qty_on_hand
  from public.batches b join public.products p on p.id = b.product_id
  where b.branch_id = p_branch and b.qty_on_hand > 0 and b.status <> 'disposed'
    and (p_category is null or p.category_id = p_category);
  perform app.audit(v_org, p_branch, 'stocktake.started', 'stocktakes', v_id::text, p_title);
  return v_id;
end $$;

-- p_counts: [{"line_id", "counted_qty", "note"}]
create or replace function public.record_stocktake_counts(p_id uuid, p_counts jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.stocktakes%rowtype; c jsonb;
begin
  select * into v from public.stocktakes where id = p_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_permission(v.org_id, 'inventory.stocktake', v.branch_id);
  if v.status <> 'counting' then raise exception 'stocktake_not_open' using errcode = 'P0001'; end if;
  for c in select * from jsonb_array_elements(p_counts) loop
    if (c ->> 'counted_qty')::int < 0 then raise exception 'invalid_quantity' using errcode = '22023'; end if;
    update public.stocktake_lines set counted_qty = (c ->> 'counted_qty')::int, note = c ->> 'note',
           counted_by = auth.uid(), counted_at = now()
     where id = (c ->> 'line_id')::uuid and stocktake_id = p_id;
  end loop;
end $$;

create or replace function public.submit_stocktake(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.stocktakes%rowtype;
begin
  select * into v from public.stocktakes where id = p_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_permission(v.org_id, 'inventory.stocktake', v.branch_id);
  if v.status <> 'counting' then raise exception 'invalid_status_transition' using errcode = 'P0001'; end if;
  if exists (select 1 from public.stocktake_lines where stocktake_id = p_id and counted_qty is null) then
    raise exception 'uncounted_lines_remain' using errcode = 'P0001';
  end if;
  update public.stocktakes set status = 'submitted', submitted_by = auth.uid(), submitted_at = now() where id = p_id;
  perform app.audit(v.org_id, v.branch_id, 'stocktake.submitted', 'stocktakes', p_id::text);
end $$;

-- Approval posts variances (counted - expected) as gain/loss movements.
create or replace function public.approve_stocktake(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v public.stocktakes%rowtype;
  l record;
  v_var int;
  v_value numeric(18,2) := 0;
begin
  select * into v from public.stocktakes where id = p_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_permission(v.org_id, 'inventory.approve_stocktake', v.branch_id);
  if v.status <> 'submitted' then raise exception 'invalid_status_transition' using errcode = 'P0001'; end if;
  perform app.assert_can_approve(v.org_id, v.submitted_by);
  for l in select sl.*, b.unit_cost from public.stocktake_lines sl join public.batches b on b.id = sl.batch_id where sl.stocktake_id = p_id loop
    v_var := l.counted_qty - l.expected_qty;
    if v_var <> 0 then
      perform app.record_movement(l.batch_id,
        case when v_var > 0 then 'stocktake_gain'::public.movement_type else 'stocktake_loss'::public.movement_type end,
        v_var, 'stocktake', p_id, 'Stocktake ' || v.stocktake_number);
      v_value := v_value + round(v_var * l.unit_cost, 2);
    end if;
  end loop;
  update public.stocktakes set status = 'posted', approved_by = auth.uid(), approved_at = now() where id = p_id;
  perform app.post_journal(v.org_id, v.branch_id, current_date, 'stocktake', p_id, 'Stocktake variance ' || v.stocktake_number,
    jsonb_build_array(
      jsonb_build_object('account_key', 'inventory', 'debit', v_value),
      jsonb_build_object('account_key', 'inventory_adjustments', 'credit', v_value)));
  perform app.audit(v.org_id, v.branch_id, 'stocktake.approved', 'stocktakes', p_id::text);
end $$;

create or replace function public.cancel_stocktake(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.stocktakes%rowtype;
begin
  select * into v from public.stocktakes where id = p_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_permission(v.org_id, 'inventory.stocktake', v.branch_id);
  if v.status not in ('counting', 'submitted') then raise exception 'invalid_status_transition' using errcode = 'P0001'; end if;
  update public.stocktakes set status = 'cancelled' where id = p_id;
end $$;
