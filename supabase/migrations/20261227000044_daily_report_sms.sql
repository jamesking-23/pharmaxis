-- Daily report by SMS: a pharmacy lists up to 2 phone numbers that get a one-part summary when the
-- scheduled end-of-day report is prepared (the email report is unchanged). PharmAxis pays for these
-- messages for now (billed_to 'platform'); pharmacy SMS credit comes later.
--   PharmAxis <pharmacy> <d Mon>: Total Sales UGX. 900,000, Gross profit: UGX. 334,500. Low stock 4, expiring 2.
-- Low stock and expiring counts are computed every day for the SMS (the email lists them weekly).
-- Messages follow the SMS rules of app.queue_sms (quiet hours 21:00-07:00, daily cap, opt-outs, dedupe).

alter table public.organisation_settings
  add column if not exists daily_report_sms_phones text[] not null default '{}';
alter table public.organisation_settings drop constraint if exists organisation_settings_daily_report_sms_phones_max;
alter table public.organisation_settings add constraint organisation_settings_daily_report_sms_phones_max
  check (cardinality(daily_report_sms_phones) <= 2);

create or replace function public.set_daily_report_sms_phones(p_org uuid, p_phones text[])
returns text[] language plpgsql security definer set search_path = '' as $$
declare r text; v_phone text; v_clean text[] := '{}';
begin
  perform app.require_permission(p_org, 'settings.manage');
  foreach r in array coalesce(p_phones, '{}') loop
    continue when btrim(coalesce(r, '')) = '';
    v_phone := app.normalize_phone(r);
    if v_phone is null then raise exception 'invalid_phone: %', btrim(r) using errcode = '22023'; end if;
    if not v_phone = any(v_clean) then v_clean := v_clean || v_phone; end if;
  end loop;
  if cardinality(v_clean) > 2 then raise exception 'too_many_phones' using errcode = '22023'; end if;
  update public.organisation_settings set daily_report_sms_phones = v_clean where org_id = p_org;
  perform app.audit(p_org, null, 'settings.daily_report_sms_updated', 'organisation_settings', p_org::text,
                    case when cardinality(v_clean) = 0 then 'no SMS numbers' else array_to_string(v_clean, ', ') end);
  return v_clean;
end $$;
revoke all on function public.set_daily_report_sms_phones(uuid, text[]) from public, anon;
grant execute on function public.set_daily_report_sms_phones(uuid, text[]) to authenticated;

-- The SMS text for a day. Kept to one SMS part (160 characters): a long pharmacy name is shortened.
create or replace function app.daily_report_sms_text(p_org uuid, p_date date)
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz text; v_name text; v_cur text; v_from timestamptz; v_to timestamptz;
  v_sales numeric; v_profit numeric; v_low int; v_exp int; v_rest text; v_text text;
  fmt constant text := 'FM999,999,999,999,990';
begin
  select coalesce(o.timezone, 'UTC'), o.name, coalesce(o.currency_code, 'UGX') into v_tz, v_name, v_cur
    from public.organisations o where o.id = p_org;
  v_from := p_date::timestamp at time zone v_tz;
  v_to := (p_date + 1)::timestamp at time zone v_tz;
  select coalesce(sum(s.total), 0) into v_sales from public.sales s
   where s.org_id = p_org and s.sold_at >= v_from and s.sold_at < v_to;
  select coalesce(sum(l.credit - l.debit) filter (where a.system_key in ('sales_revenue', 'sales_returns')), 0)
       - coalesce(sum(l.debit - l.credit) filter (where a.system_key = 'cost_of_goods_sold'), 0)
    into v_profit
    from public.journal_lines l join public.journal_entries e on e.id = l.entry_id join public.accounts a on a.id = l.account_id
   where e.org_id = p_org and e.entry_date = p_date and a.system_key in ('sales_revenue', 'sales_returns', 'cost_of_goods_sold');
  select count(*) into v_low from public.products p
   where p.org_id = p_org and p.status = 'active' and p.reorder_level > 0
     and coalesce((select sum(b.qty_on_hand) from public.batches b where b.product_id = p.id and b.status = 'available'
                   and (b.expiry_date is null or b.expiry_date > p_date)), 0) <= p.reorder_level;
  select count(*) into v_exp from public.batches b
   where b.org_id = p_org and b.qty_on_hand > 0 and b.status = 'available'
     and b.expiry_date > p_date and b.expiry_date <= p_date + 30;
  v_rest := ' ' || to_char(p_date, 'FMDD Mon') || ': Total Sales ' || v_cur || '. ' || to_char(v_sales, fmt)
         || ', Gross profit: ' || v_cur || '. ' || to_char(v_profit, fmt)
         || '. Low stock ' || v_low || ', expiring ' || v_exp || '.';
  -- Plain SMS characters only: one character outside the GSM alphabet (a long dash, curly quotes, emoji)
  -- would turn the whole message into Unicode, 70 characters per SMS, and double the cost.
  v_name := translate(coalesce(v_name, ''), '—–‐‑’‘‚`“”„', '----''''''''"""');
  v_name := replace(v_name, '…', '...');
  v_name := regexp_replace(v_name, '[^\x20-\x7e]', '', 'g');
  v_name := btrim(regexp_replace(v_name, '\s+', ' ', 'g'));
  if length('PharmAxis ' || v_name || v_rest) > 160 then
    v_name := btrim(left(v_name, greatest(160 - length('PharmAxis ' || v_rest) - 3, 0))) || '...';
  end if;
  v_text := 'PharmAxis ' || v_name || v_rest;
  return v_text;
end $$;
revoke all on function app.daily_report_sms_text(uuid, date) from public, anon, authenticated;

-- Preview for the settings page (same permission as the settings).
create or replace function public.daily_report_sms_preview(p_org uuid, p_date date default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_day date; v_text text;
begin
  perform app.require_permission(p_org, 'settings.manage');
  v_day := coalesce(p_date, (now() at time zone coalesce((select timezone from public.organisations where id = p_org), 'UTC'))::date);
  v_text := app.daily_report_sms_text(p_org, v_day);
  return jsonb_build_object('text', v_text, 'chars', length(v_text), 'parts', app.sms_parts(v_text));
end $$;
revoke all on function public.daily_report_sms_preview(uuid, date) from public, anon;
grant execute on function public.daily_report_sms_preview(uuid, date) to authenticated;

-- When the scheduled report for a day is prepared, queue the SMS to each listed number (once per number
-- per day). On-demand "send now" emails do not send SMS.
create or replace function app.daily_report_queue_sms()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_phones text[]; v_phone text; v_text text;
begin
  if new.kind <> 'scheduled' then return new; end if;
  select daily_report_sms_phones into v_phones from public.organisation_settings where org_id = new.org_id;
  if coalesce(cardinality(v_phones), 0) = 0 then return new; end if;
  v_text := app.daily_report_sms_text(new.org_id, new.report_date);
  foreach v_phone in array v_phones loop
    perform app.queue_sms(new.org_id, 'daily_summary', v_phone, v_text, 'platform',
                          'daily_summary:' || new.org_id || ':' || new.report_date || ':' || v_phone);
  end loop;
  return new;
end $$;

revoke all on function app.daily_report_queue_sms() from public, anon, authenticated;

drop trigger if exists daily_report_runs_queue_sms on public.daily_report_runs;
create trigger daily_report_runs_queue_sms after insert on public.daily_report_runs
  for each row execute function app.daily_report_queue_sms();
