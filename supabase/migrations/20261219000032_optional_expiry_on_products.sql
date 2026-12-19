-- Migration 0032: the expiry date is optional when adding or editing a product.
--
-- Stock entered on the product's add/edit screens (opening stock, more stock, batch
-- corrections) no longer needs an expiry date, even when the product's batches normally
-- have one; a batch without one simply has no expiry. Goods received against purchases
-- still require it (save_goods_receipt is unchanged). Only the two expiry checks are
-- removed; everything else is as in migrations 0010 and 0023.

create or replace function public.post_opening_stock(p_branch uuid, p_lines jsonb)
returns int language plpgsql security definer set search_path = '' as $$
declare
  v_org uuid := app.branch_org(p_branch);
  l jsonb;
  v_batch uuid;
  v_prod public.products%rowtype;
  v_total numeric(18,2) := 0;
  v_n int := 0;
  v_ref uuid := gen_random_uuid();
begin
  perform app.require_permission(v_org, 'inventory.receive', p_branch);
  for l in select * from jsonb_array_elements(p_lines) loop
    select * into v_prod from public.products where id = (l ->> 'product_id')::uuid and org_id = v_org;
    if not found then raise exception 'invalid_product' using errcode = '22023'; end if;
    if (l ->> 'qty')::int <= 0 then raise exception 'invalid_quantity' using errcode = '22023'; end if;
    insert into public.batches (org_id, branch_id, product_id, batch_number, expiry_date, source_type, source_id, unit_cost, qty_received, created_by)
    values (v_org, p_branch, v_prod.id, coalesce(nullif(trim(l ->> 'batch_number'), ''), 'OPENING'),
            nullif(l ->> 'expiry_date', '')::date, 'opening_balance', v_ref, coalesce((l ->> 'unit_cost')::numeric, 0), (l ->> 'qty')::int, auth.uid())
    returning id into v_batch;
    perform app.record_movement(v_batch, 'opening_balance', (l ->> 'qty')::int, 'opening_balance', v_ref, 'Opening stock');
    v_total := v_total + round((l ->> 'qty')::int * coalesce((l ->> 'unit_cost')::numeric, 0), 2);
    v_n := v_n + 1;
  end loop;
  perform app.post_journal(v_org, p_branch, app.org_today(v_org), 'opening_balance', v_ref, 'Opening stock',
    jsonb_build_array(
      jsonb_build_object('account_key', 'inventory', 'debit', v_total),
      jsonb_build_object('account_key', 'opening_balance_equity', 'credit', v_total)));
  perform app.audit(v_org, p_branch, 'inventory.opening_stock', 'stock_movements', v_ref::text, v_n || ' batches');
  return v_n;
end $$;

create or replace function public.edit_product_stock(
  p_product uuid,
  p_batches jsonb default '[]'::jsonb,
  p_add jsonb default null,
  p_note text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_prod public.products%rowtype;
  v_org uuid;
  l jsonb;
  v_b public.batches%rowtype;
  v_num text;
  v_exp date;
  v_qty int;
  v_changes jsonb := '{}'::jsonb;
  v_key text;
  v_adj uuid;
  v_status text;
  v_posted int := 0;
  v_pending int := 0;
  v_details int := 0;
  v_added int := 0;
  v_note text := coalesce(nullif(trim(p_note), ''), 'Stock edited on the product page');
begin
  select * into v_prod from public.products where id = p_product;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  v_org := v_prod.org_id;
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if not app.has_permission_any_branch(v_org, 'products.manage') then
    raise exception 'permission_denied: products.manage required' using errcode = '42501';
  end if;
  if jsonb_typeof(coalesce(p_batches, '[]'::jsonb)) <> 'array' then raise exception 'invalid_lines' using errcode = '22023'; end if;

  for l in select * from jsonb_array_elements(coalesce(p_batches, '[]'::jsonb)) loop
    select * into v_b from public.batches where id = (l ->> 'batch_id')::uuid for update;
    if not found or v_b.product_id <> p_product then raise exception 'invalid_batch' using errcode = '22023'; end if;

    -- Batch number and expiry date corrections.
    v_num := coalesce(nullif(trim(l ->> 'batch_number'), ''), v_b.batch_number);
    v_exp := case when l ? 'expiry_date' then nullif(l ->> 'expiry_date', '')::date else v_b.expiry_date end;
    if v_num is distinct from v_b.batch_number or v_exp is distinct from v_b.expiry_date then
      perform app.require_permission(v_org, 'inventory.manage_batches', v_b.branch_id);
      update public.batches set batch_number = v_num, expiry_date = v_exp where id = v_b.id;
      perform app.audit(v_org, v_b.branch_id, 'batch.details_changed', 'batches', v_b.id::text,
        v_b.batch_number || ' / ' || coalesce(v_b.expiry_date::text, 'no expiry') || ' -> ' || v_num || ' / ' || coalesce(v_exp::text, 'no expiry'));
      v_details := v_details + 1;
    end if;

    -- Quantity: becomes an adjustment line for the difference.
    if nullif(l ->> 'qty', '') is not null then
      if (l ->> 'qty')::numeric <> trunc((l ->> 'qty')::numeric) or (l ->> 'qty')::numeric < 0 then
        raise exception 'invalid_quantity' using errcode = '22023';
      end if;
      -- The screen sends the quantity it showed; refuse if a sale or receipt changed it since.
      if nullif(l ->> 'was', '') is not null and (l ->> 'was')::int <> v_b.qty_on_hand then
        raise exception 'stock_changed_since_loaded' using errcode = '40001';
      end if;
      v_qty := (l ->> 'qty')::int;
      if v_qty <> v_b.qty_on_hand then
        perform app.require_permission(v_org, 'inventory.adjust', v_b.branch_id);
        v_changes := jsonb_set(v_changes, array[v_b.branch_id::text],
          coalesce(v_changes -> (v_b.branch_id::text), '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
            'batch_id', v_b.id, 'qty_change', v_qty - v_b.qty_on_hand, 'reason_code', 'count_correction', 'note', v_note)));
      end if;
    end if;
  end loop;

  for v_key in select jsonb_object_keys(v_changes) loop
    v_adj := public.request_stock_adjustment(v_key::uuid, v_note, v_changes -> v_key);
    select status::text into v_status from public.stock_adjustments where id = v_adj;
    if v_status = 'pending_approval'
       and app.has_permission(v_org, 'inventory.approve_adjustment', v_key::uuid)
       and (app.is_org_owner(v_org) or (app.settings(v_org)).allow_self_approval) then
      perform public.decide_stock_adjustment(v_adj, true, 'Approved while editing the product');
      v_status := 'posted';
    end if;
    if v_status = 'posted' then v_posted := v_posted + 1; else v_pending := v_pending + 1; end if;
  end loop;

  -- More stock: a new batch, posted like opening stock.
  if p_add is not null and nullif(p_add ->> 'qty', '') is not null then
    if (p_add ->> 'qty')::numeric <> trunc((p_add ->> 'qty')::numeric) or (p_add ->> 'qty')::numeric < 0 then
      raise exception 'invalid_quantity' using errcode = '22023';
    end if;
    v_added := (p_add ->> 'qty')::int;
    if v_added > 0 then
      if app.branch_org(nullif(p_add ->> 'branch_id', '')::uuid) is distinct from v_org then
        raise exception 'not_found: branch' using errcode = 'P0002';
      end if;
      perform public.post_opening_stock((p_add ->> 'branch_id')::uuid, jsonb_build_array(jsonb_build_object(
        'product_id', p_product,
        'batch_number', coalesce(nullif(trim(p_add ->> 'batch_number'), ''), v_prod.initial_batch_number, 'OPENING'),
        'expiry_date', coalesce(nullif(p_add ->> 'expiry_date', ''), v_prod.initial_expiry_date::text),
        'qty', v_added,
        'unit_cost', coalesce(v_prod.default_purchase_price, 0))));
    end if;
  end if;

  return jsonb_build_object('posted', v_posted, 'pending', v_pending, 'details_changed', v_details, 'added', v_added);
end $$;
