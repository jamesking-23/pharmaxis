-- Migration 0020: "Price variations" — raise or lower the selling price of many products at once
-- by a percentage. Pack prices (strip, box …) move by the same percentage so they stay consistent.
-- Each adjustment is recorded once (client-generated request id), so a double-click or a retry
-- after a dropped connection can never apply the percentage twice.

create table public.price_adjustments (
  id uuid primary key,                       -- client-generated request id (idempotency key)
  org_id uuid not null references public.organisations (id) on delete cascade,
  pct numeric(7,2) not null check (pct <> 0 and pct > -100 and pct <= 1000),
  category_id uuid references public.product_categories (id) on delete set null,
  product_count int not null,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now()
);
-- Parallel FK to profiles (embeds such as creator:created_by(full_name); see migration 0009).
alter table public.price_adjustments
  add constraint price_adjustments_created_by_profile_fkey foreign key (created_by) references public.profiles (id);
create index price_adjustments_org on public.price_adjustments (org_id, created_at desc);

alter table public.price_adjustments enable row level security;
create policy price_adjustments_select on public.price_adjustments for select to authenticated using (app.is_org_member(org_id));
-- Append-only: rows are written only by bulk_adjust_prices.
revoke insert, update, delete on public.price_adjustments from authenticated, anon;

create or replace function public.bulk_adjust_prices(p_org uuid, p_request_id uuid, p_pct numeric, p_product_ids uuid[], p_category uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_factor numeric;
  v_digits int;
  v_count int;
  v_ids uuid[];
begin
  perform app.require_permission(p_org, 'products.manage');
  if p_request_id is null then raise exception 'request_id_required' using errcode = '22023'; end if;
  if p_pct is null or p_pct = 0 or p_pct <= -100 or p_pct > 1000 then
    raise exception 'invalid_percentage: enter a change between -99%% and +1000%%' using errcode = '22023';
  end if;
  -- Retry of an adjustment that already went through: report it, change nothing.
  if exists (select 1 from public.price_adjustments where id = p_request_id) then
    return jsonb_build_object('status', 'duplicate',
      'updated', (select product_count from public.price_adjustments where id = p_request_id and org_id = p_org));
  end if;
  -- Only this pharmacy's active products are ever touched, whatever ids are sent.
  select coalesce(array_agg(id), '{}') into v_ids
    from public.products
   where org_id = p_org and status = 'active' and id = any(coalesce(p_product_ids, '{}'));
  v_count := coalesce(array_length(v_ids, 1), 0);
  if v_count = 0 then raise exception 'no_products_selected' using errcode = '22023'; end if;

  v_factor := 1 + p_pct / 100;
  -- Currencies without minor units round to whole amounts (same list as currencyDecimals in @pharmaxis/core).
  select case when upper(currency_code) in ('UGX', 'RWF', 'BIF', 'KMF', 'DJF', 'GNF', 'JPY', 'KRW', 'XAF', 'XOF') then 0 else 2 end into v_digits
    from public.organisations where id = p_org;

  insert into public.price_adjustments (id, org_id, pct, category_id, product_count, created_by)
  values (p_request_id, p_org, p_pct, p_category, v_count, auth.uid());

  update public.products set selling_price = round(selling_price * v_factor, v_digits)
   where org_id = p_org and id = any(v_ids);
  update public.product_units set selling_price = round(selling_price * v_factor, v_digits)
   where org_id = p_org and status = 'active' and product_id = any(v_ids);

  perform app.audit(p_org, null, 'product.prices_adjusted', 'price_adjustments', p_request_id::text,
    format('%s%s%% on %s product(s)', case when p_pct > 0 then '+' else '' end, p_pct, v_count),
    null, jsonb_build_object('pct', p_pct, 'category_id', p_category, 'product_ids', to_jsonb(v_ids)));
  return jsonb_build_object('status', 'applied', 'updated', v_count);
end $$;

revoke all on function public.bulk_adjust_prices(uuid, uuid, numeric, uuid[], uuid) from public, anon;
grant execute on function public.bulk_adjust_prices(uuid, uuid, numeric, uuid[], uuid) to authenticated;
