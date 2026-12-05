-- Migration 0021: batch number and expiry date recorded when a product is added.
-- Stock itself still only enters through goods receipts, opening stock and adjustments (the ledger).
-- These two values describe the batch the pharmacy expects to stock first; receiving and
-- opening-stock forms pre-fill them, and the product page shows them.

alter table public.products
  add column initial_batch_number text check (initial_batch_number is null or length(trim(initial_batch_number)) between 1 and 80),
  add column initial_expiry_date date;

-- products uses column-level select grants (cost columns hidden): expose the two new columns.
grant select (initial_batch_number, initial_expiry_date) on public.products to authenticated;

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
  if nullif(p_product ->> 'initial_expiry_date', '')::date < app.org_today(p_org) then
    raise exception 'expiry_in_past' using errcode = '22023';
  end if;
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
                               is_batch_tracked, category_id, brand_id, tax_rate_id, active_ingredients, notes, pack_size_description,
                               initial_batch_number, initial_expiry_date, created_by)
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
          nullif(trim(coalesce(p_product ->> 'initial_batch_number', '')), ''), nullif(p_product ->> 'initial_expiry_date', '')::date,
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
