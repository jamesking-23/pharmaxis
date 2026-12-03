-- Migration 0018: multi-tenant WhatsApp bot (one central Cloud API number for all pharmacies).
--
-- * organisation_whatsapp_numbers: numbers a pharmacy registered (with opt-in). A number may belong to
--   several pharmacies (an owner of two pharmacies); the bot then lets them switch.
-- * The webhook (apps/web /webhook) identifies the pharmacy from the sender's number only.
-- * The webhook does NOT use the service-role key. It calls the whatsapp_* functions below with a bot
--   token generated here and kept in Vault ("whatsapp_bot_token"); those functions return only the
--   report data for a number that is registered and opted in for that pharmacy.

create table public.organisation_whatsapp_numbers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  phone_e164 text not null check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  contact_name text,
  status text not null default 'active' check (status in ('active', 'inactive')),
  opted_in_at timestamptz not null default now(),
  opted_in_by uuid references auth.users (id) on delete set null,
  welcome_sent_at timestamptz,
  welcome_message_id text,
  last_message_at timestamptz,
  created_at timestamptz not null default now(),
  unique (org_id, phone_e164),
  constraint organisation_whatsapp_numbers_opted_in_by_profile_fk foreign key (opted_in_by) references public.profiles (id) on delete set null
);
create index organisation_whatsapp_numbers_phone_idx on public.organisation_whatsapp_numbers (phone_e164) where status = 'active';
alter table public.organisation_whatsapp_numbers enable row level security;
create policy organisation_whatsapp_numbers_select on public.organisation_whatsapp_numbers for select to authenticated
  using (app.has_permission_any_branch(org_id, 'settings.manage'));
revoke insert, update, delete on public.organisation_whatsapp_numbers from anon, authenticated;

-- Retried webhook deliveries are processed once.
create table public.whatsapp_processed_messages (
  message_id text primary key,
  phone_e164 text not null,
  received_at timestamptz not null default now()
);
alter table public.whatsapp_processed_messages enable row level security;
revoke all on public.whatsapp_processed_messages from anon, authenticated;

-- Which pharmacy a number is currently looking at (only matters for numbers registered to several).
create table public.whatsapp_sessions (
  phone_e164 text primary key,
  org_id uuid not null references public.organisations (id) on delete cascade,
  updated_at timestamptz not null default now()
);
alter table public.whatsapp_sessions enable row level security;
revoke all on public.whatsapp_sessions from anon, authenticated;

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'whatsapp_bot_token') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'whatsapp_bot_token', 'Token the WhatsApp webhook presents to the whatsapp_* database functions');
  end if;
end $$;

create or replace function app.whatsapp_assert_token(p_token text)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if p_token is null or length(p_token) < 32
     or p_token is distinct from (select decrypted_secret from vault.decrypted_secrets where name = 'whatsapp_bot_token') then
    raise exception 'permission_denied: invalid bot token' using errcode = '42501';
  end if;
end $$;

-- E.164 with a Uganda default: "0772 123456" → +256772123456, "256772123456" → +256772123456.
create or replace function app.normalise_phone_e164(p_phone text, p_default_cc text default '256')
returns text language plpgsql immutable set search_path = '' as $$
declare d text := regexp_replace(coalesce(p_phone, ''), '[^0-9+]', '', 'g');
begin
  if d like '+%' then d := '+' || regexp_replace(d, '[^0-9]', '', 'g');
  elsif d like '00%' then d := '+' || substr(d, 3);
  elsif d like '0%' then d := '+' || p_default_cc || substr(d, 2);
  elsif length(d) between 8 and 9 then d := '+' || p_default_cc || d;
  else d := '+' || d;
  end if;
  return case when d ~ '^\+[1-9][0-9]{7,14}$' then d end;
end $$;

-- ---------------------------------------------------------------------------------------------
-- Administrator functions (signed-in users with settings.manage)
-- ---------------------------------------------------------------------------------------------
create or replace function public.save_whatsapp_number(p_org uuid, p_phone text, p_contact_name text, p_opt_in boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_phone text := app.normalise_phone_e164(p_phone); v_id uuid;
begin
  perform app.require_permission(p_org, 'settings.manage');
  if v_phone is null then raise exception 'invalid_phone: enter a WhatsApp number such as 0772 123456' using errcode = '22023'; end if;
  if not coalesce(p_opt_in, false) then raise exception 'opt_in_required: the number''s owner must agree to receive WhatsApp messages' using errcode = '22023'; end if;
  insert into public.organisation_whatsapp_numbers (org_id, phone_e164, contact_name, status, opted_in_at, opted_in_by)
  values (p_org, v_phone, nullif(trim(coalesce(p_contact_name, '')), ''), 'active', now(), auth.uid())
  on conflict (org_id, phone_e164) do update set status = 'active', contact_name = excluded.contact_name, opted_in_at = now(), opted_in_by = auth.uid()
  returning id into v_id;
  perform app.audit(p_org, null, 'whatsapp.number_saved', 'organisation_whatsapp_numbers', v_id::text, v_phone);
  return v_id;
end $$;

create or replace function public.remove_whatsapp_number(p_org uuid, p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app.require_permission(p_org, 'settings.manage');
  update public.organisation_whatsapp_numbers set status = 'inactive' where id = p_id and org_id = p_org;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.audit(p_org, null, 'whatsapp.number_removed', 'organisation_whatsapp_numbers', p_id::text, null);
end $$;

-- Numbers to send the welcome template to (called by POST /api/whatsapp/send-welcome as the admin).
create or replace function public.whatsapp_welcome_targets(p_org uuid)
returns table (number_id uuid, phone_e164 text, contact_name text, org_name text, welcome_sent_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.require_permission(p_org, 'settings.manage');
  return query select n.id, n.phone_e164, n.contact_name, o.name, n.welcome_sent_at
    from public.organisation_whatsapp_numbers n join public.organisations o on o.id = n.org_id
    where n.org_id = p_org and n.status = 'active' and n.opted_in_at is not null;
end $$;

create or replace function public.mark_whatsapp_welcome(p_org uuid, p_number uuid, p_message_id text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app.require_permission(p_org, 'settings.manage');
  update public.organisation_whatsapp_numbers set welcome_sent_at = now(), welcome_message_id = left(p_message_id, 200)
   where id = p_number and org_id = p_org;
end $$;

-- ---------------------------------------------------------------------------------------------
-- Bot functions (webhook, with the bot token)
-- ---------------------------------------------------------------------------------------------
-- true the first time a message id is seen; false for retried deliveries.
create or replace function public.whatsapp_claim_message(p_token text, p_message_id text, p_phone text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform app.whatsapp_assert_token(p_token);
  insert into public.whatsapp_processed_messages (message_id, phone_e164) values (left(p_message_id, 200), coalesce(app.normalise_phone_e164(p_phone), p_phone))
  on conflict do nothing;
  if not found then return false; end if;
  delete from public.whatsapp_processed_messages where received_at < now() - interval '7 days';
  return true;
end $$;

-- Pharmacies this number may see, and the one it is looking at now.
create or replace function public.whatsapp_resolve(p_token text, p_phone text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_phone text := app.normalise_phone_e164(p_phone); v_orgs jsonb; v_current uuid;
begin
  perform app.whatsapp_assert_token(p_token);
  select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name, 'currency', o.currency_code) order by o.name), '[]'::jsonb)
    into v_orgs
    from public.organisation_whatsapp_numbers n join public.organisations o on o.id = n.org_id
   where n.phone_e164 = v_phone and n.status = 'active';
  select s.org_id into v_current from public.whatsapp_sessions s
   where s.phone_e164 = v_phone and exists (select 1 from jsonb_array_elements(v_orgs) x where (x ->> 'id')::uuid = s.org_id);
  if v_current is null and jsonb_array_length(v_orgs) = 1 then v_current := (v_orgs -> 0 ->> 'id')::uuid; end if;
  update public.organisation_whatsapp_numbers set last_message_at = now() where phone_e164 = v_phone and status = 'active';
  return jsonb_build_object('phone', v_phone, 'orgs', v_orgs, 'current', v_current);
end $$;

create or replace function public.whatsapp_select_org(p_token text, p_phone text, p_org uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_phone text := app.normalise_phone_e164(p_phone);
begin
  perform app.whatsapp_assert_token(p_token);
  if not exists (select 1 from public.organisation_whatsapp_numbers where phone_e164 = v_phone and org_id = p_org and status = 'active') then
    return false;
  end if;
  insert into public.whatsapp_sessions (phone_e164, org_id, updated_at) values (v_phone, p_org, now())
  on conflict (phone_e164) do update set org_id = excluded.org_id, updated_at = now();
  return true;
end $$;

-- Report data for one pharmacy (all branches). Formatting happens in packages/core/src/whatsapp.ts.
create or replace function public.whatsapp_report(p_token text, p_phone text, p_org uuid, p_kind text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_phone text := app.normalise_phone_e164(p_phone);
  v_tz text;
  v_today date;
  v_start timestamptz;
  v_res jsonb;
begin
  perform app.whatsapp_assert_token(p_token);
  if not exists (select 1 from public.organisation_whatsapp_numbers n join public.organisations o on o.id = n.org_id
                  where n.phone_e164 = v_phone and n.org_id = p_org and n.status = 'active') then
    raise exception 'permission_denied: number not registered for this pharmacy' using errcode = '42501';
  end if;
  select timezone into v_tz from public.organisations where id = p_org;
  v_today := (now() at time zone v_tz)::date;
  v_start := v_today::timestamp at time zone v_tz;

  if p_kind = 'LOW_STOCK' then
    with st as (
      select b.product_id, sum(b.qty_on_hand) as qty from public.batches b
      where b.org_id = p_org and b.status = 'available' and (b.expiry_date is null or b.expiry_date > v_today) group by 1)
    select jsonb_build_object('total', count(*), 'rows', coalesce(jsonb_agg(x order by x.short desc) filter (where x.rn <= 40), '[]'::jsonb)) into v_res from (
      select p.name, coalesce(st.qty, 0) as qty, p.reorder_level, p.base_unit as unit,
             p.reorder_level - coalesce(st.qty, 0) as short, row_number() over (order by p.reorder_level - coalesce(st.qty, 0) desc) as rn,
             (select coalesce(jsonb_agg(jsonb_build_object('name', u.name, 'factor', u.factor)), '[]'::jsonb) from public.product_units u where u.product_id = p.id and u.status = 'active') as packs
      from public.products p left join st on st.product_id = p.id
      where p.org_id = p_org and p.status = 'active' and p.reorder_level > 0 and coalesce(st.qty, 0) > 0 and coalesce(st.qty, 0) <= p.reorder_level) x;

  elsif p_kind = 'EXPIRING_SOON' then
    select jsonb_build_object('total', count(*), 'rows', coalesce(jsonb_agg(x order by x.expiry_date, x.name) filter (where x.rn <= 40), '[]'::jsonb)) into v_res from (
      select p.name, b.batch_number, b.qty_on_hand as qty, p.base_unit as unit, b.expiry_date, br.name as branch,
             b.expiry_date - v_today as days, row_number() over (order by b.expiry_date, p.name) as rn
      from public.batches b join public.products p on p.id = b.product_id join public.branches br on br.id = b.branch_id
      where b.org_id = p_org and b.qty_on_hand > 0 and b.status = 'available' and b.expiry_date > v_today and b.expiry_date <= v_today + 30) x;

  elsif p_kind = 'EXPIRED' then
    select jsonb_build_object('total', count(*), 'rows', coalesce(jsonb_agg(x order by x.expiry_date) filter (where x.rn <= 40), '[]'::jsonb)) into v_res from (
      select p.name, b.batch_number, b.qty_on_hand as qty, p.base_unit as unit, b.expiry_date, br.name as branch, row_number() over (order by b.expiry_date) as rn
      from public.batches b join public.products p on p.id = b.product_id join public.branches br on br.id = b.branch_id
      where b.org_id = p_org and b.qty_on_hand > 0 and b.status <> 'disposed' and b.expiry_date <= v_today) x;

  elsif p_kind = 'OUT_OF_STOCK' then
    with st as (
      select b.product_id, sum(b.qty_on_hand) as qty from public.batches b
      where b.org_id = p_org and b.status = 'available' and (b.expiry_date is null or b.expiry_date > v_today) group by 1),
    sold as (
      select si.product_id, sum(si.base_qty) as qty from public.sale_items si join public.sales s on s.id = si.sale_id
      where s.org_id = p_org and s.sold_at > now() - interval '30 days' group by 1)
    select jsonb_build_object('total', count(*), 'rows', coalesce(jsonb_agg(x order by x.sold_30 desc, x.name) filter (where x.rn <= 40), '[]'::jsonb)) into v_res from (
      select p.name, p.base_unit as unit, coalesce(sold.qty, 0) as sold_30, row_number() over (order by coalesce(sold.qty, 0) desc, p.name) as rn
      from public.products p left join st on st.product_id = p.id left join sold on sold.product_id = p.id
      where p.org_id = p_org and p.status = 'active' and coalesce(st.qty, 0) <= 0) x;

  elsif p_kind = 'DAILY_SUMMARY' then
    with s as (select * from public.sales where org_id = p_org and sold_at >= v_start),
         m as (select * from public.stock_movements where org_id = p_org and occurred_at >= v_start)
    select jsonb_build_object(
      'date', v_today,
      'sales_count', (select count(*) from s), 'sales_total', (select coalesce(sum(total), 0) from s),
      'average', (select coalesce(round(avg(total), 0), 0) from s),
      'refunds_count', (select count(*) from public.refunds where org_id = p_org and created_at >= v_start),
      'refunds_total', (select coalesce(sum(total), 0) from public.refunds where org_id = p_org and created_at >= v_start),
      'cost_of_sales', (select coalesce(sum(-qty_change * coalesce(unit_cost, 0)), 0) from m where movement_type = 'sale'),
      'sales_ex_tax', (select coalesce(sum(total - tax_total), 0) from s),
      'units_sold', (select coalesce(sum(-qty_change), 0) from m where movement_type = 'sale'),
      'sale_lines', (select count(*) from m where movement_type = 'sale'),
      'restocks', (select count(distinct reference_id) from m where movement_type in ('receipt', 'opening_balance')),
      'units_received', (select coalesce(sum(qty_change), 0) from m where movement_type in ('receipt', 'opening_balance')),
      'adjust_in', (select coalesce(sum(qty_change), 0) from m where movement_type in ('adjustment_in', 'stocktake_gain')),
      'adjust_out', (select coalesce(sum(-qty_change), 0) from m where movement_type in ('adjustment_out', 'stocktake_loss')),
      'disposed', (select coalesce(sum(-qty_change), 0) from m where movement_type = 'disposal'),
      'returns', (select coalesce(sum(qty_change), 0) from m where movement_type in ('customer_return', 'sale_reversal')),
      'transfers', (select count(distinct reference_id) from m where movement_type in ('transfer_in', 'transfer_out')),
      'payments', coalesce((select jsonb_agg(x order by x.amount desc) from (
          select pm.name, sum(p.amount) as amount from public.payments p join s on s.id = p.sale_id
          join public.payment_methods pm on pm.id = p.payment_method_id group by pm.name) x), '[]'::jsonb),
      'branches', coalesce((select jsonb_agg(x order by x.total desc) from (
          select b.name, count(s.id) as count, coalesce(sum(s.total), 0) as total from public.branches b left join s on s.branch_id = b.id
          where b.org_id = p_org and b.status = 'active' group by b.id having (select count(*) from public.branches where org_id = p_org and status = 'active') > 1) x), '[]'::jsonb)
    ) into v_res;

  elsif p_kind = 'TOP_SELLERS' then
    select jsonb_build_object('rows', coalesce(jsonb_agg(x order by x.revenue desc), '[]'::jsonb)) into v_res from (
      select max(si.product_name) as name, sum(si.base_qty) as qty, sum(si.line_total) as revenue, max(p.base_unit) as unit
      from public.sale_items si join public.sales s on s.id = si.sale_id join public.products p on p.id = si.product_id
      where s.org_id = p_org and s.sold_at >= v_start - interval '6 days' group by si.product_id order by sum(si.line_total) desc limit 10) x;

  elsif p_kind = 'WEEK_SALES' then
    select jsonb_build_object('rows', coalesce(jsonb_agg(x order by x.day), '[]'::jsonb)) into v_res from (
      select d::date as day, count(s.id) as count, coalesce(sum(s.total), 0) as total
      from generate_series(v_today - 6, v_today, interval '1 day') d
      left join public.sales s on s.org_id = p_org and (s.sold_at at time zone v_tz)::date = d::date group by d) x;

  elsif p_kind = 'RECENT_SALES' then
    select jsonb_build_object('total_today', (select count(*) from public.sales where org_id = p_org and sold_at >= v_start),
           'rows', coalesce(jsonb_agg(x order by x.sold_at desc), '[]'::jsonb)) into v_res from (
      select s.sale_number, s.sold_at at time zone v_tz as sold_at, s.total, pr.full_name as cashier, br.name as branch,
             (select string_agg(distinct pm.name, ' + ') from public.payments p join public.payment_methods pm on pm.id = p.payment_method_id where p.sale_id = s.id) as paid_by
      from public.sales s left join public.profiles pr on pr.id = s.cashier_id join public.branches br on br.id = s.branch_id
      where s.org_id = p_org order by s.sold_at desc limit 10) x;

  elsif p_kind = 'APPROVALS' then
    select jsonb_build_object(
      'purchase_orders', coalesce((select jsonb_agg(jsonb_build_object('number', po.po_number, 'supplier', sup.name)) from public.purchase_orders po join public.suppliers sup on sup.id = po.supplier_id where po.org_id = p_org and po.status = 'pending_approval'), '[]'::jsonb),
      'adjustments', coalesce((select jsonb_agg(jsonb_build_object('number', a.adjustment_number, 'notes', a.notes)) from public.stock_adjustments a where a.org_id = p_org and a.status = 'pending_approval'), '[]'::jsonb),
      'stocktakes', coalesce((select jsonb_agg(jsonb_build_object('number', t.stocktake_number, 'title', t.title)) from public.stocktakes t where t.org_id = p_org and t.status = 'submitted'), '[]'::jsonb)
    ) into v_res;

  elsif p_kind = 'CASH' then
    select jsonb_build_object(
      'open', coalesce((select jsonb_agg(jsonb_build_object('session', cs.session_number, 'cashier', pr.full_name, 'branch', br.name, 'opened_at', cs.opened_at at time zone v_tz, 'float', cs.opening_float))
                        from public.cash_sessions cs left join public.profiles pr on pr.id = cs.opened_by join public.branches br on br.id = cs.branch_id
                        where cs.org_id = p_org and cs.status = 'open'), '[]'::jsonb),
      'closed_today', coalesce((select jsonb_agg(jsonb_build_object('session', cs.session_number, 'cashier', pr.full_name, 'expected', cs.expected_cash, 'counted', cs.counted_cash, 'variance', cs.variance))
                        from public.cash_sessions cs left join public.profiles pr on pr.id = cs.opened_by
                        where cs.org_id = p_org and cs.closed_at >= v_start), '[]'::jsonb)
    ) into v_res;

  elsif p_kind = 'STOCK_VALUE' then
    select jsonb_build_object(
      'value', coalesce(round(sum(b.qty_on_hand * coalesce(b.unit_cost, 0)) filter (where b.status = 'available' and (b.expiry_date is null or b.expiry_date > v_today)), 0), 0),
      'retail_value', coalesce(round(sum(b.qty_on_hand * p.selling_price) filter (where b.status = 'available' and (b.expiry_date is null or b.expiry_date > v_today)), 0), 0),
      'products', count(distinct b.product_id) filter (where b.qty_on_hand > 0 and b.status = 'available'),
      'batches', count(*) filter (where b.qty_on_hand > 0),
      'expired_value', coalesce(round(sum(b.qty_on_hand * coalesce(b.unit_cost, 0)) filter (where b.expiry_date <= v_today and b.status <> 'disposed'), 0), 0))
    into v_res
    from public.batches b join public.products p on p.id = b.product_id where b.org_id = p_org and b.qty_on_hand > 0;

  else
    raise exception 'invalid_report' using errcode = '22023';
  end if;
  return v_res;
end $$;

revoke all on function app.whatsapp_assert_token(text) from public, anon, authenticated;
revoke all on function app.normalise_phone_e164(text, text) from public, anon, authenticated;
revoke all on function public.save_whatsapp_number(uuid, text, text, boolean) from public, anon;
revoke all on function public.remove_whatsapp_number(uuid, uuid) from public, anon;
revoke all on function public.whatsapp_welcome_targets(uuid) from public, anon;
revoke all on function public.mark_whatsapp_welcome(uuid, uuid, text) from public, anon;
grant execute on function public.save_whatsapp_number(uuid, text, text, boolean) to authenticated;
grant execute on function public.remove_whatsapp_number(uuid, uuid) to authenticated;
grant execute on function public.whatsapp_welcome_targets(uuid) to authenticated;
grant execute on function public.mark_whatsapp_welcome(uuid, uuid, text) to authenticated;
-- The webhook calls these with the publishable key; each one checks the bot token first.
revoke all on function public.whatsapp_claim_message(text, text, text) from public;
revoke all on function public.whatsapp_resolve(text, text) from public;
revoke all on function public.whatsapp_select_org(text, text, uuid) from public;
revoke all on function public.whatsapp_report(text, text, uuid, text) from public;
grant execute on function public.whatsapp_claim_message(text, text, text) to anon, service_role;
grant execute on function public.whatsapp_resolve(text, text) to anon, service_role;
grant execute on function public.whatsapp_select_org(text, text, uuid) to anon, service_role;
grant execute on function public.whatsapp_report(text, text, uuid, text) to anon, service_role;
