-- Migration 0037: dashboards and reports count products sold, not sales (follows 0036 for the daily report).
-- A sale of 10 products is 10 products sold: the sum of quantities in the unit sold.
-- Adds fields only; existing fields (sales_count, transactions, count, sales) stay so older Android builds keep working.
--   dashboard_summary: items_sold; daily[].items; branches[].items
--   business_report:   sales.items, sales.offline_items; daily/hourly/branches[].items; staff[].items
--   report_sales:      new last column items (return type changes, so drop and recreate)
--   report_staff_activity: new last column items_sold (drop and recreate)

CREATE OR REPLACE FUNCTION public.dashboard_summary(p_org uuid, p_branch uuid, p_from date, p_to date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_br uuid[];
  v_tz text := app.org_tz(p_org);
  v_costs boolean;
  v_fin boolean;
  v_set public.organisation_settings%rowtype;
  v jsonb;
begin
  perform app.require_any(p_org, p_branch, array['dashboard.view']);
  v_br := app.report_branches(p_org, p_branch);
  v_costs := case when p_branch is null then app.has_permission_any_branch(p_org, 'inventory.view_costs') else app.has_permission(p_org, 'inventory.view_costs', p_branch) end;
  v_fin := case when p_branch is null then app.has_permission_any_branch(p_org, 'finance.view') else app.has_permission(p_org, 'finance.view', p_branch) end;
  select * into v_set from public.organisation_settings where org_id = p_org;

  with s as (
    select * from public.sales
    where org_id = p_org and branch_id = any(v_br)
      and (sold_at at time zone v_tz)::date between p_from and p_to
  ),
  j as (
    select a.system_key, sum(l.debit) dr, sum(l.credit) cr
    from public.journal_lines l
    join public.journal_entries e on e.id = l.entry_id
    join public.accounts a on a.id = l.account_id
    where e.org_id = p_org and l.branch_id = any(v_br) and e.entry_date between p_from and p_to
      and a.system_key in ('sales_revenue', 'sales_returns', 'cost_of_goods_sold')
    group by a.system_key
  )
  select jsonb_build_object(
    'period', jsonb_build_object('from', p_from, 'to', p_to, 'timezone', v_tz),
    'sales_count', (select count(*) from s),
    'items_sold', (select coalesce(sum(q.quantity), 0) from public.sale_items q join s on s.id = q.sale_id),
    'gross_sales', (select coalesce(sum(total), 0) from s),
    'refunds', (select coalesce(sum(r.total), 0) from public.refunds r
                where r.org_id = p_org and r.branch_id = any(v_br) and (r.created_at at time zone v_tz)::date between p_from and p_to),
    'discounts', (select coalesce(sum(discount_total), 0) from s),
    'average_sale', (select coalesce(round(avg(total), 2), 0) from s),
    'net_revenue', case when v_fin or v_costs then
        (select coalesce(sum(cr - dr) filter (where system_key in ('sales_revenue', 'sales_returns')), 0) from j) end,
    'cogs', case when v_costs then (select coalesce(sum(dr - cr) filter (where system_key = 'cost_of_goods_sold'), 0) from j) end,
    'gross_profit', case when v_costs then
        (select coalesce(sum(cr - dr) filter (where system_key in ('sales_revenue', 'sales_returns')), 0)
              - coalesce(sum(dr - cr) filter (where system_key = 'cost_of_goods_sold'), 0) from j) end,
    'inventory_value', case when v_costs then
        (select coalesce(sum(round(b.qty_on_hand * b.unit_cost, 2)), 0) from public.batches b where b.org_id = p_org and b.branch_id = any(v_br)) end,
    'payables_due', case when v_fin or app.has_permission_any_branch(p_org, 'purchasing.view') then
        (select coalesce(sum(i.amount - i.amount_paid - i.amount_credited), 0) from public.supplier_invoices i
         where i.org_id = p_org and i.branch_id = any(v_br) and i.status <> 'paid') end,
    'payables_overdue', case when v_fin or app.has_permission_any_branch(p_org, 'purchasing.view') then
        (select coalesce(sum(i.amount - i.amount_paid - i.amount_credited), 0) from public.supplier_invoices i
         where i.org_id = p_org and i.branch_id = any(v_br) and i.status <> 'paid' and i.due_date < current_date) end,
    'receivables', case when v_fin or app.has_permission_any_branch(p_org, 'customers.view') then
        (select coalesce(sum(e.amount), 0) from public.customer_account_entries e where e.org_id = p_org and e.branch_id = any(v_br)) end,
    'expiring_batches', (select count(*) from public.batches b where b.org_id = p_org and b.branch_id = any(v_br) and b.qty_on_hand > 0
        and b.status = 'available' and b.expiry_date > current_date and b.expiry_date <= current_date + v_set.expiry_alert_days),
    'expiring_critical', (select count(*) from public.batches b where b.org_id = p_org and b.branch_id = any(v_br) and b.qty_on_hand > 0
        and b.status = 'available' and b.expiry_date > current_date and b.expiry_date <= current_date + v_set.expiry_critical_days),
    'expired_batches', (select count(*) from public.batches b where b.org_id = p_org and b.branch_id = any(v_br) and b.qty_on_hand > 0
        and b.status <> 'disposed' and b.expiry_date <= current_date),
    'quarantined_batches', (select count(*) from public.batches b where b.org_id = p_org and b.branch_id = any(v_br) and b.qty_on_hand > 0
        and b.status in ('quarantined', 'recalled', 'damaged')),
    'low_stock_products', (select count(*) from (
        select p.id from public.products p
        cross join unnest(v_br) br(id)
        where p.org_id = p_org and p.status = 'active' and p.reorder_level > 0
          and coalesce((select sum(b.qty_on_hand) from public.batches b where b.product_id = p.id and b.branch_id = br.id
                        and b.status = 'available' and (b.expiry_date is null or b.expiry_date > current_date)), 0) <= p.reorder_level) x),
    'open_sync_conflicts', (select count(*) from public.sync_conflicts c where c.org_id = p_org and c.branch_id = any(v_br) and c.status = 'open'),
    'pending_approvals', jsonb_build_object(
        'stock_adjustments', (select count(*) from public.stock_adjustments a where a.org_id = p_org and a.branch_id = any(v_br) and a.status = 'pending_approval'),
        'purchase_orders', (select count(*) from public.purchase_orders po where po.org_id = p_org and po.branch_id = any(v_br) and po.status = 'pending_approval'),
        'stocktakes', (select count(*) from public.stocktakes st where st.org_id = p_org and st.branch_id = any(v_br) and st.status = 'submitted'),
        'prescriptions', (select count(*) from public.prescriptions rx where rx.org_id = p_org and rx.branch_id = any(v_br) and rx.status = 'received')),
    'payment_mix', coalesce((select jsonb_agg(x order by x.amount desc) from (
        select pm.name, pm.kind, sum(p.amount) amount, count(*) count
        from public.payments p join s on s.id = p.sale_id join public.payment_methods pm on pm.id = p.payment_method_id
        group by pm.name, pm.kind) x), '[]'::jsonb),
    'daily', coalesce((select jsonb_agg(x order by x.day) from (
        select d::date as day,
          coalesce((select sum(total) from s where (s.sold_at at time zone v_tz)::date = d::date), 0) as sales,
          coalesce((select count(*) from s where (s.sold_at at time zone v_tz)::date = d::date), 0) as transactions,
          coalesce((select sum(q.quantity) from public.sale_items q join s on s.id = q.sale_id where (s.sold_at at time zone v_tz)::date = d::date), 0) as items,
          case when v_costs then (
            select coalesce(sum(l.credit - l.debit), 0)
            from public.journal_lines l join public.journal_entries e on e.id = l.entry_id join public.accounts a on a.id = l.account_id
            where e.org_id = p_org and l.branch_id = any(v_br) and e.entry_date = d::date
              and a.system_key in ('sales_revenue', 'sales_returns', 'cost_of_goods_sold')) end as gross_profit
        from generate_series(p_from, p_to, interval '1 day') d) x), '[]'::jsonb),
    'top_products', coalesce((select jsonb_agg(x order by x.revenue desc) from (
        select si.product_id, si.product_name, sum(si.base_qty - si.qty_refunded) qty, sum(si.line_total) revenue
        from public.sale_items si join s on s.id = si.sale_id
        group by si.product_id, si.product_name order by sum(si.line_total) desc limit 10) x), '[]'::jsonb),
    'categories', coalesce((select jsonb_agg(x order by x.revenue desc) from (
        select coalesce(c.name, 'Uncategorised') category, sum(si.line_total) revenue, sum(si.base_qty) qty
        from public.sale_items si join s on s.id = si.sale_id join public.products p on p.id = si.product_id
        left join public.product_categories c on c.id = p.category_id
        group by coalesce(c.name, 'Uncategorised')) x), '[]'::jsonb),
    'branches', coalesce((select jsonb_agg(x order by x.sales desc) from (
        select b.id branch_id, b.name, b.code, coalesce(sum(s.total), 0) sales, count(s.id) transactions, coalesce(sum((select sum(q.quantity) from public.sale_items q where q.sale_id = s.id)), 0) items
        from public.branches b left join s on s.branch_id = b.id
        where b.id = any(v_br) group by b.id) x), '[]'::jsonb),
    'recent_sales', coalesce((select jsonb_agg(x) from (
        select s.id, s.sale_number, s.total, s.sold_at, s.status, s.origin, pr.full_name cashier
        from s left join public.profiles pr on pr.id = s.cashier_id order by s.sold_at desc limit 8) x), '[]'::jsonb),
    'can_view_costs', v_costs,
    'can_view_finance', v_fin
  ) into v;
  return v;
end $function$;

CREATE OR REPLACE FUNCTION public.business_report(p_org uuid, p_branch uuid, p_from date, p_to date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
        'count', count(*), 'items', coalesce(sum((select sum(q.quantity) from public.sale_items q where q.sale_id = s.id)), 0), 'offline_items', coalesce(sum((select sum(q.quantity) from public.sale_items q where q.sale_id = s.id)) filter (where origin = 'offline'), 0), 'gross', coalesce(sum(subtotal), 0), 'discounts', coalesce(sum(discount_total), 0), 'tax', coalesce(sum(tax_total), 0),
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
        select d::date as day, count(s.id) as count, coalesce(sum((select sum(q.quantity) from public.sale_items q where q.sale_id = s.id)), 0) as items, coalesce(sum(s.total), 0) as total
        from generate_series(p_from, p_to, interval '1 day') d
        left join s on (s.sold_at at time zone v_tz)::date = d::date group by d) x), '[]'::jsonb),
    'hourly', coalesce((select jsonb_agg(x order by x.hour) from (
        select extract(hour from s.sold_at at time zone v_tz)::int as hour, count(*) as count, coalesce(sum((select sum(q.quantity) from public.sale_items q where q.sale_id = s.id)), 0) as items, sum(total) as total from s group by 1) x), '[]'::jsonb),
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
        select pr.full_name as name, count(s.id) as sales, coalesce(sum((select sum(q.quantity) from public.sale_items q where q.sale_id = s.id)), 0) as items, coalesce(sum(s.total), 0) as total, coalesce(sum(s.discount_total), 0) as discounts,
               (select count(*) from si where si.sale_id in (select id from s s2 where s2.cashier_id = s.cashier_id) and si.price_overridden) as price_overrides,
               (select count(*) from r where r.created_by = s.cashier_id) as refunds,
               (select coalesce(sum(total), 0) from r where r.created_by = s.cashier_id) as refunds_total
        from s left join public.profiles pr on pr.id = s.cashier_id group by s.cashier_id, pr.full_name) x), '[]'::jsonb),
    'branches', case when p_branch is null then coalesce((select jsonb_agg(x order by x.total desc) from (
        select b.name, count(s.id) as count, coalesce(sum((select sum(q.quantity) from public.sale_items q where q.sale_id = s.id)), 0) as items, coalesce(sum(s.total), 0) as total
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
end $function$;

drop function public.report_sales(uuid, uuid, date, date, text);
CREATE OR REPLACE FUNCTION public.report_sales(p_org uuid, p_branch uuid, p_from date, p_to date, p_group text)
 RETURNS TABLE(group_key text, group_label text, transactions bigint, quantity bigint, gross_sales numeric, discounts numeric, tax numeric, net_sales numeric, refunds numeric, cost numeric, gross_profit numeric, items bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_br uuid[];
  v_tz text := app.org_tz(p_org);
  v_costs boolean;
begin
  perform app.require_any(p_org, p_branch, array['reports.view', 'sales.view']);
  v_br := app.report_branches(p_org, p_branch);
  v_costs := case when p_branch is null then app.has_permission_any_branch(p_org, 'inventory.view_costs') else app.has_permission(p_org, 'inventory.view_costs', p_branch) end;
  if p_group not in ('day', 'month', 'cashier', 'product', 'category', 'branch', 'payment_method') then
    raise exception 'invalid_group' using errcode = '22023';
  end if;

  if p_group = 'payment_method' then
    return query
    select pm.id::text, pm.name, count(distinct s.id), null::bigint, sum(p.amount), null::numeric, null::numeric, sum(p.amount),
           null::numeric, null::numeric, null::numeric, null::bigint
    from public.payments p join public.sales s on s.id = p.sale_id join public.payment_methods pm on pm.id = p.payment_method_id
    where s.org_id = p_org and s.branch_id = any(v_br) and (s.sold_at at time zone v_tz)::date between p_from and p_to
    group by pm.id, pm.name order by sum(p.amount) desc;
    return;
  end if;

  return query
  with lines as (
    select s.id sale_id, s.branch_id, s.cashier_id, s.sold_at, si.id item_id, si.product_id, si.product_name,
           si.base_qty, si.quantity item_qty, si.unit_price * si.quantity gross, si.discount_amount, si.tax_amount, si.line_total,
           (select coalesce(sum(ri.amount), 0) from public.refund_items ri where ri.sale_item_id = si.id) refunded,
           (select coalesce(sum(ri.amount - ri.tax_amount), 0) from public.refund_items ri where ri.sale_item_id = si.id) refunded_net,
           (select coalesce(sum(al.cost_total), 0) from public.sale_item_allocations al where al.sale_item_id = si.id) cost_sold,
           (select coalesce(sum(ri.cost_total), 0) from public.refund_items ri where ri.sale_item_id = si.id) cost_returned
    from public.sales s join public.sale_items si on si.sale_id = s.id
    where s.org_id = p_org and s.branch_id = any(v_br) and (s.sold_at at time zone v_tz)::date between p_from and p_to
  ), keyed as (
    select l.*,
      case p_group
        when 'day' then to_char((l.sold_at at time zone v_tz)::date, 'YYYY-MM-DD')
        when 'month' then to_char((l.sold_at at time zone v_tz)::date, 'YYYY-MM')
        when 'cashier' then l.cashier_id::text
        when 'product' then l.product_id::text
        when 'category' then coalesce(p.category_id::text, 'none')
        when 'branch' then l.branch_id::text end as k,
      case p_group
        when 'day' then to_char((l.sold_at at time zone v_tz)::date, 'DD Mon YYYY')
        when 'month' then to_char((l.sold_at at time zone v_tz)::date, 'Mon YYYY')
        when 'cashier' then coalesce(nullif(pr.full_name, ''), pr.email)
        when 'product' then l.product_name
        when 'category' then coalesce(c.name, 'Uncategorised')
        when 'branch' then b.name end as lbl
    from lines l
    join public.products p on p.id = l.product_id
    left join public.product_categories c on c.id = p.category_id
    left join public.profiles pr on pr.id = l.cashier_id
    left join public.branches b on b.id = l.branch_id
  )
  select k, max(lbl), count(distinct sale_id), sum(base_qty)::bigint, sum(gross), sum(discount_amount), sum(tax_amount),
         sum(line_total), sum(refunded),
         case when v_costs then sum(cost_sold - cost_returned) end,
         case when v_costs then sum(line_total - tax_amount - refunded_net) - sum(cost_sold - cost_returned) end,
         sum(item_qty)::bigint
  from keyed group by k order by min(sold_at);
end $function$;
revoke execute on function public.report_sales(uuid, uuid, date, date, text) from public, anon;
grant execute on function public.report_sales(uuid, uuid, date, date, text) to authenticated, service_role;

drop function public.report_staff_activity(uuid, uuid, date, date);
CREATE OR REPLACE FUNCTION public.report_staff_activity(p_org uuid, p_branch uuid, p_from date, p_to date)
 RETURNS TABLE(user_id uuid, full_name text, sales_count bigint, sales_total numeric, refunds_count bigint, refunds_total numeric, adjustments_requested bigint, approvals bigint, cash_variance numeric, items_sold bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_br uuid[]; v_tz text := app.org_tz(p_org);
begin
  perform app.require_any(p_org, p_branch, array['reports.view']);
  if not app.has_permission_any_branch(p_org, 'staff.view') then
    raise exception 'permission_denied: staff.view required' using errcode = '42501';
  end if;
  v_br := app.report_branches(p_org, p_branch);
  return query
  select m.user_id, coalesce(nullif(pr.full_name, ''), pr.email),
    (select count(*) from public.sales s where s.cashier_id = m.user_id and s.branch_id = any(v_br) and (s.sold_at at time zone v_tz)::date between p_from and p_to),
    (select coalesce(sum(total), 0) from public.sales s where s.cashier_id = m.user_id and s.branch_id = any(v_br) and (s.sold_at at time zone v_tz)::date between p_from and p_to),
    (select count(*) from public.refunds r where r.created_by = m.user_id and r.branch_id = any(v_br) and (r.created_at at time zone v_tz)::date between p_from and p_to),
    (select coalesce(sum(total), 0) from public.refunds r where r.created_by = m.user_id and r.branch_id = any(v_br) and (r.created_at at time zone v_tz)::date between p_from and p_to),
    (select count(*) from public.stock_adjustments a where a.requested_by = m.user_id and a.branch_id = any(v_br) and (a.requested_at at time zone v_tz)::date between p_from and p_to),
    (select count(*) from public.audit_events ae where ae.actor_id = m.user_id and ae.org_id = p_org and ae.action like '%approved'
       and (ae.created_at at time zone v_tz)::date between p_from and p_to),
    (select coalesce(sum(variance), 0) from public.cash_sessions cs where cs.opened_by = m.user_id and cs.branch_id = any(v_br) and cs.status = 'closed'
       and (cs.closed_at at time zone v_tz)::date between p_from and p_to),
    (select coalesce(sum(si.quantity), 0)::bigint from public.sales s join public.sale_items si on si.sale_id = s.id where s.cashier_id = m.user_id and s.branch_id = any(v_br) and (s.sold_at at time zone v_tz)::date between p_from and p_to)
  from public.memberships m join public.profiles pr on pr.id = m.user_id
  where m.org_id = p_org order by 4 desc;
end $function$;
revoke execute on function public.report_staff_activity(uuid, uuid, date, date) from public, anon;
grant execute on function public.report_staff_activity(uuid, uuid, date, date) to authenticated, service_role;
