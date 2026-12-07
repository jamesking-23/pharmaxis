-- Migration 0024: branch-limited administrators can manage the catalogue; a lowest selling
-- price per product; sellers can charge an agreed (negotiated) price at the till.
--
-- 1. The product catalogue belongs to the whole organisation and the products table's own
--    policies already accept products.manage from a role at any branch. The product RPCs
--    checked it organisation-wide only, so an Administrator given "<branch> only" could not
--    save a product. require_permission now treats products.manage like the table policies.
-- 2. products.min_selling_price: the lowest price per base unit a seller may agree with a
--    customer (optional). complete_sale refuses a line charged below it (or below the
--    purchase cost when no minimum is set), owners excepted. The till snapshot carries it.
-- 3. An agreed price below the list price is a negotiated discount: it needs sales.discount
--    or sales.override_price. Charging above the list price still needs sales.override_price.

create or replace function app.require_permission(p_org uuid, p_permission text, p_branch uuid default null)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not app.has_permission(p_org, p_permission, p_branch)
     and not (p_branch is null and p_permission = 'products.manage' and app.has_permission_any_branch(p_org, p_permission)) then
    raise exception 'permission_denied: % required', p_permission using errcode = '42501';
  end if;
end $$;

alter table public.products add column if not exists min_selling_price numeric(18,2)
  check (min_selling_price is null or min_selling_price >= 0);
comment on column public.products.min_selling_price is 'Lowest price per base unit a seller may agree with a customer. Null: the purchase cost is the floor.';
grant select (min_selling_price) on public.products to authenticated;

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
        'dosage_form', p.dosage_form, 'base_unit', p.base_unit, 'selling_price', p.selling_price, 'min_price', p.min_selling_price,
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

-- create_product_with_stock also takes the lowest selling price.
create or replace function public.create_product_with_stock(p_org uuid, p_product jsonb, p_units jsonb default '[]'::jsonb, p_stock jsonb default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_branch uuid := nullif(p_stock ->> 'branch_id', '')::uuid;
  v_qty int := coalesce(nullif(p_stock ->> 'qty', '')::numeric, 0)::int;
  v_cost numeric;
  v_prod public.products%rowtype;
begin
  if p_stock is not null and nullif(p_stock ->> 'qty', '') is not null then
    if (p_stock ->> 'qty')::numeric <> trunc((p_stock ->> 'qty')::numeric) or (p_stock ->> 'qty')::numeric < 0 then
      raise exception 'invalid_quantity' using errcode = '22023';
    end if;
  end if;
  v_id := public.create_product(p_org, p_product, p_units);
  -- Lowest selling price (optional), per base unit.
  if nullif(p_product ->> 'min_selling_price', '') is not null then
    if (p_product ->> 'min_selling_price')::numeric < 0 then raise exception 'invalid_price' using errcode = '22023'; end if;
    update public.products set min_selling_price = (p_product ->> 'min_selling_price')::numeric where id = v_id;
  end if;
  if v_qty > 0 then
    if v_branch is null or app.branch_org(v_branch) is distinct from p_org then
      raise exception 'not_found: branch' using errcode = 'P0002';
    end if;
    select * into v_prod from public.products where id = v_id;
    -- Cost per smallest unit: the one given with the stock, else the product's purchase price.
    v_cost := coalesce(nullif(p_stock ->> 'unit_cost', '')::numeric, v_prod.default_purchase_price, 0);
    if v_cost < 0 then raise exception 'invalid_cost' using errcode = '22023'; end if;
    -- post_opening_stock checks inventory.receive for this branch and requires an expiry date
    -- when the product needs one.
    perform public.post_opening_stock(v_branch, jsonb_build_array(jsonb_build_object(
      'product_id', v_id,
      'batch_number', coalesce(v_prod.initial_batch_number, 'OPENING'),
      'expiry_date', v_prod.initial_expiry_date,
      'qty', v_qty,
      'unit_cost', v_cost)));
  end if;
  return v_id;
end $$;

revoke all on function public.create_product_with_stock(uuid, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.create_product_with_stock(uuid, jsonb, jsonb, jsonb) to authenticated;
