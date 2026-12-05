-- Migration 0022: add a product and the stock already on the shelf in one step.
-- The stock is posted exactly like opening stock (a batch plus an opening-balance ledger
-- movement and journal entry), in the same transaction as the product: either both are
-- saved or neither is. Quantities arrive in the product's smallest unit (the apps convert
-- strips/boxes using the pack factors before calling).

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
