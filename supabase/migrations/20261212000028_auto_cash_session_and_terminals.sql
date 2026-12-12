-- Automatic cash sessions and automatic offline terminal registration.
--
-- 1. A cashier's cash session opens automatically when they open the POS online (no daily
--    "Open cash session" step). Sessions still stay open until someone closes them with a blind
--    count, so variances are still caught. Auto-opened sessions start with a 0 float, which the
--    cashier can correct while the session is open (audited).
-- 2. Every POS terminal registers itself for offline selling the first time someone allowed to
--    sell opens the POS on it (no manager step). Managers can still rename and revoke terminals;
--    a revoked terminal does not re-register itself.

alter table public.cash_sessions add column if not exists auto_opened boolean not null default false;

-- ---------------------------------------------------------------------------
-- Terminals
-- ---------------------------------------------------------------------------
create or replace function public.ensure_pos_device(
  p_branch uuid,
  p_platform public.device_platform,
  p_name text default null,
  p_user_agent text default null,
  p_device uuid default null
) returns public.devices language plpgsql security definer set search_path = '' as $$
declare
  v_org uuid := app.branch_org(p_branch);
  v public.devices%rowtype;
  v_n int;
begin
  if v_org is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_permission(v_org, 'sales.create', p_branch);

  -- Already registered here: keep it (and note that it is in use).
  if p_device is not null then
    select * into v from public.devices where id = p_device;
    if found and v.org_id = v_org and v.branch_id = p_branch then
      if v.status <> 'active' then raise exception 'device_revoked' using errcode = '42501'; end if;
      update public.devices set last_seen_at = now(), user_agent = coalesce(left(p_user_agent, 200), user_agent)
       where id = v.id returning * into v;
      return v;
    end if;
  end if;

  select count(*) + 1 into v_n from public.devices where org_id = v_org;
  loop
    begin
      insert into public.devices (org_id, branch_id, code, name, platform, registered_by, user_agent, last_seen_at)
      values (v_org, p_branch, 'D' || lpad(v_n::text, 2, '0'),
              coalesce(nullif(left(trim(coalesce(p_name, '')), 60), ''), 'Terminal ' || v_n),
              p_platform, auth.uid(), left(p_user_agent, 200), now())
      returning * into v;
      exit;
    exception when unique_violation then
      v_n := v_n + 1;
    end;
  end loop;
  perform app.audit(v_org, p_branch, 'device.auto_registered', 'devices', v.id::text, v.name);
  return v;
end $$;

-- ---------------------------------------------------------------------------
-- Cash sessions
-- ---------------------------------------------------------------------------
-- Returns the caller's open session at the branch, opening one (0 float) if there is none.
-- Returns null when the caller may not run a cash session (nothing to open).
create or replace function public.ensure_cash_session(p_branch uuid, p_device uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_org uuid := app.branch_org(p_branch);
  v public.cash_sessions%rowtype;
  v_new boolean := false;
begin
  if v_org is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not app.has_permission(v_org, 'cash.manage_session', p_branch) then return null; end if;

  select * into v from public.cash_sessions where branch_id = p_branch and opened_by = auth.uid() and status = 'open';
  if not found then
    begin
      insert into public.cash_sessions (org_id, branch_id, device_id, session_number, opened_by, opening_float, auto_opened)
      values (v_org, p_branch,
              (select d.id from public.devices d where d.id = p_device and d.branch_id = p_branch and d.status = 'active'),
              app.next_document_number(v_org, app.branch_code(p_branch), 'cash_session', 'CS-' || app.branch_code(p_branch)),
              auth.uid(), 0, true)
      returning * into v;
      v_new := true;
      perform app.audit(v_org, p_branch, 'cash_session.auto_opened', 'cash_sessions', v.id::text, v.session_number);
    exception when unique_violation then
      -- Opened at the same moment from another terminal: use that one.
      select * into v from public.cash_sessions where branch_id = p_branch and opened_by = auth.uid() and status = 'open';
    end;
  end if;
  return jsonb_build_object('id', v.id, 'session_number', v.session_number, 'opening_float', v.opening_float,
                            'auto_opened', v.auto_opened, 'opened_now', v_new, 'opened_at', v.opened_at);
end $$;

-- Correct the starting cash of one's own open session (e.g. an auto-opened session with a float).
create or replace function public.set_cash_session_float(p_session uuid, p_opening_float numeric)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.cash_sessions%rowtype; v_amt numeric(18,2) := round(coalesce(p_opening_float, -1), 2);
begin
  select * into v from public.cash_sessions where id = p_session for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_permission(v.org_id, 'cash.manage_session', v.branch_id);
  if v.opened_by <> auth.uid() then raise exception 'permission_denied: only the cashier who opened the session can change its float' using errcode = '42501'; end if;
  if v.status <> 'open' then raise exception 'cash_session_closed' using errcode = 'P0001'; end if;
  if v_amt < 0 then raise exception 'invalid_amount' using errcode = '22023'; end if;
  update public.cash_sessions set opening_float = v_amt where id = p_session;
  perform app.audit(v.org_id, v.branch_id, 'cash_session.float_changed', 'cash_sessions', p_session::text,
                    v.session_number || ': ' || v.opening_float || ' -> ' || v_amt);
end $$;

revoke all on function public.ensure_pos_device(uuid, public.device_platform, text, text, uuid) from public, anon;
revoke all on function public.ensure_cash_session(uuid, uuid) from public, anon;
revoke all on function public.set_cash_session_float(uuid, numeric) from public, anon;
grant execute on function public.ensure_pos_device(uuid, public.device_platform, text, text, uuid) to authenticated;
grant execute on function public.ensure_cash_session(uuid, uuid) to authenticated;
grant execute on function public.set_cash_session_float(uuid, numeric) to authenticated;
