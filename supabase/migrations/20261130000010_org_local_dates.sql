-- Business dates follow the organisation's timezone, not the server's UTC date.
-- Before this, a pharmacy in Kampala (UTC+3) could not receive goods, record expenses,
-- supplier payments or prescriptions dated "today" between 00:00 and 03:00 local time,
-- and journal entries posted then were dated the previous day.

create or replace function app.org_today(p_org uuid)
returns date language sql stable security definer set search_path = '' as $$
  select (now() at time zone coalesce((select timezone from public.organisations where id = p_org), 'UTC'))::date;
$$;
revoke execute on function app.org_today(uuid) from anon, public;
grant execute on function app.org_today(uuid) to authenticated, service_role;

create or replace function app.reverse_journal_for_source(p_source_type text, p_source_id uuid, p_memo text)
returns void language plpgsql security definer set search_path = '' as $$
declare e record; v_lines jsonb;
begin
  for e in select * from public.journal_entries where source_type = p_source_type and source_id = p_source_id and reverses_entry_id is null loop
    select jsonb_agg(jsonb_build_object('account_id', l.account_id, 'debit', l.credit, 'credit', l.debit, 'branch_id', l.branch_id, 'memo', l.memo))
      into v_lines from public.journal_lines l where l.entry_id = e.id;
    perform app.post_journal(e.org_id, e.branch_id, app.org_today(e.org_id), p_source_type || '_void', p_source_id, p_memo, v_lines, e.id);
  end loop;
end $$;

create or replace function public.record_expense(
  p_branch uuid, p_expense_date date, p_account uuid, p_amount numeric, p_payment_method uuid,
  p_description text, p_payee text default null, p_reference text default null, p_attachment_path text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_org uuid := app.branch_org(p_branch);
  v_id uuid;
  v_pm public.payment_methods%rowtype;
  v_acc public.accounts%rowtype;
begin
  perform app.require_permission(v_org, 'finance.manage_expenses', p_branch);
  if p_amount is null or p_amount <= 0 then raise exception 'invalid_amount' using errcode = '22023'; end if;
  if p_expense_date > app.org_today(v_org) then raise exception 'expense_date_in_future' using errcode = '22023'; end if;
  select * into v_acc from public.accounts where id = p_account and org_id = v_org;
  if not found or v_acc.account_type <> 'expense' then raise exception 'invalid_expense_account' using errcode = '22023'; end if;
  select * into v_pm from public.payment_methods where id = p_payment_method and org_id = v_org and status = 'active';
  if not found or v_pm.kind = 'credit' then raise exception 'invalid_payment_method' using errcode = '22023'; end if;

  insert into public.expenses (org_id, branch_id, expense_number, expense_date, account_id, amount, payment_method_id,
                               payee, reference, description, attachment_path, created_by)
  values (v_org, p_branch, app.next_document_number(v_org, 'org', 'expense', 'EXP'), p_expense_date, p_account,
          round(p_amount, 2), p_payment_method, p_payee, p_reference, p_description, p_attachment_path, auth.uid())
  returning id into v_id;

  perform app.post_journal(v_org, p_branch, p_expense_date, 'expense', v_id, 'Expense: ' || p_description,
    jsonb_build_array(
      jsonb_build_object('account_id', p_account, 'debit', round(p_amount, 2)),
      jsonb_build_object('account_id', v_pm.account_id, 'credit', round(p_amount, 2))));
  perform app.audit(v_org, p_branch, 'expense.recorded', 'expenses', v_id::text, p_description);
  return v_id;
end $$;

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
  if p_received_date > app.org_today(v_org) then raise exception 'received_date_in_future' using errcode = '22023'; end if;

  if v_id is null then
    insert into public.goods_receipts (org_id, branch_id, supplier_id, po_id, grn_number, supplier_invoice_number,
                                       supplier_invoice_date, received_date, notes, created_by)
    values (v_org, p_branch, p_supplier, p_po,
            app.next_document_number(v_org, app.branch_code(p_branch), 'grn', 'GRN-' || app.branch_code(p_branch)),
            p_invoice_number, p_invoice_date, coalesce(p_received_date, app.org_today(v_org)), p_notes, auth.uid())
    returning id into v_id;
  else
    select * into v_g from public.goods_receipts where id = v_id for update;
    if not found or v_g.org_id <> v_org then raise exception 'not_found' using errcode = 'P0002'; end if;
    if v_g.status <> 'draft' then raise exception 'only_draft_receipts_can_be_edited' using errcode = 'P0001'; end if;
    update public.goods_receipts set supplier_id = p_supplier, po_id = p_po, supplier_invoice_number = p_invoice_number,
      supplier_invoice_date = p_invoice_date, received_date = coalesce(p_received_date, app.org_today(v_org)), notes = p_notes, branch_id = p_branch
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
  if p_payment_date > app.org_today(v_org) then raise exception 'payment_date_in_future' using errcode = '22023'; end if;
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
  perform app.post_journal(v_org, p_branch, app.org_today(v_org), 'purchase_return', v_id, 'Return to supplier',
    jsonb_build_array(
      jsonb_build_object('account_key', 'accounts_payable', 'debit', v_total),
      jsonb_build_object('account_key', 'inventory', 'credit', v_total)));
  perform app.audit(v_org, p_branch, 'purchase_return.posted', 'purchase_returns', v_id::text, p_reason);
  return v_id;
end $$;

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
  perform app.post_journal(v_org, p_branch, app.org_today(v_org), 'opening_balance', v_ref, 'Opening stock',
    jsonb_build_array(
      jsonb_build_object('account_key', 'inventory', 'debit', v_total),
      jsonb_build_object('account_key', 'opening_balance_equity', 'credit', v_total)));
  perform app.audit(v_org, p_branch, 'inventory.opening_stock', 'stock_movements', v_ref::text, v_n || ' batches');
  return v_n;
end $$;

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
  perform app.post_journal(v.org_id, v.branch_id, app.org_today(v.org_id), 'stock_adjustment', p_id, 'Stock adjustment ' || v.adjustment_number,
    jsonb_build_array(
      jsonb_build_object('account_key', 'inventory', 'debit', v_value),
      jsonb_build_object('account_key', 'inventory_adjustments', 'credit', v_value)));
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
  perform app.post_journal(v.org_id, v.branch_id, app.org_today(v.org_id), 'disposal', v_id, 'Stock disposal',
    jsonb_build_array(
      jsonb_build_object('account_key', 'inventory_writeoffs', 'debit', v_value),
      jsonb_build_object('account_key', 'inventory', 'credit', v_value)));
  perform app.audit(v.org_id, v.branch_id, 'stock.disposed', 'disposal_records', v_id::text, p_reason);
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
    for a in select * from app.allocate_fefo(v.from_branch_id, l.product_id, l.qty_requested, app.org_today(v.org_id), 0) loop
      insert into public.stock_transfer_items (transfer_id, transfer_line_id, source_batch_id, qty_dispatched, unit_cost)
      values (p_id, l.id, a.batch_id, a.qty, a.unit_cost);
      perform app.record_movement(a.batch_id, 'transfer_out', -a.qty, 'stock_transfer', p_id, 'Transfer ' || v.transfer_number);
      v_value := v_value + round(a.qty * a.unit_cost, 2);
    end loop;
  end loop;
  update public.stock_transfers set status = 'in_transit', dispatched_by = auth.uid(), dispatched_at = now() where id = p_id;
  perform app.post_journal(v.org_id, v.from_branch_id, app.org_today(v.org_id), 'stock_transfer_dispatch', p_id, 'Transfer dispatched ' || v.transfer_number,
    jsonb_build_array(
      jsonb_build_object('account_key', 'inventory_in_transit', 'debit', v_value),
      jsonb_build_object('account_key', 'inventory', 'credit', v_value)));
  perform app.audit(v.org_id, v.from_branch_id, 'transfer.dispatched', 'stock_transfers', p_id::text);
end $$;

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
  perform app.post_journal(v.org_id, v.to_branch_id, app.org_today(v.org_id), 'stock_transfer_receipt', p_id, 'Transfer received ' || v.transfer_number,
    jsonb_build_array(
      jsonb_build_object('account_key', 'inventory', 'debit', v_received_value),
      jsonb_build_object('account_key', 'inventory_adjustments', 'debit', v_short_value, 'memo', 'Transfer shortfall'),
      jsonb_build_object('account_key', 'inventory_in_transit', 'credit', v_received_value + v_short_value)));
  perform app.audit(v.org_id, v.to_branch_id, 'transfer.received', 'stock_transfers', p_id::text);
end $$;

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
  perform app.post_journal(v.org_id, v.branch_id, app.org_today(v.org_id), 'stocktake', p_id, 'Stocktake variance ' || v.stocktake_number,
    jsonb_build_array(
      jsonb_build_object('account_key', 'inventory', 'debit', v_value),
      jsonb_build_object('account_key', 'inventory_adjustments', 'credit', v_value)));
  perform app.audit(v.org_id, v.branch_id, 'stocktake.approved', 'stocktakes', p_id::text);
end $$;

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
  perform app.post_journal(v.org_id, v.branch_id, app.org_today(v.org_id), 'cash_movement', v_id, 'Cash ' || replace(p_kind, '_', ' ') || ': ' || p_reason,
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
    perform app.post_journal(v.org_id, v.branch_id, app.org_today(v.org_id), 'cash_session_variance', p_session, 'Cash over/short ' || v.session_number,
      jsonb_build_array(
        jsonb_build_object('account_key', 'cash', 'debit', v_var),
        jsonb_build_object('account_key', 'cash_over_short', 'credit', v_var)));
  end if;
  perform app.audit(v.org_id, v.branch_id, 'cash_session.closed', 'cash_sessions', p_session::text, 'Variance ' || v_var);
  return jsonb_build_object('expected_cash', v_expected, 'counted_cash', round(p_counted_cash, 2), 'variance', v_var);
end $$;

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

  perform app.post_journal(v_sale.org_id, v_sale.branch_id, app.org_today(v_sale.org_id), 'refund', v_refund,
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
  perform app.post_journal(v_org, p_branch, app.org_today(v_org), 'customer_payment', v_id, 'Customer account payment',
    jsonb_build_array(
      jsonb_build_object('account_id', v_pm.account_id, 'debit', v_amt),
      jsonb_build_object('account_key', 'accounts_receivable', 'credit', v_amt)));
  perform app.audit(v_org, p_branch, 'customer.payment_recorded', 'customer_account_entries', v_id::text);
  return v_id;
end $$;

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
  if (p ->> 'prescription_date')::date > app.org_today(v_org) then raise exception 'prescription_date_in_future' using errcode = '22023'; end if;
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
