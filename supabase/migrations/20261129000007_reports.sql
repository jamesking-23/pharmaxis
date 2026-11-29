-- =============================================================================
-- PharmAxis — Migration 0007: Dashboards and reports
-- All report functions check permissions explicitly and restrict results to
-- branches the caller can access. Business dates use the organisation timezone.
-- Financial totals (revenue, COGS, gross profit, P&L) are computed from the
-- journal so that reports reconcile with the ledger by construction.
-- =============================================================================

-- Branch scope: the requested branch (if accessible) or all accessible branches of the org.
create or replace function app.report_branches(p_org uuid, p_branch uuid)
returns uuid[] language plpgsql stable security definer set search_path = '' as $$
declare v uuid[];
begin
  if p_branch is not null then
    if not app.can_access_branch(p_branch) or app.branch_org(p_branch) <> p_org then
      raise exception 'permission_denied: branch not accessible' using errcode = '42501';
    end if;
    return array[p_branch];
  end if;
  select coalesce(array_agg(b), '{}') into v from app.accessible_branch_ids() b where app.branch_org(b) = p_org;
  return v;
end $$;

create or replace function app.org_tz(p_org uuid)
returns text language sql stable security definer set search_path = '' as $$
  select timezone from public.organisations where id = p_org;
$$;

create or replace function app.require_any(p_org uuid, p_branch uuid, p_perms text[])
returns void language plpgsql stable security definer set search_path = '' as $$
declare p text;
begin
  foreach p in array p_perms loop
    if (p_branch is null and app.has_permission_any_branch(p_org, p)) or (p_branch is not null and app.has_permission(p_org, p, p_branch)) then
      return;
    end if;
  end loop;
  raise exception 'permission_denied: one of % required', p_perms using errcode = '42501';
end $$;

-- ---------------------------------------------------------------------------
-- Owner / manager dashboard
-- ---------------------------------------------------------------------------
create or replace function public.dashboard_summary(p_org uuid, p_branch uuid, p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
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
        select b.id branch_id, b.name, b.code, coalesce(sum(s.total), 0) sales, count(s.id) transactions
        from public.branches b left join s on s.branch_id = b.id
        where b.id = any(v_br) group by b.id) x), '[]'::jsonb),
    'recent_sales', coalesce((select jsonb_agg(x) from (
        select s.id, s.sale_number, s.total, s.sold_at, s.status, s.origin, pr.full_name cashier
        from s left join public.profiles pr on pr.id = s.cashier_id order by s.sold_at desc limit 8) x), '[]'::jsonb),
    'can_view_costs', v_costs,
    'can_view_finance', v_fin
  ) into v;
  return v;
end $$;

-- ---------------------------------------------------------------------------
-- Sales report, grouped. p_group: day | month | cashier | product | category | branch | payment_method
-- ---------------------------------------------------------------------------
create or replace function public.report_sales(p_org uuid, p_branch uuid, p_from date, p_to date, p_group text)
returns table (group_key text, group_label text, transactions bigint, quantity bigint, gross_sales numeric,
               discounts numeric, tax numeric, net_sales numeric, refunds numeric, cost numeric, gross_profit numeric)
language plpgsql stable security definer set search_path = '' as $$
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
           null::numeric, null::numeric, null::numeric
    from public.payments p join public.sales s on s.id = p.sale_id join public.payment_methods pm on pm.id = p.payment_method_id
    where s.org_id = p_org and s.branch_id = any(v_br) and (s.sold_at at time zone v_tz)::date between p_from and p_to
    group by pm.id, pm.name order by sum(p.amount) desc;
    return;
  end if;

  return query
  with lines as (
    select s.id sale_id, s.branch_id, s.cashier_id, s.sold_at, si.id item_id, si.product_id, si.product_name,
           si.base_qty, si.unit_price * si.quantity gross, si.discount_amount, si.tax_amount, si.line_total,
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
         case when v_costs then sum(line_total - tax_amount - refunded_net) - sum(cost_sold - cost_returned) end
  from keyed group by k order by min(sold_at);
end $$;

-- ---------------------------------------------------------------------------
-- Inventory valuation (per product, per branch)
-- ---------------------------------------------------------------------------
create or replace function public.report_inventory_valuation(p_org uuid, p_branch uuid)
returns table (branch_id uuid, branch_name text, product_id uuid, sku text, product_name text, category text,
               qty_sellable bigint, qty_restricted bigint, qty_expired bigint, stock_value numeric, retail_value numeric)
language plpgsql stable security definer set search_path = '' as $$
declare v_br uuid[];
begin
  perform app.require_any(p_org, p_branch, array['inventory.view_costs']);
  v_br := app.report_branches(p_org, p_branch);
  return query
  select b.branch_id, br.name, p.id, p.sku, p.name, coalesce(c.name, 'Uncategorised'),
    coalesce(sum(b.qty_on_hand) filter (where b.status = 'available' and (b.expiry_date is null or b.expiry_date > current_date)), 0)::bigint,
    coalesce(sum(b.qty_on_hand) filter (where b.status <> 'available'), 0)::bigint,
    coalesce(sum(b.qty_on_hand) filter (where b.status = 'available' and b.expiry_date <= current_date), 0)::bigint,
    coalesce(sum(round(b.qty_on_hand * b.unit_cost, 2)), 0),
    coalesce(sum(b.qty_on_hand) filter (where b.status = 'available' and (b.expiry_date is null or b.expiry_date > current_date)), 0) * p.selling_price
  from public.batches b
  join public.products p on p.id = b.product_id
  join public.branches br on br.id = b.branch_id
  left join public.product_categories c on c.id = p.category_id
  where b.org_id = p_org and b.branch_id = any(v_br) and b.qty_on_hand > 0
  group by b.branch_id, br.name, p.id, c.name
  order by br.name, p.name;
end $$;

-- ---------------------------------------------------------------------------
-- Expiry report: batches with stock expiring within p_days (negative = already expired).
-- ---------------------------------------------------------------------------
create or replace function public.report_expiry(p_org uuid, p_branch uuid, p_days int)
returns table (batch_id uuid, branch_name text, product_id uuid, product_name text, batch_number text, expiry_date date,
               days_to_expiry int, qty_on_hand int, status public.batch_status, stock_value numeric)
language plpgsql stable security definer set search_path = '' as $$
declare v_br uuid[]; v_costs boolean;
begin
  perform app.require_any(p_org, p_branch, array['inventory.view']);
  v_br := app.report_branches(p_org, p_branch);
  v_costs := app.has_permission_any_branch(p_org, 'inventory.view_costs');
  return query
  select b.id, br.name, p.id, p.name, b.batch_number, b.expiry_date, (b.expiry_date - current_date)::int, b.qty_on_hand, b.status,
         case when v_costs then round(b.qty_on_hand * b.unit_cost, 2) end
  from public.batches b join public.products p on p.id = b.product_id join public.branches br on br.id = b.branch_id
  where b.org_id = p_org and b.branch_id = any(v_br) and b.qty_on_hand > 0 and b.status <> 'disposed'
    and b.expiry_date is not null and b.expiry_date <= current_date + p_days
  order by b.expiry_date, p.name;
end $$;

-- ---------------------------------------------------------------------------
-- Low stock / reorder suggestions
-- ---------------------------------------------------------------------------
create or replace function public.report_low_stock(p_org uuid, p_branch uuid)
returns table (branch_id uuid, branch_name text, product_id uuid, sku text, product_name text, qty_sellable bigint,
               reorder_level int, reorder_quantity int, avg_daily_sales numeric, days_of_cover numeric)
language plpgsql stable security definer set search_path = '' as $$
declare v_br uuid[];
begin
  perform app.require_any(p_org, p_branch, array['inventory.view']);
  v_br := app.report_branches(p_org, p_branch);
  return query
  with stock as (
    select br.id bid, br.name bname, p.id pid, p.sku psku, p.name pname, p.reorder_level rl, p.reorder_quantity rq,
      coalesce((select sum(b.qty_on_hand) from public.batches b where b.product_id = p.id and b.branch_id = br.id and b.status = 'available'
                and (b.expiry_date is null or b.expiry_date > current_date)), 0)::bigint qty,
      coalesce((select sum(si.base_qty - si.qty_refunded) from public.sale_items si join public.sales s on s.id = si.sale_id
                where si.product_id = p.id and s.branch_id = br.id and s.sold_at >= now() - interval '30 days'), 0) / 30.0 ads
    from public.products p cross join public.branches br
    where p.org_id = p_org and br.id = any(v_br) and p.status = 'active' and p.reorder_level > 0
  )
  select st.bid, st.bname, st.pid, st.psku, st.pname, st.qty, st.rl, st.rq, round(st.ads, 2),
         case when st.ads > 0 then round(st.qty / st.ads, 1) end
  from stock st where st.qty <= st.rl order by st.qty::numeric / greatest(st.rl, 1), st.pname;
end $$;

-- ---------------------------------------------------------------------------
-- Profit & loss (from the journal)
-- ---------------------------------------------------------------------------
create or replace function public.report_profit_and_loss(p_org uuid, p_branch uuid, p_from date, p_to date)
returns table (section text, account_code text, account_name text, amount numeric)
language plpgsql stable security definer set search_path = '' as $$
declare v_br uuid[];
begin
  perform app.require_any(p_org, p_branch, array['finance.view']);
  v_br := app.report_branches(p_org, p_branch);
  return query
  select case a.account_type when 'revenue' then '1_revenue'
              else case when a.system_key = 'cost_of_goods_sold' then '2_cost_of_sales' else '3_expenses' end end,
         a.code, a.name,
         case when a.account_type = 'revenue' then sum(l.credit - l.debit) else sum(l.debit - l.credit) end
  from public.journal_lines l
  join public.journal_entries e on e.id = l.entry_id
  join public.accounts a on a.id = l.account_id
  where e.org_id = p_org and (l.branch_id = any(v_br)) and e.entry_date between p_from and p_to
    and a.account_type in ('revenue', 'expense')
  group by a.id
  having sum(l.debit) <> 0 or sum(l.credit) <> 0
  order by 1, a.code;
end $$;

create or replace function public.report_trial_balance(p_org uuid, p_as_of date)
returns table (account_code text, account_name text, account_type public.account_type, debit numeric, credit numeric, balance numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.require_any(p_org, null, array['finance.view']);
  if not app.has_permission(p_org, 'finance.view') then
    raise exception 'permission_denied: organisation-wide finance.view required' using errcode = '42501';
  end if;
  return query
  select a.code, a.name, a.account_type, coalesce(sum(l.debit), 0), coalesce(sum(l.credit), 0),
         case when a.account_type in ('asset', 'expense') then coalesce(sum(l.debit - l.credit), 0) else coalesce(sum(l.credit - l.debit), 0) end
  from public.accounts a
  left join public.journal_lines l on l.account_id = a.id
    and exists (select 1 from public.journal_entries e where e.id = l.entry_id and e.entry_date <= p_as_of)
  where a.org_id = p_org
  group by a.id order by a.code;
end $$;

-- ---------------------------------------------------------------------------
-- Staff activity
-- ---------------------------------------------------------------------------
create or replace function public.report_staff_activity(p_org uuid, p_branch uuid, p_from date, p_to date)
returns table (user_id uuid, full_name text, sales_count bigint, sales_total numeric, refunds_count bigint, refunds_total numeric,
               adjustments_requested bigint, approvals bigint, cash_variance numeric)
language plpgsql stable security definer set search_path = '' as $$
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
       and (cs.closed_at at time zone v_tz)::date between p_from and p_to)
  from public.memberships m join public.profiles pr on pr.id = m.user_id
  where m.org_id = p_org order by 4 desc;
end $$;

-- ---------------------------------------------------------------------------
-- Global search (products, customers, sales) for the command bar.
-- ---------------------------------------------------------------------------
create or replace function public.global_search(p_org uuid, p_query text)
returns table (kind text, id uuid, title text, subtitle text)
language plpgsql stable security definer set search_path = '' as $$
declare q text := '%' || lower(trim(p_query)) || '%';
begin
  if not app.is_org_member(p_org) then raise exception 'permission_denied' using errcode = '42501'; end if;
  if length(trim(coalesce(p_query, ''))) < 2 then return; end if;
  return query
  (select 'product', p.id, p.name, concat_ws(' · ', p.sku, p.generic_name, p.strength) from public.products p
    where p.org_id = p_org and (lower(p.name) like q or lower(coalesce(p.generic_name, '')) like q or lower(p.sku) like q
      or exists (select 1 from public.product_barcodes b where b.product_id = p.id and b.barcode = trim(p_query)))
    order by p.name limit 6)
  union all
  (select 'customer', c.id, c.full_name, c.phone from public.customers c
    where c.org_id = p_org and app.has_permission_any_branch(p_org, 'customers.view')
      and (lower(c.full_name) like q or coalesce(c.phone, '') like q) order by c.full_name limit 5)
  union all
  (select 'sale', s.id, s.sale_number, to_char(s.sold_at, 'YYYY-MM-DD HH24:MI') || ' · ' || s.total::text from public.sales s
    where s.org_id = p_org and app.has_permission(p_org, 'sales.view', s.branch_id) and lower(s.sale_number) like q
    order by s.sold_at desc limit 5)
  union all
  (select 'supplier', su.id, su.name, su.phone from public.suppliers su
    where su.org_id = p_org and app.has_permission_any_branch(p_org, 'purchasing.view') and lower(su.name) like q order by su.name limit 4);
end $$;

-- Lock down every public function to authenticated callers only.
revoke execute on all functions in schema public from anon, public;
grant execute on all functions in schema public to authenticated, service_role;
revoke execute on all functions in schema app from anon, public;
grant execute on all functions in schema app to authenticated, service_role;
