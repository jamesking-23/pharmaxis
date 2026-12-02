-- Migration 0015: one-step product creation with pack units, a full business report for any
-- period, reorder suggestions for purchase orders, and live sale notifications (Realtime).

-- ---------------------------------------------------------------------------
-- Product + pack units + barcodes in one transaction (web and Android "Add product").
-- p_product: {sku?, name, generic_name?, strength?, dosage_form?, kind?, base_unit, prescription_class?,
--             selling_price, default_purchase_price?, reorder_level?, reorder_quantity?,
--             requires_expiry?, category_id?, barcode?}
-- p_units:   [{name, factor (base units per pack), selling_price, barcode?}]  e.g. Strip=10, Box=100
-- ---------------------------------------------------------------------------
create or replace function public.create_product(p_org uuid, p_product jsonb, p_units jsonb default '[]'::jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_sku text := nullif(trim(coalesce(p_product ->> 'sku', '')), '');
  v_base text := lower(nullif(trim(coalesce(p_product ->> 'base_unit', '')), ''));
  v_barcode text := nullif(trim(coalesce(p_product ->> 'barcode', '')), '');
  u jsonb; v_unit uuid; v_ub text;
begin
  perform app.require_permission(p_org, 'products.manage');
  if length(trim(coalesce(p_product ->> 'name', ''))) < 2 then raise exception 'name_required' using errcode = '22023'; end if;
  if coalesce((p_product ->> 'selling_price')::numeric, -1) < 0 then raise exception 'price_required' using errcode = '22023'; end if;
  if v_sku is null then
    -- Short, readable, unique product code: PX-00001, PX-00002, ...
    select 'PX-' || lpad((count(*) + 1)::text, 5, '0') into v_sku from public.products where org_id = p_org;
    while exists (select 1 from public.products where org_id = p_org and sku = v_sku) loop
      v_sku := 'PX-' || lpad((floor(random() * 99999) + 1)::int::text, 5, '0');
    end loop;
  end if;
  if nullif(p_product ->> 'brand_id', '') is not null and not exists (select 1 from public.product_brands where id = (p_product ->> 'brand_id')::uuid and org_id = p_org) then
    raise exception 'not_found: brand' using errcode = 'P0002';
  end if;
  if nullif(p_product ->> 'tax_rate_id', '') is not null and not exists (select 1 from public.tax_rates where id = (p_product ->> 'tax_rate_id')::uuid and org_id = p_org) then
    raise exception 'not_found: tax rate' using errcode = 'P0002';
  end if;
  if nullif(p_product ->> 'category_id', '') is not null and not exists (select 1 from public.product_categories where id = (p_product ->> 'category_id')::uuid and org_id = p_org) then
    raise exception 'not_found: category' using errcode = 'P0002';
  end if;
  insert into public.products (org_id, sku, name, generic_name, strength, dosage_form, kind, base_unit, prescription_class,
                               selling_price, default_purchase_price, reorder_level, reorder_quantity, requires_expiry,
                               is_batch_tracked, category_id, brand_id, tax_rate_id, active_ingredients, notes, pack_size_description, created_by)
  values (p_org, v_sku, trim(p_product ->> 'name'), nullif(trim(coalesce(p_product ->> 'generic_name', '')), ''),
          nullif(trim(coalesce(p_product ->> 'strength', '')), ''), nullif(trim(coalesce(p_product ->> 'dosage_form', '')), ''),
          coalesce((p_product ->> 'kind')::public.product_kind, 'medicine'), coalesce(v_base, 'unit'),
          coalesce((p_product ->> 'prescription_class')::public.prescription_class, 'none'),
          (p_product ->> 'selling_price')::numeric, nullif(p_product ->> 'default_purchase_price', '')::numeric,
          coalesce((p_product ->> 'reorder_level')::int, 0), coalesce((p_product ->> 'reorder_quantity')::int, 0),
          coalesce((p_product ->> 'requires_expiry')::boolean, true), coalesce((p_product ->> 'is_batch_tracked')::boolean, true),
          nullif(p_product ->> 'category_id', '')::uuid, nullif(p_product ->> 'brand_id', '')::uuid, nullif(p_product ->> 'tax_rate_id', '')::uuid,
          nullif(trim(coalesce(p_product ->> 'active_ingredients', '')), ''), nullif(trim(coalesce(p_product ->> 'notes', '')), ''),
          coalesce(nullif(trim(coalesce(p_product ->> 'pack_size_description', '')), ''),
            (select string_agg(x ->> 'name' || ' = ' || (x ->> 'factor') || ' ' || coalesce(v_base, 'unit'), ', ' order by (x ->> 'factor')::int)
               from jsonb_array_elements(coalesce(p_units, '[]'::jsonb)) x)),
          auth.uid())
  returning id into v_id;
  if v_barcode is not null then
    if exists (select 1 from public.product_barcodes where org_id = p_org and barcode = v_barcode) then
      raise exception 'barcode_in_use: %', v_barcode using errcode = '23505';
    end if;
    insert into public.product_barcodes (org_id, product_id, barcode) values (p_org, v_id, v_barcode);
  end if;
  for u in select * from jsonb_array_elements(coalesce(p_units, '[]'::jsonb)) loop
    if coalesce((u ->> 'factor')::int, 0) < 2 then raise exception 'invalid_pack: a pack holds at least 2 % s', coalesce(v_base, 'unit') using errcode = '22023'; end if;
    insert into public.product_units (org_id, product_id, name, factor, selling_price)
    values (p_org, v_id, trim(u ->> 'name'), (u ->> 'factor')::int, coalesce((u ->> 'selling_price')::numeric, (p_product ->> 'selling_price')::numeric * (u ->> 'factor')::int))
    returning id into v_unit;
    v_ub := nullif(trim(coalesce(u ->> 'barcode', '')), '');
    if v_ub is not null then
      if exists (select 1 from public.product_barcodes where org_id = p_org and barcode = v_ub) then
        raise exception 'barcode_in_use: %', v_ub using errcode = '23505';
      end if;
      insert into public.product_barcodes (org_id, product_id, unit_id, barcode) values (p_org, v_id, v_unit, v_ub);
    end if;
  end loop;
  perform app.audit(p_org, null, 'product.created', 'products', v_id::text, trim(p_product ->> 'name'));
  return v_id;
end $$;

-- ---------------------------------------------------------------------------
-- Business report for a period (owner's complete picture). Costs and profit only for users who
-- can see costs (inventory.view_costs or finance.view).
-- ---------------------------------------------------------------------------
create or replace function public.business_report(p_org uuid, p_branch uuid, p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz text := coalesce((select timezone from public.organisations where id = p_org), 'UTC');
  v_start timestamptz := p_from::timestamp at time zone v_tz;
  v_end timestamptz := (p_to + 1)::timestamp at time zone v_tz;
  v_today date := (now() at time zone v_tz)::date;
  v_costs boolean;
  v_days int := greatest(1, p_to - p_from + 1);
begin
  perform app.require_any(p_org, p_branch, array['reports.view', 'finance.view']);
  if p_to < p_from or p_to - p_from > 366 then raise exception 'invalid_period: choose up to one year' using errcode = '22023'; end if;
  if p_branch is not null then perform app.assert_branch_in_org(p_branch, p_org); end if;
  v_costs := app.has_permission(p_org, 'inventory.view_costs', p_branch) or app.has_permission(p_org, 'finance.view', p_branch);

  return (
  with s as (
    select * from public.sales where org_id = p_org and (p_branch is null or branch_id = p_branch) and sold_at >= v_start and sold_at < v_end
  ), r as (
    select * from public.refunds where org_id = p_org and (p_branch is null or branch_id = p_branch) and created_at >= v_start and created_at < v_end
  ), si as (
    select si.* from public.sale_items si join s on s.id = si.sale_id
  ), sale_cost as (
    select m.reference_id as sale_id, m.product_id, sum(-m.qty_change * coalesce(m.unit_cost, 0)) as cost
    from public.stock_movements m join s on s.id = m.reference_id
    where m.movement_type = 'sale' and m.reference_type = 'sale' group by 1, 2
  ), stock as (
    select b.product_id, sum(b.qty_on_hand) filter (where b.status = 'available' and (b.expiry_date is null or b.expiry_date > v_today)) as sellable,
           sum(b.qty_on_hand * coalesce(b.unit_cost, 0)) filter (where b.status = 'available') as value
    from public.batches b where b.org_id = p_org and (p_branch is null or b.branch_id = p_branch) and b.qty_on_hand > 0 group by 1
  )
  select jsonb_build_object(
    'organisation', (select jsonb_build_object('name', o.name, 'currency', o.currency_code, 'timezone', o.timezone) from public.organisations o where o.id = p_org),
    'branch', (select jsonb_build_object('name', name, 'code', code) from public.branches where id = p_branch),
    'from', p_from, 'to', p_to, 'days', v_days, 'generated_at', now(), 'includes_costs', v_costs,
    'sales', (select jsonb_build_object(
        'count', count(*), 'gross', coalesce(sum(subtotal), 0), 'discounts', coalesce(sum(discount_total), 0), 'tax', coalesce(sum(tax_total), 0),
        'total', coalesce(sum(total), 0), 'average', coalesce(round(avg(total), 0), 0), 'offline', count(*) filter (where origin = 'offline'),
        'per_day', coalesce(round(sum(total) / v_days, 0), 0), 'customers_named', count(distinct customer_id)) from s),
    'refunds', (select jsonb_build_object('count', count(*), 'total', coalesce(sum(total), 0)) from r),
    'net_sales', (select coalesce(sum(total), 0) from s) - (select coalesce(sum(total), 0) from r),
    'profit', case when v_costs then (select jsonb_build_object(
        'revenue_ex_tax', rev, 'cost_of_sales', cogs, 'gross_profit', rev - cogs,
        'margin_pct', case when rev > 0 then round((rev - cogs) / rev * 100, 1) else 0 end)
      from (select (select coalesce(sum(total - tax_total), 0) from s) - (select coalesce(sum(total - tax_total), 0) from r) as rev,
                   (select coalesce(sum(cost), 0) from sale_cost)
                   - (select coalesce(sum(ri.cost_total), 0) from public.refund_items ri join r on r.id = ri.refund_id) as cogs) t) end,
    'daily', coalesce((select jsonb_agg(x order by x.day) from (
        select d::date as day, count(s.id) as count, coalesce(sum(s.total), 0) as total
        from generate_series(p_from, p_to, interval '1 day') d
        left join s on (s.sold_at at time zone v_tz)::date = d::date group by d) x), '[]'::jsonb),
    'hourly', coalesce((select jsonb_agg(x order by x.hour) from (
        select extract(hour from s.sold_at at time zone v_tz)::int as hour, count(*) as count, sum(total) as total from s group by 1) x), '[]'::jsonb),
    'payments', coalesce((select jsonb_agg(x order by x.amount desc) from (
        select pm.name, pm.kind, sum(p.amount) as amount, count(*) as count
        from public.payments p join s on s.id = p.sale_id join public.payment_methods pm on pm.id = p.payment_method_id group by pm.name, pm.kind) x), '[]'::jsonb),
    'top_products', coalesce((select jsonb_agg(x) from (
        select si.product_id, max(si.product_name) as name, sum(si.base_qty) as qty, sum(si.line_total) as revenue, count(distinct si.sale_id) as sales,
               case when v_costs then sum(si.line_total - si.tax_amount) - coalesce((select sum(c.cost) from sale_cost c where c.product_id = si.product_id), 0) end as profit,
               max(p.base_unit) as unit
        from si join public.products p on p.id = si.product_id group by si.product_id order by sum(si.line_total) desc limit 10) x), '[]'::jsonb),
    'slow_movers', coalesce((select jsonb_agg(x) from (
        select p.id as product_id, p.name, st.sellable as qty, p.base_unit as unit, case when v_costs then round(st.value, 0) end as value
        from stock st join public.products p on p.id = st.product_id
        where st.sellable > 0 and not exists (select 1 from si where si.product_id = p.id)
        order by st.value desc nulls last limit 10) x), '[]'::jsonb),
    'categories', coalesce((select jsonb_agg(x order by x.revenue desc) from (
        select coalesce(c.name, 'Uncategorised') as name, sum(si.line_total) as revenue, sum(si.base_qty) as qty
        from si join public.products p on p.id = si.product_id left join public.product_categories c on c.id = p.category_id group by 1) x), '[]'::jsonb),
    'staff', coalesce((select jsonb_agg(x order by x.total desc) from (
        select pr.full_name as name, count(s.id) as sales, coalesce(sum(s.total), 0) as total, coalesce(sum(s.discount_total), 0) as discounts,
               (select count(*) from si where si.sale_id in (select id from s s2 where s2.cashier_id = s.cashier_id) and si.price_overridden) as price_overrides,
               (select count(*) from r where r.created_by = s.cashier_id) as refunds,
               (select coalesce(sum(total), 0) from r where r.created_by = s.cashier_id) as refunds_total
        from s left join public.profiles pr on pr.id = s.cashier_id group by s.cashier_id, pr.full_name) x), '[]'::jsonb),
    'branches', case when p_branch is null then coalesce((select jsonb_agg(x order by x.total desc) from (
        select b.name, count(s.id) as count, coalesce(sum(s.total), 0) as total
        from public.branches b left join s on s.branch_id = b.id where b.org_id = p_org and b.status = 'active' group by b.id) x), '[]'::jsonb) end,
    'cash', jsonb_build_object(
        'sessions', coalesce((select jsonb_agg(x order by abs(coalesce(x.variance, 0)) desc) from (
            select cs.session_number, pr.full_name as cashier, cs.opened_at, cs.closed_at, cs.expected_cash, cs.counted_cash, cs.variance
            from public.cash_sessions cs left join public.profiles pr on pr.id = cs.opened_by
            where cs.org_id = p_org and (p_branch is null or cs.branch_id = p_branch) and cs.closed_at >= v_start and cs.closed_at < v_end) x), '[]'::jsonb),
        'total_variance', (select coalesce(sum(variance), 0) from public.cash_sessions where org_id = p_org and (p_branch is null or branch_id = p_branch) and closed_at >= v_start and closed_at < v_end),
        'open_now', (select count(*) from public.cash_sessions where org_id = p_org and (p_branch is null or branch_id = p_branch) and status = 'open')),
    'stock', jsonb_build_object(
        'value', case when v_costs then (select coalesce(round(sum(value), 0), 0) from stock) end,
        'products_in_stock', (select count(*) from stock where sellable > 0),
        'out_of_stock', (select count(*) from public.products p where p.org_id = p_org and p.status = 'active'
                           and coalesce((select sellable from stock where product_id = p.id), 0) <= 0),
        'low', coalesce((select jsonb_agg(x) from (
            select p.id as product_id, p.name, coalesce(st.sellable, 0) as qty, p.reorder_level, p.base_unit as unit
            from public.products p left join stock st on st.product_id = p.id
            where p.org_id = p_org and p.status = 'active' and p.reorder_level > 0 and coalesce(st.sellable, 0) <= p.reorder_level
            order by coalesce(st.sellable, 0) - p.reorder_level limit 20) x), '[]'::jsonb),
        'expiring', coalesce((select jsonb_agg(x order by x.expiry_date) from (
            select p.name, b.batch_number, b.expiry_date, b.qty_on_hand as qty, p.base_unit as unit
            from public.batches b join public.products p on p.id = b.product_id
            where b.org_id = p_org and (p_branch is null or b.branch_id = p_branch) and b.qty_on_hand > 0 and b.status = 'available'
              and b.expiry_date > v_today and b.expiry_date <= v_today + 60 order by b.expiry_date limit 20) x), '[]'::jsonb),
        'expired', coalesce((select jsonb_agg(x order by x.expiry_date) from (
            select p.name, b.batch_number, b.expiry_date, b.qty_on_hand as qty, p.base_unit as unit
            from public.batches b join public.products p on p.id = b.product_id
            where b.org_id = p_org and (p_branch is null or b.branch_id = p_branch) and b.qty_on_hand > 0 and b.status <> 'disposed'
              and b.expiry_date <= v_today order by b.expiry_date limit 20) x), '[]'::jsonb)),
    'shrinkage', (select jsonb_build_object(
        'adjustments_out', coalesce(sum(-qty_change) filter (where movement_type = 'adjustment_out'), 0),
        'disposals', coalesce(sum(-qty_change) filter (where movement_type = 'disposal'), 0),
        'stocktake_losses', coalesce(sum(-qty_change) filter (where movement_type = 'stocktake_loss'), 0),
        'value', case when v_costs then coalesce(round(sum(-qty_change * coalesce(unit_cost, 0)), 0), 0) end)
      from public.stock_movements where org_id = p_org and (p_branch is null or branch_id = p_branch)
        and occurred_at >= v_start and occurred_at < v_end and movement_type in ('adjustment_out', 'disposal', 'stocktake_loss')),
    'purchasing', jsonb_build_object(
        'receipts', (select count(*) from public.goods_receipts where org_id = p_org and (p_branch is null or branch_id = p_branch) and status = 'posted' and posted_at >= v_start and posted_at < v_end),
        'received_value', case when v_costs then (select coalesce(sum(total_cost), 0) from public.goods_receipts where org_id = p_org and (p_branch is null or branch_id = p_branch) and status = 'posted' and posted_at >= v_start and posted_at < v_end) end,
        'open_orders', (select count(*) from public.purchase_orders where org_id = p_org and (p_branch is null or branch_id = p_branch) and status in ('pending_approval', 'approved', 'partially_received')),
        'payables', case when v_costs then (select coalesce(sum(amount - amount_paid - amount_credited), 0) from public.supplier_invoices where org_id = p_org and (p_branch is null or branch_id = p_branch) and status <> 'paid') end,
        'payables_overdue', case when v_costs then (select coalesce(sum(amount - amount_paid - amount_credited), 0) from public.supplier_invoices where org_id = p_org and (p_branch is null or branch_id = p_branch) and status <> 'paid' and due_date < v_today) end),
    'expenses', case when v_costs then (select coalesce(sum(amount), 0) from public.expenses where org_id = p_org and (p_branch is null or branch_id = p_branch) and status = 'posted' and expense_date between p_from and p_to) end,
    'attention', jsonb_build_object(
        'pending_approvals', (select count(*) from public.stock_adjustments where org_id = p_org and status = 'pending_approval')
                           + (select count(*) from public.purchase_orders where org_id = p_org and status = 'pending_approval')
                           + (select count(*) from public.stocktakes where org_id = p_org and status = 'submitted'),
        'sync_conflicts', (select count(*) from public.sync_conflicts where org_id = p_org and status = 'open'),
        'discounted_sales', (select count(*) from s where discount_total > 0),
        'price_overrides', (select count(*) from si where price_overridden))
  ));
end $$;

-- ---------------------------------------------------------------------------
-- Reorder suggestions: products at or below their reorder level, with a suggested quantity
-- (reorder_quantity, or enough to reach twice the reorder level) and the last supplier used.
-- ---------------------------------------------------------------------------
create or replace function public.reorder_suggestions(p_org uuid, p_branch uuid)
returns table (product_id uuid, name text, sku text, base_unit text, on_hand numeric, reorder_level int, suggested_qty int,
               supplier_id uuid, supplier_name text, sold_30_days numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.require_any(p_org, p_branch, array['purchasing.create_po', 'purchasing.view', 'inventory.view']);
  if p_branch is not null then perform app.assert_branch_in_org(p_branch, p_org); end if;
  return query
  with st as (
    select b.product_id, sum(b.qty_on_hand) as qty from public.batches b
    where b.org_id = p_org and (p_branch is null or b.branch_id = p_branch) and b.status = 'available'
      and (b.expiry_date is null or b.expiry_date > current_date) group by 1
  ), sold as (
    select si.product_id, sum(si.base_qty) as qty from public.sale_items si join public.sales s on s.id = si.sale_id
    where s.org_id = p_org and (p_branch is null or s.branch_id = p_branch) and s.sold_at > now() - interval '30 days' group by 1
  ), last_sup as (
    select distinct on (b.product_id) b.product_id, b.supplier_id from public.batches b
    where b.org_id = p_org and b.supplier_id is not null order by b.product_id, b.received_at desc
  )
  select p.id, p.name, p.sku, p.base_unit, coalesce(st.qty, 0)::numeric, p.reorder_level,
         greatest(1, case when p.reorder_quantity > 0 then p.reorder_quantity else p.reorder_level * 2 - coalesce(st.qty, 0)::int end)::int,
         ls.supplier_id, sup.name, coalesce(sold.qty, 0)::numeric
  from public.products p
  left join st on st.product_id = p.id left join sold on sold.product_id = p.id
  left join last_sup ls on ls.product_id = p.id left join public.suppliers sup on sup.id = ls.supplier_id
  where p.org_id = p_org and p.status = 'active' and p.reorder_level > 0 and coalesce(st.qty, 0) <= p.reorder_level
  order by coalesce(st.qty, 0) - p.reorder_level, p.name;
end $$;

revoke all on function public.create_product(uuid, jsonb, jsonb) from public, anon;
revoke all on function public.business_report(uuid, uuid, date, date) from public, anon;
revoke all on function public.reorder_suggestions(uuid, uuid) from public, anon;
grant execute on function public.create_product(uuid, jsonb, jsonb) to authenticated;
grant execute on function public.business_report(uuid, uuid, date, date) to authenticated;
grant execute on function public.reorder_suggestions(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Live sale notifications: owners/managers subscribe to new sales through Realtime.
-- Realtime applies the sales table's RLS, so people only hear about sales they can see.
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'sales') then
    alter publication supabase_realtime add table public.sales;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Every active product at every branch, including products never stocked there and products
-- that have run out (they stay listed as "Out of stock"; nothing disappears).
-- security_invoker: the caller's RLS on products, branches and batches applies.
-- ---------------------------------------------------------------------------
create or replace view public.v_branch_stock with (security_invoker = true) as
select p.org_id, br.id as branch_id, p.id as product_id, p.sku, p.name, p.generic_name, p.strength, p.base_unit,
       p.reorder_level, p.category_id, p.prescription_class, p.selling_price,
       coalesce(sum(b.qty_on_hand) filter (where b.status = 'available' and (b.expiry_date is null or b.expiry_date > current_date)), 0)::int as qty_sellable,
       coalesce(sum(b.qty_on_hand) filter (where b.status = 'available' and b.expiry_date <= current_date), 0)::int as qty_expired,
       coalesce(sum(b.qty_on_hand) filter (where b.status <> 'available'), 0)::int as qty_restricted,
       min(b.expiry_date) filter (where b.qty_on_hand > 0 and b.status = 'available' and b.expiry_date > current_date) as next_expiry
from public.products p
join public.branches br on br.org_id = p.org_id and br.status = 'active'
left join public.batches b on b.product_id = p.id and b.branch_id = br.id
where p.status = 'active'
group by p.org_id, br.id, p.id;
grant select on public.v_branch_stock to authenticated;
