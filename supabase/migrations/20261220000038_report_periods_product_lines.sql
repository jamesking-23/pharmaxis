-- Migration 0038: the end-of-day report lists every product sold on its own line, drops sections the
-- owner does not need every day, and can be built for any period (day, week, month, year).
--   * app.build_report(org, from, to): one payload for a date range. 'sold_list' has one row per product
--     line (product, quantity, total, paid by) instead of one row per receipt. Product counts are no
--     longer shown, but 'sales.items' stays in the payload.
--   * Cash sessions are gone (retired in 0030).
--   * Low stock and "expiring within 30 days" are included only in a stock review: on the last open day
--     of the week (business hours; Sunday when no hours are set) and in any report longer than one day.
--   * Refund, expense and goods-received lists are sent as before; the renderer shows them only when not empty.
--   * app.build_daily_report(org, date) is now build_report(org, date, date), so the email, Send now and
--     stored runs keep working.
--   * public.period_report(org, from, to): download / preview for any range up to 366 days, same
--     permission as public.daily_report.

-- True when p_date is the last day of its week (Monday to Sunday) on which the pharmacy is open.
create or replace function app.is_report_week_end(p_org uuid, p_date date)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare v_sunday date := p_date + (7 - extract(isodow from p_date)::int);
begin
  if app.org_closing_at(p_org, p_date) is null then return false; end if;
  return not exists (select 1 from generate_series(p_date + 1, v_sunday, interval '1 day') d
                     where app.org_closing_at(p_org, d::date) is not null);
end $$;

create or replace function app.build_report(p_org uuid, p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz text := coalesce((select timezone from public.organisations where id = p_org), 'UTC');
  v_from timestamptz := p_from::timestamp at time zone v_tz;
  v_to timestamptz := (p_to + 1)::timestamp at time zone v_tz;
  v_review boolean := p_to > p_from or app.is_report_week_end(p_org, p_to);
  v_limit int := 5000;
  v_lines int;
begin
  select count(*) into v_lines from public.sales s join public.sale_items si on si.sale_id = s.id
  where s.org_id = p_org and s.sold_at >= v_from and s.sold_at < v_to;
  return jsonb_build_object(
    'organisation', (select jsonb_build_object('id', o.id, 'name', o.name, 'currency', o.currency_code, 'timezone', o.timezone) from public.organisations o where o.id = p_org),
    'date', p_from,
    'to', p_to,
    'generated_at', now(),
    'stock_review', v_review,
    'sales', (select jsonb_build_object('count', count(*), 'total', coalesce(sum(total), 0), 'discounts', coalesce(sum(discount_total), 0),
                                         'tax', coalesce(sum(tax_total), 0), 'offline', count(*) filter (where origin = 'offline'),
                                         'items', coalesce(sum(q.items), 0))
              from public.sales s
              left join lateral (select sum(si.quantity) as items from public.sale_items si where si.sale_id = s.id) q on true
              where s.org_id = p_org and s.sold_at >= v_from and s.sold_at < v_to),
    'refunds', (select jsonb_build_object('count', count(*), 'total', coalesce(sum(total), 0))
                from public.refunds where org_id = p_org and created_at >= v_from and created_at < v_to),
    'gross_profit', (select jsonb_build_object(
                        'revenue', coalesce(sum(l.credit - l.debit) filter (where a.system_key in ('sales_revenue', 'sales_returns')), 0),
                        'cogs', coalesce(sum(l.debit - l.credit) filter (where a.system_key = 'cost_of_goods_sold'), 0))
                     from public.journal_lines l join public.journal_entries e on e.id = l.entry_id join public.accounts a on a.id = l.account_id
                     where e.org_id = p_org and e.entry_date between p_from and p_to and a.system_key in ('sales_revenue', 'sales_returns', 'cost_of_goods_sold')),
    'payments', coalesce((select jsonb_agg(x order by x.amount desc) from (
                  select pm.name, sum(p.amount) as amount, count(*) as count
                  from public.payments p join public.sales s on s.id = p.sale_id join public.payment_methods pm on pm.id = p.payment_method_id
                  where s.org_id = p_org and s.sold_at >= v_from and s.sold_at < v_to group by pm.name) x), '[]'::jsonb),
    'branches', coalesce((select jsonb_agg(x order by x.total desc) from (
                  select b.name, b.code, count(s.id) as count, coalesce(sum(s.total), 0) as total
                  from public.branches b left join public.sales s on s.branch_id = b.id and s.sold_at >= v_from and s.sold_at < v_to
                  where b.org_id = p_org and b.status = 'active' group by b.id) x), '[]'::jsonb),
    'staff', coalesce((select jsonb_agg(x order by x.total desc) from (
                  select coalesce(pr.full_name, 'Unknown') as name, count(*) as count, sum(s.total) as total
                  from public.sales s left join public.profiles pr on pr.id = s.cashier_id
                  where s.org_id = p_org and s.sold_at >= v_from and s.sold_at < v_to group by pr.full_name) x), '[]'::jsonb),
    -- Takings per day, for reports longer than one day.
    'days', case when p_to > p_from then coalesce((select jsonb_agg(x order by x.day) from (
                  select d::date as day, coalesce(sum(s.total), 0) as total
                  from generate_series(p_from, p_to, interval '1 day') d
                  left join public.sales s on s.org_id = p_org and (s.sold_at at time zone v_tz)::date = d::date
                  group by d) x), '[]'::jsonb) end,
    -- One row per product line, in the order sold.
    'sold_list', coalesce((select jsonb_agg(x order by x.sold_at, x.line_no) from (
                  select s.sold_at, si.line_no, s.sale_number as number,
                         to_char(s.sold_at at time zone v_tz, 'YYYY-MM-DD') as day, to_char(s.sold_at at time zone v_tz, 'HH24:MI') as time,
                         si.product_name as product, si.quantity as qty, si.unit_name as unit, si.line_total as total,
                         (select coalesce(sum(ri.amount), 0) from public.refund_items ri where ri.sale_item_id = si.id) as refunded,
                         s.origin, b.name as branch, pr.full_name as cashier,
                         (select string_agg(pm.name, ', ' order by pm.name) from public.payments py
                            join public.payment_methods pm on pm.id = py.payment_method_id where py.sale_id = s.id) as paid_by
                  from public.sales s join public.sale_items si on si.sale_id = s.id join public.branches b on b.id = s.branch_id
                  left join public.profiles pr on pr.id = s.cashier_id
                  where s.org_id = p_org and s.sold_at >= v_from and s.sold_at < v_to
                  order by s.sold_at, si.line_no limit v_limit) x), '[]'::jsonb),
    'sold_list_truncated', v_lines > v_limit,
    'refunds_list', coalesce((select jsonb_agg(x order by x.created_at) from (
                  select r.refund_number as number, r.created_at, to_char(r.created_at at time zone v_tz, 'YYYY-MM-DD') as day,
                         to_char(r.created_at at time zone v_tz, 'HH24:MI') as time,
                         s.sale_number, r.reason, r.total, pr.full_name as by_name,
                         (select string_agg(si.product_name || ' × ' || ri.base_qty, ', ') from public.refund_items ri
                            join public.sale_items si on si.id = ri.sale_item_id where ri.refund_id = r.id) as items
                  from public.refunds r left join public.sales s on s.id = r.sale_id left join public.profiles pr on pr.id = r.created_by
                  where r.org_id = p_org and r.created_at >= v_from and r.created_at < v_to) x), '[]'::jsonb),
    'expenses', (select coalesce(sum(amount), 0) from public.expenses where org_id = p_org and expense_date between p_from and p_to and status = 'posted'),
    'expenses_list', coalesce((select jsonb_agg(x order by x.day, x.number) from (
                  select e.expense_number as number, e.expense_date as day, a.name as category, e.payee, e.description, e.amount
                  from public.expenses e left join public.accounts a on a.id = e.account_id
                  where e.org_id = p_org and e.expense_date between p_from and p_to and e.status = 'posted') x), '[]'::jsonb),
    'goods_received', coalesce((select jsonb_agg(x order by x.posted_at) from (
                  select g.grn_number as number, g.posted_at, to_char(g.posted_at at time zone v_tz, 'YYYY-MM-DD') as day,
                         sup.name as supplier, b.name as branch, g.supplier_invoice_number as invoice,
                         (select count(*) from public.batches bt where bt.source_type = 'goods_receipt' and bt.source_id = g.id) as lines
                  from public.goods_receipts g left join public.suppliers sup on sup.id = g.supplier_id join public.branches b on b.id = g.branch_id
                  where g.org_id = p_org and g.status = 'posted' and g.posted_at >= v_from and g.posted_at < v_to) x), '[]'::jsonb),
    'pending_approvals', (select count(*) from public.stock_adjustments where org_id = p_org and status = 'pending_approval')
                       + (select count(*) from public.purchase_orders where org_id = p_org and status = 'pending_approval')
                       + (select count(*) from public.stocktakes where org_id = p_org and status = 'submitted'),
    'open_sync_conflicts', (select count(*) from public.sync_conflicts where org_id = p_org and status = 'open'),
    'expired_in_stock', (select count(*) from public.batches b where b.org_id = p_org and b.qty_on_hand > 0 and b.status <> 'disposed' and b.expiry_date <= p_to),
    'expired_list', coalesce((select jsonb_agg(x order by x.expiry_date, x.name) from (
                  select p.name, b.batch_number, b.expiry_date, b.qty_on_hand as qty, br.name as branch
                  from public.batches b join public.products p on p.id = b.product_id join public.branches br on br.id = b.branch_id
                  where b.org_id = p_org and b.qty_on_hand > 0 and b.status <> 'disposed' and b.expiry_date <= p_to) x), '[]'::jsonb),
    -- Weekly stock review only.
    'low_stock', case when v_review then (select count(*) from public.products p
                  where p.org_id = p_org and p.status = 'active' and p.reorder_level > 0
                    and coalesce((select sum(b.qty_on_hand) from public.batches b where b.product_id = p.id and b.status = 'available'
                                  and (b.expiry_date is null or b.expiry_date > p_to)), 0) <= p.reorder_level) end,
    'expiring_30_days', case when v_review then (select count(*) from public.batches b where b.org_id = p_org and b.qty_on_hand > 0 and b.status = 'available'
                         and b.expiry_date > p_to and b.expiry_date <= p_to + 30) end,
    'low_stock_list', case when v_review then coalesce((select jsonb_agg(x order by x.name) from (
                  select p.name, p.base_unit as unit, p.reorder_level,
                         coalesce((select sum(b.qty_on_hand) from public.batches b where b.product_id = p.id and b.status = 'available'
                                   and (b.expiry_date is null or b.expiry_date > p_to)), 0) as on_hand
                  from public.products p
                  where p.org_id = p_org and p.status = 'active' and p.reorder_level > 0
                    and coalesce((select sum(b.qty_on_hand) from public.batches b where b.product_id = p.id and b.status = 'available'
                                  and (b.expiry_date is null or b.expiry_date > p_to)), 0) <= p.reorder_level) x), '[]'::jsonb) end,
    'expiring_list', case when v_review then coalesce((select jsonb_agg(x order by x.expiry_date, x.name) from (
                  select p.name, b.batch_number, b.expiry_date, b.qty_on_hand as qty, br.name as branch
                  from public.batches b join public.products p on p.id = b.product_id join public.branches br on br.id = b.branch_id
                  where b.org_id = p_org and b.qty_on_hand > 0 and b.status = 'available'
                    and b.expiry_date > p_to and b.expiry_date <= p_to + 30) x), '[]'::jsonb) end
  );
end $$;

create or replace function app.build_daily_report(p_org uuid, p_date date)
returns jsonb language sql stable security definer set search_path = '' as $$
  select app.build_report(p_org, p_date, p_date)
$$;

-- Preview / download for any period (a day, a week, a month, a year).
create or replace function public.period_report(p_org uuid, p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.require_any(p_org, null, array['reports.view', 'finance.view', 'settings.manage']);
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then
    raise exception 'invalid_period: choose up to one year' using errcode = '22023';
  end if;
  return app.build_report(p_org, p_from, p_to);
end $$;

revoke execute on function public.period_report(uuid, date, date) from public, anon;
grant execute on function public.period_report(uuid, date, date) to authenticated, service_role;
revoke execute on function app.build_report(uuid, date, date) from public, anon, authenticated;
revoke execute on function app.is_report_week_end(uuid, date) from public, anon, authenticated;
