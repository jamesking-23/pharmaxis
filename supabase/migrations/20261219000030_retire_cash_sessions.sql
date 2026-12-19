-- Cash sessions retired (owner request 2026-12-19): pharmacies sell without opening or closing a till session.
-- * complete_sale / refund_sale no longer require an open session for cash; sales are simply not linked to one.
-- * ensure_cash_session no longer opens sessions (older apps still call it; it now returns null).
-- * Sessions still open are closed automatically with counted = expected (no variance is posted).
-- Tables and history stay untouched.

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
  v_floor numeric(18,4);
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
    -- Charging more than the list price needs price-override permission. Charging an agreed
    -- lower price is a negotiated discount: discount or price-override permission.
    if (v_price > v_list and not app.has_permission(v_org, 'sales.override_price', v_branch))
       or (v_price < v_list and not app.has_permission(v_org, 'sales.override_price', v_branch)
           and not app.has_permission(v_org, 'sales.discount', v_branch)) then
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

    -- Lowest selling price: a price agreed below the list price (or a discount) may not take the
    -- line below the owner's minimum for the product, or, when none is set, below its purchase
    -- cost. Owners are exempt. Without either floor, an agreed price obeys the discount limit.
    if v_net < round(v_list * v_qty, 2) and not app.is_org_owner(v_org) then
      v_floor := coalesce(v_prod.min_selling_price, v_prod.default_purchase_price);
      if v_floor is not null and v_net < round(v_floor * v_factor * v_qty, 2) then
        v_conflicts := app.sale_violation(v_offline, v_conflicts, 'price_below_minimum', jsonb_build_object(
          'message', case when v_prod.min_selling_price is not null
                       then v_prod.name || ': the lowest price is ' || round(v_prod.min_selling_price * v_factor, 2) || ' per ' || v_unit_name
                       else v_prod.name || ': the price is below what the shop paid' end,
          'product_id', v_prod.id, 'charged_price', round(v_net / v_qty, 2),
          'min_price', case when v_prod.min_selling_price is not null then round(v_prod.min_selling_price * v_factor, 2) end));
      elsif v_floor is null and v_price < v_list and v_list > 0
            and ((v_list - v_price) / v_list) * 100 > v_settings.max_discount_pct then
        v_conflicts := app.sale_violation(v_offline, v_conflicts, 'discount_exceeds_limit',
          jsonb_build_object('message', v_prod.name, 'discount_pct', round(((v_list - v_price) / v_list) * 100, 2), 'limit_pct', v_settings.max_discount_pct));
      end if;
    end if;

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
    -- Cash sessions are retired: a sale from an older app that names a closed session is simply not linked.
    if v_sess.status <> 'open' then v_session := null; end if;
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
  -- Cash sessions are retired: link an open session only if an older app still names one.
  if v_session is not null and not exists (select 1 from public.cash_sessions where id = v_session and status = 'open' and branch_id = v_sale.branch_id) then
    v_session := null;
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

create or replace function public.ensure_cash_session(p_branch uuid, p_device uuid default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  return null;
end $$;

update public.cash_sessions cs
   set status = 'closed', closed_by = cs.opened_by, closed_at = now(),
       expected_cash = round(app.cash_session_expected(cs.id), 2),
       counted_cash = round(app.cash_session_expected(cs.id), 2),
       variance = 0,
       closing_notes = coalesce(cs.closing_notes || ' ', '') || 'Closed automatically: cash sessions were retired.'
 where cs.status = 'open';
