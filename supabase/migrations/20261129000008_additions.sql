-- =============================================================================
-- PharmAxis — Migration 0008: additional workflow functions
-- =============================================================================

-- Link a free-text prescribed item to a catalogue product (before verification only).
create or replace function public.map_prescription_item(p_item uuid, p_product uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_rx public.prescriptions%rowtype;
begin
  select pr.* into v_rx from public.prescriptions pr join public.prescription_items pi on pi.prescription_id = pr.id where pi.id = p_item for update of pr;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_permission(v_rx.org_id, 'prescriptions.manage', v_rx.branch_id);
  if v_rx.status <> 'received' then raise exception 'invalid_status_transition' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.products where id = p_product and org_id = v_rx.org_id) then
    raise exception 'invalid_product' using errcode = '22023';
  end if;
  update public.prescription_items set product_id = p_product where id = p_item;
  perform app.audit(v_rx.org_id, v_rx.branch_id, 'prescription.item_mapped', 'prescription_items', p_item::text);
end $$;

-- Device offline allocation share (for branches that split offline stock between terminals).
create or replace function public.set_device_allocation(p_device uuid, p_pct numeric, p_name text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.devices%rowtype;
begin
  select * into v from public.devices where id = p_device for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_permission(v.org_id, 'devices.manage', v.branch_id);
  if p_pct < 0 or p_pct > 100 then raise exception 'invalid_percentage' using errcode = '22023'; end if;
  update public.devices set offline_allocation_pct = p_pct, name = coalesce(nullif(trim(p_name), ''), name) where id = p_device;
  perform app.audit(v.org_id, v.branch_id, 'device.updated', 'devices', p_device::text, 'allocation ' || p_pct || '%');
end $$;

revoke execute on function public.map_prescription_item(uuid, uuid), public.set_device_allocation(uuid, numeric, text) from anon, public;
grant execute on function public.map_prescription_item(uuid, uuid), public.set_device_allocation(uuid, numeric, text) to authenticated;
