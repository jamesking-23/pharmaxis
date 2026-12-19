-- Migration 0034: the end-of-day report shows everything, not only the top five products.
-- Adds to the report data: every product sold, every sale (time, cashier, customer, items, payment),
-- sales per staff member, each refund and expense, goods received, and the low-stock, expiring and
-- expired stock lists behind the "needs attention" counts. Existing keys are unchanged; no costs are
-- added (gross profit was already in the report).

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
    'expenses', (select coalesce(sum(amount), 0) from public.expenses where org_id = p_org and expense_date = p_date and status = 'posted'),
    -- Full detail (migration 0034): every product sold, every sale, refund and expense, staff totals,
    -- goods received and the stock lists behind the "needs attention" counts.
    'products_sold', coalesce((select jsonb_agg(x order by x.revenue desc, x.name) from (
                  select si.product_name as name, max(p.base_unit) as unit, sum(si.base_qty) as qty,
                         sum(si.base_qty - si.qty_refunded) as net_qty, sum(si.line_total) as revenue,
                         sum(si.discount_amount) as discount, count(distinct si.sale_id) as sales
                  from public.sale_items si join public.sales s on s.id = si.sale_id
                  left join public.products p on p.id = si.product_id
                  where s.org_id = p_org and s.sold_at >= v_from and s.sold_at < v_to
                  group by si.product_name) x), '[]'::jsonb),
    'sales_list', coalesce((select jsonb_agg(x order by x.sold_at) from (
                  select s.sale_number as number, s.sold_at, to_char(s.sold_at at time zone v_tz, 'HH24:MI') as time,
                         b.name as branch, pr.full_name as cashier, c.full_name as customer, s.status::text as status,
                         s.origin, s.total, s.discount_total as discount, s.refunded_total as refunded,
                         (select string_agg(si.product_name || ' × ' || si.quantity || coalesce(' ' || si.unit_name, ''), ', ' order by si.line_no)
                            from public.sale_items si where si.sale_id = s.id) as items,
                         (select string_agg(pm.name, ', ' order by pm.name) from public.payments py
                            join public.payment_methods pm on pm.id = py.payment_method_id where py.sale_id = s.id) as paid_by
                  from public.sales s join public.branches b on b.id = s.branch_id
                  left join public.profiles pr on pr.id = s.cashier_id left join public.customers c on c.id = s.customer_id
                  where s.org_id = p_org and s.sold_at >= v_from and s.sold_at < v_to) x), '[]'::jsonb),
    'staff', coalesce((select jsonb_agg(x order by x.total desc) from (
                  select coalesce(pr.full_name, 'Unknown') as name, count(*) as count, sum(s.total) as total
                  from public.sales s left join public.profiles pr on pr.id = s.cashier_id
                  where s.org_id = p_org and s.sold_at >= v_from and s.sold_at < v_to group by pr.full_name) x), '[]'::jsonb),
    'refunds_list', coalesce((select jsonb_agg(x order by x.created_at) from (
                  select r.refund_number as number, r.created_at, to_char(r.created_at at time zone v_tz, 'HH24:MI') as time,
                         s.sale_number, r.reason, r.total, pr.full_name as by_name,
                         (select string_agg(si.product_name || ' × ' || ri.base_qty, ', ') from public.refund_items ri
                            join public.sale_items si on si.id = ri.sale_item_id where ri.refund_id = r.id) as items
                  from public.refunds r left join public.sales s on s.id = r.sale_id left join public.profiles pr on pr.id = r.created_by
                  where r.org_id = p_org and r.created_at >= v_from and r.created_at < v_to) x), '[]'::jsonb),
    'expenses_list', coalesce((select jsonb_agg(x order by x.number) from (
                  select e.expense_number as number, a.name as category, e.payee, e.description, e.amount
                  from public.expenses e left join public.accounts a on a.id = e.account_id
                  where e.org_id = p_org and e.expense_date = p_date and e.status = 'posted') x), '[]'::jsonb),
    'goods_received', coalesce((select jsonb_agg(x order by x.number) from (
                  select g.grn_number as number, sup.name as supplier, b.name as branch, g.supplier_invoice_number as invoice,
                         (select count(*) from public.batches bt where bt.source_type = 'goods_receipt' and bt.source_id = g.id) as lines
                  from public.goods_receipts g left join public.suppliers sup on sup.id = g.supplier_id join public.branches b on b.id = g.branch_id
                  where g.org_id = p_org and g.status = 'posted' and g.posted_at >= v_from and g.posted_at < v_to) x), '[]'::jsonb),
    'low_stock_list', coalesce((select jsonb_agg(x order by x.name) from (
                  select p.name, p.base_unit as unit, p.reorder_level,
                         coalesce((select sum(b.qty_on_hand) from public.batches b where b.product_id = p.id and b.status = 'available'
                                   and (b.expiry_date is null or b.expiry_date > p_date)), 0) as on_hand
                  from public.products p
                  where p.org_id = p_org and p.status = 'active' and p.reorder_level > 0
                    and coalesce((select sum(b.qty_on_hand) from public.batches b where b.product_id = p.id and b.status = 'available'
                                  and (b.expiry_date is null or b.expiry_date > p_date)), 0) <= p.reorder_level) x), '[]'::jsonb),
    'expiring_list', coalesce((select jsonb_agg(x order by x.expiry_date, x.name) from (
                  select p.name, b.batch_number, b.expiry_date, b.qty_on_hand as qty, br.name as branch
                  from public.batches b join public.products p on p.id = b.product_id join public.branches br on br.id = b.branch_id
                  where b.org_id = p_org and b.qty_on_hand > 0 and b.status = 'available'
                    and b.expiry_date > p_date and b.expiry_date <= p_date + 30) x), '[]'::jsonb),
    'expired_list', coalesce((select jsonb_agg(x order by x.expiry_date, x.name) from (
                  select p.name, b.batch_number, b.expiry_date, b.qty_on_hand as qty, br.name as branch
                  from public.batches b join public.products p on p.id = b.product_id join public.branches br on br.id = b.branch_id
                  where b.org_id = p_org and b.qty_on_hand > 0 and b.status <> 'disposed' and b.expiry_date <= p_date) x), '[]'::jsonb)
  );
end $$;
