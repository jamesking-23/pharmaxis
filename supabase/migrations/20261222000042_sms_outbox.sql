-- SMS step 1 (design: "PharmAxis: SMS messages"): outbox, opt-outs and the queue function. No real SMS
-- yet: the `sms-send` Edge Function empties the outbox through the provider adapter (Africa's Talking,
-- sandbox first) and `sms-callback` records delivery reports and STOP / START replies.
--
-- Nothing sends an SMS directly. Every message is a row in sms_messages first, added by app.queue_sms,
-- which applies the rules: phone format, a number that keeps failing, opt-out, the daily cap per
-- pharmacy and quiet hours. A failed send is retried, nothing is sent twice (dedupe_key), and every
-- message can be seen afterwards. Credit (sms_credits) comes in step 3, owner messages in step 2.

-- ---------------------------------------------------------------------------------------------
-- Settings the platform owner controls
-- ---------------------------------------------------------------------------------------------
alter table public.platform_settings
  add column sms_quiet_start time not null default '21:00',
  add column sms_quiet_end time not null default '07:00',
  add column sms_daily_cap int not null default 300 check (sms_daily_cap between 0 and 100000),
  add column sms_monthly_allowance int not null default 0 check (sms_monthly_allowance between 0 and 100000),
  add column sms_low_balance_alert numeric check (sms_low_balance_alert is null or sms_low_balance_alert >= 0);

-- ---------------------------------------------------------------------------------------------
-- Outbox: one row per SMS
-- ---------------------------------------------------------------------------------------------
create table public.sms_messages (
  id uuid primary key default gen_random_uuid(),
  -- The pharmacy the message is about or from; null for PharmAxis's own (a test message).
  org_id uuid references public.organisations (id) on delete cascade,
  kind text not null check (kind in (
    'test', 'trial_ending', 'access_ended', 'payment_received', 'renewal_reminder', 'on_hold', 'hold_lifted',
    'daily_summary', 'stock_alert', 'refill_reminder', 'order_ready', 'login_code')),
  -- Who pays: PharmAxis (phase 1 owner messages) or the pharmacy's SMS credit (phase 2, step 3).
  billed_to text not null default 'platform' check (billed_to in ('platform', 'org')),
  phone text not null,
  body text not null check (length(body) between 1 and 918),
  parts int not null check (parts between 1 and 6),
  status text not null default 'queued' check (status in (
    'queued', 'sending', 'sent', 'delivered', 'failed', 'opted_out', 'no_credit', 'skipped', 'expired')),
  error text,
  not_before timestamptz not null default now(),   -- quiet hours and retry back-off
  attempts int not null default 0,
  dedupe_key text unique,                           -- e.g. trial_ending:<org>:3: queued once
  recipient_user_id uuid references auth.users (id) on delete set null,
  provider text not null default 'africastalking',
  provider_message_id text,
  provider_status text,
  cost text,                                        -- as the provider reports it, e.g. "UGX 25.0000"
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  sent_at timestamptz,
  delivered_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.sms_messages
  add constraint sms_messages_recipient_profile_fkey foreign key (recipient_user_id) references public.profiles (id) on delete set null,
  add constraint sms_messages_created_by_profile_fkey foreign key (created_by) references public.profiles (id) on delete set null;
create index sms_messages_due_idx on public.sms_messages (not_before) where status = 'queued';
create index sms_messages_org_idx on public.sms_messages (org_id, created_at desc);
create index sms_messages_phone_idx on public.sms_messages (phone, created_at desc);
create unique index sms_messages_provider_id_idx on public.sms_messages (provider, provider_message_id) where provider_message_id is not null;
alter table public.sms_messages enable row level security;
revoke all on public.sms_messages from anon, authenticated;
-- Read through RPCs only (console SMS page in step 2, the pharmacy's messages log in step 4).
create trigger sms_messages_no_delete before delete on public.sms_messages for each row execute function app.prevent_mutation();

-- ---------------------------------------------------------------------------------------------
-- Opt-outs: an append-only log of STOP and START. The latest row for a number and pharmacy decides.
-- org_id null = every pharmacy (a STOP to a PharmAxis message, or the provider's own opt-out list).
-- ---------------------------------------------------------------------------------------------
create table public.sms_opt_outs (
  id uuid primary key default gen_random_uuid(),
  phone text not null,
  org_id uuid references public.organisations (id) on delete cascade,
  action text not null check (action in ('stop', 'start')),
  source text not null check (source in ('reply', 'provider')),
  message text,
  provider_message_id text,
  created_at timestamptz not null default now()
);
create index sms_opt_outs_phone_idx on public.sms_opt_outs (phone, created_at desc);
alter table public.sms_opt_outs enable row level security;
revoke all on public.sms_opt_outs from anon, authenticated;
create trigger sms_opt_outs_immutable before update or delete on public.sms_opt_outs for each row execute function app.prevent_mutation();

-- Message rows must keep working when a pharmacy is read-only: "Access ended" and payment messages go
-- out exactly then. Only database functions write these tables.
create or replace function app.gate_exempt_tables()
returns text[] language sql immutable set search_path = '' as $$
  select array[
    'audit_events',          -- logins and reads are still audited
    'branch_hours',          -- harmless setting
    'cash_movements', 'cash_sessions', -- retired feature
    'daily_report_runs',     -- report emails keep going out
    'devices',               -- terminals can still sign in to read
    'document_counters',     -- numbering runs before an offline sale is inserted
    'help_feedback', 'support_tickets', -- support must always work
    'memberships', 'roles', 'user_roles', 'staff_credentials', -- owners can still remove or lock out staff
    'organisation_settings', -- report recipients etc.
    'regulatory_requirements',
    'sms_messages', 'sms_opt_outs', -- access and payment messages reach read-only pharmacies
    'sync_conflicts', 'sync_operations' -- the sync log records refused offline sales
  ]::text[];
$$;
revoke all on function app.gate_exempt_tables() from public;

-- ---------------------------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------------------------
-- A phone number in international (E.164) form. Ugandan local numbers (0772 123456, 772123456) become
-- +256…; anything that cannot be read as a number returns null.
create or replace function app.normalize_phone(p_phone text)
returns text language plpgsql immutable set search_path = '' as $$
declare v text := regexp_replace(coalesce(p_phone, ''), '[\s().-]', '', 'g');
begin
  if v like '00%' then v := '+' || substr(v, 3); end if;
  if v ~ '^0[0-9]{9}$' then v := '+256' || substr(v, 2);
  elsif v ~ '^7[0-9]{8}$' then v := '+256' || v;
  elsif v ~ '^256[0-9]{9}$' then v := '+' || v;
  end if;
  if v ~ '^\+256' and v !~ '^\+256[0-9]{9}$' then return null; end if;
  if v ~ '^\+[1-9][0-9]{7,14}$' then return v; end if;
  return null;
end $$;

-- How many SMS parts a text takes: 160 / 153 plain (GSM) characters, or 70 / 67 when it holds any other
-- character (an emoji, curly quotes). Extended GSM characters (^ { } \ [ ] ~ | €) count twice.
create or replace function app.sms_parts(p_body text)
returns int language plpgsql immutable set search_path = '' as $$
declare
  v_len int;
  v_gsm boolean := p_body ~ '^[\n\r\x20-\x7e£¥èéùìòÇØøÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ¤¡ÄÖÑÜ§¿äöñüà€]*$' and p_body !~ '`';
begin
  if v_gsm then
    v_len := length(p_body) + length(regexp_replace(p_body, '[^\^{}\\\[\]~|€]', '', 'g'));
    return case when v_len <= 160 then 1 else ceil(v_len / 153.0)::int end;
  end if;
  v_len := length(p_body);
  return case when v_len <= 70 then 1 else ceil(v_len / 67.0)::int end;
end $$;

-- The earliest time a message may go out: now, or the end of quiet hours (Kampala time).
create or replace function app.sms_send_after(p_at timestamptz default now())
returns timestamptz language plpgsql stable security definer set search_path = '' as $$
declare
  s public.platform_settings;
  v_local timestamp := p_at at time zone 'Africa/Kampala';
  v_t time := v_local::time;
  v_quiet boolean;
  v_end timestamp;
begin
  select * into s from public.platform_settings;
  if s.sms_quiet_start = s.sms_quiet_end then return p_at; end if;
  v_quiet := case when s.sms_quiet_start < s.sms_quiet_end then v_t >= s.sms_quiet_start and v_t < s.sms_quiet_end
                  else v_t >= s.sms_quiet_start or v_t < s.sms_quiet_end end;
  if not v_quiet then return p_at; end if;
  v_end := v_local::date + s.sms_quiet_end;
  if v_end <= v_local then v_end := v_end + interval '1 day'; end if;
  return v_end at time zone 'Africa/Kampala';
end $$;

-- Whether the number has opted out of messages from this pharmacy (or from every pharmacy).
create or replace function app.sms_opted_out(p_phone text, p_org uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select o.action = 'stop' from public.sms_opt_outs o
                    where o.phone = p_phone and o.org_id is null order by o.created_at desc, o.id limit 1), false)
      or (p_org is not null and coalesce((select o.action = 'stop' from public.sms_opt_outs o
                    where o.phone = p_phone and o.org_id = p_org order by o.created_at desc, o.id limit 1), false));
$$;

-- A number whose last 3 messages all failed is treated as invalid until one is delivered.
create or replace function app.sms_number_failing(p_phone text)
returns boolean language sql stable security definer set search_path = '' as $$
  select count(*) = 3 and bool_and(m.status = 'failed')
    from (select status from public.sms_messages
           where phone = p_phone and status in ('sent', 'delivered', 'failed')
           order by created_at desc limit 3) m;
$$;

-- ---------------------------------------------------------------------------------------------
-- queue_sms: the only way a message is added. Returns the message id; the row's status says what
-- happened (queued, opted_out, skipped with the reason in error). Not callable by app users: console
-- actions, the scheduler and pharmacy features call it from their own permission-checked functions.
-- ---------------------------------------------------------------------------------------------
create or replace function app.queue_sms(
  p_org uuid, p_kind text, p_phone text, p_body text,
  p_billed_to text default 'platform', p_dedupe_key text default null, p_recipient_user uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_phone text := app.normalize_phone(p_phone);
  v_body text := btrim(p_body);
  v_id uuid;
  v_status text := 'queued';
  v_error text;
  v_cap int;
  v_after timestamptz := now();
begin
  if p_dedupe_key is not null then
    select id into v_id from public.sms_messages where dedupe_key = p_dedupe_key;
    if v_id is not null then return v_id; end if;
  end if;
  if coalesce(v_body, '') = '' then raise exception 'sms_body_required' using errcode = '22023'; end if;

  if v_phone is null then
    v_status := 'skipped'; v_error := 'invalid_phone';
  elsif p_kind <> 'login_code' and app.sms_opted_out(v_phone, p_org) then
    v_status := 'opted_out';
  elsif app.sms_number_failing(v_phone) then
    v_status := 'skipped'; v_error := 'number_failing';
  elsif p_billed_to = 'org' and p_kind <> 'login_code' then
    v_status := 'no_credit';                     -- pharmacy SMS credit arrives in step 3
  end if;

  if v_status = 'queued' and p_org is not null then
    select sms_daily_cap into v_cap from public.platform_settings;
    if (select count(*) from public.sms_messages m
         where m.org_id = p_org and m.status in ('queued', 'sending', 'sent', 'delivered')
           and m.created_at >= (date_trunc('day', now() at time zone 'Africa/Kampala') at time zone 'Africa/Kampala')) >= v_cap then
      v_status := 'skipped'; v_error := 'daily_cap';
    end if;
  end if;
  if v_status = 'queued' and p_kind not in ('login_code', 'test') then v_after := app.sms_send_after(); end if;

  insert into public.sms_messages (org_id, kind, billed_to, phone, body, parts, status, error, not_before,
                                   dedupe_key, recipient_user_id, created_by)
  values (p_org, p_kind, p_billed_to, coalesce(v_phone, left(coalesce(p_phone, ''), 32)), v_body, app.sms_parts(v_body),
          v_status, v_error, v_after, p_dedupe_key, p_recipient_user, auth.uid())
  on conflict (dedupe_key) do nothing
  returning id into v_id;
  if v_id is null then select id into v_id from public.sms_messages where dedupe_key = p_dedupe_key; end if;
  return v_id;
end $$;

-- Console: send a test SMS to a number (the Settings button arrives with the console SMS page, step 2).
create or replace function public.platform_send_test_sms(p_phone text, p_body text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform app.require_platform_admin();
  if app.normalize_phone(p_phone) is null then raise exception 'invalid_phone' using errcode = '22023'; end if;
  v_id := app.queue_sms(null, 'test', p_phone,
                        coalesce(nullif(btrim(p_body), ''), 'PharmAxis: this is a test message. No reply is needed.'));
  return (select jsonb_build_object('id', m.id, 'status', m.status, 'phone', m.phone, 'parts', m.parts, 'error', m.error)
            from public.sms_messages m where m.id = v_id);
end $$;

-- ---------------------------------------------------------------------------------------------
-- Sender (service role only): claim due messages, record each result
-- ---------------------------------------------------------------------------------------------
create or replace function public.sms_claim_batch(p_limit int default 50)
returns table (id uuid, phone text, body text, attempts int)
language plpgsql security definer set search_path = '' as $$
begin
  -- Reminders that could not go out for 2 days (provider balance empty, no key) are dropped.
  update public.sms_messages m set status = 'expired', error = 'not_sent_within_2_days', updated_at = now()
   where m.status = 'queued' and m.created_at < now() - interval '2 days' and m.kind <> 'login_code';
  -- A run that died mid-send: try again, unless the provider may already have the message.
  update public.sms_messages m set status = 'queued', updated_at = now()
   where m.status = 'sending' and m.claimed_at < now() - interval '10 minutes' and m.provider_message_id is null;

  return query
  with due as (
    select m.id from public.sms_messages m
     where m.status = 'queued' and m.not_before <= now()
     order by m.not_before, m.created_at
     limit greatest(1, least(coalesce(p_limit, 50), 200))
     for update skip locked)
  update public.sms_messages m
     set status = 'sending', attempts = m.attempts + 1, claimed_at = now(), updated_at = now()
    from due where m.id = due.id
  returning m.id, m.phone, m.body, m.attempts;
end $$;

-- p_retry: the failure was temporary (provider busy, balance empty, network); queue it again with a
-- back-off, up to 3 attempts in all.
create or replace function public.sms_record_send(
  p_id uuid, p_ok boolean, p_provider_message_id text default null, p_provider_status text default null,
  p_cost text default null, p_error text default null, p_retry boolean default false)
returns text language plpgsql security definer set search_path = '' as $$
declare v_msg public.sms_messages; v_status text;
begin
  select * into v_msg from public.sms_messages where id = p_id for update;
  if v_msg.id is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  if v_msg.status <> 'sending' then return v_msg.status; end if;
  v_status := case when p_ok then 'sent' when p_retry and v_msg.attempts < 3 then 'queued' else 'failed' end;
  update public.sms_messages
     set status = v_status, provider_message_id = coalesce(nullif(p_provider_message_id, ''), provider_message_id),
         provider_status = coalesce(p_provider_status, provider_status), cost = coalesce(p_cost, cost),
         error = case when p_ok then null else left(p_error, 500) end,
         sent_at = case when p_ok then now() else sent_at end,
         not_before = case when v_status = 'queued' then now() + make_interval(mins => 5 * v_msg.attempts) else not_before end,
         updated_at = now()
   where id = p_id;
  return v_status;
end $$;

-- Delivery report from the provider. Never moves a message backwards (a late "Sent" after "Success").
create or replace function public.sms_record_delivery(
  p_provider_message_id text, p_status text, p_failure_reason text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare v_msg public.sms_messages; v_status text;
begin
  select * into v_msg from public.sms_messages
   where provider = 'africastalking' and provider_message_id = p_provider_message_id for update;
  if v_msg.id is null then return 'unknown'; end if;
  v_status := case
    when p_status = 'Success' then 'delivered'
    when p_status in ('Failed', 'Rejected', 'AbsentSubscriber', 'Expired') then 'failed'
    else v_msg.status end;
  if v_msg.status = 'delivered' or (v_msg.status = 'failed' and v_status <> 'delivered') then
    v_status := v_msg.status;
  end if;
  update public.sms_messages
     set status = v_status, provider_status = left(p_status, 40),
         error = case when v_status = 'failed' then left(coalesce(p_failure_reason, p_status), 500) else error end,
         delivered_at = case when v_status = 'delivered' then coalesce(delivered_at, now()) else delivered_at end,
         updated_at = now()
   where id = v_msg.id;
  return v_status;
end $$;

-- A reply to one of our messages. STOP (and its usual synonyms) opts the number out of the pharmacy
-- that last texted it; START opts it back in. p_source 'provider' is the provider's own opt-out
-- notice, which covers every pharmacy. Other replies are ignored (there is no inbox).
create or replace function public.sms_record_inbound(
  p_from text, p_text text, p_provider_message_id text default null, p_source text default 'reply')
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_phone text := app.normalize_phone(p_from);
  v_word text := upper(substring(btrim(coalesce(p_text, '')) from '^[A-Za-z]+'));
  v_action text;
  v_org uuid;
begin
  if v_phone is null then return 'ignored'; end if;
  if p_source = 'provider' then
    v_action := 'stop';
  else
    v_action := case when v_word in ('STOP', 'STOPALL', 'UNSUBSCRIBE', 'CANCEL', 'END', 'QUIT') then 'stop'
                     when v_word in ('START', 'UNSTOP') then 'start' end;
    if v_action is null then return 'ignored'; end if;
    select m.org_id into v_org from public.sms_messages m
     where m.phone = v_phone and m.status in ('sent', 'delivered', 'failed')
     order by m.sent_at desc nulls last limit 1;
  end if;
  if p_provider_message_id is not null
     and exists (select 1 from public.sms_opt_outs where provider_message_id = p_provider_message_id) then
    return v_action;                                -- the provider sent the same reply twice
  end if;
  insert into public.sms_opt_outs (phone, org_id, action, source, message, provider_message_id)
  values (v_phone, v_org, v_action, case when p_source = 'provider' then 'provider' else 'reply' end,
          left(p_text, 160), p_provider_message_id);
  return v_action;
end $$;

-- ---------------------------------------------------------------------------------------------
-- Tokens kept in Vault, generated here and never typed by anyone (same pattern as migration 0017):
--   sms_cron_token     pg_cron sends it to sms-send in the x-cron-secret header
--   sms_webhook_token  part of the callback URLs given to the provider (?token=…)
-- ---------------------------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'sms_cron_token') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'sms_cron_token', 'Token the scheduler sends to the sms-send Edge Function');
  end if;
  if not exists (select 1 from vault.secrets where name = 'sms_webhook_token') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'sms_webhook_token', 'Token in the SMS provider callback URLs (sms-callback Edge Function)');
  end if;
end $$;

create or replace function public.verify_sms_token(p_kind text, p_token text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(p_kind in ('cron', 'webhook') and length(p_token) >= 32
                  and p_token = (select decrypted_secret from vault.decrypted_secrets where name = 'sms_' || p_kind || '_token'), false)
$$;

-- ---------------------------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------------------------
revoke all on function app.normalize_phone(text), app.sms_parts(text), app.sms_send_after(timestamptz),
  app.sms_opted_out(text, uuid), app.sms_number_failing(text),
  app.queue_sms(uuid, text, text, text, text, text, uuid) from public;
revoke all on function public.platform_send_test_sms(text, text) from public, anon;
grant execute on function public.platform_send_test_sms(text, text) to authenticated;
revoke all on function public.sms_claim_batch(int), public.sms_record_send(uuid, boolean, text, text, text, text, boolean),
  public.sms_record_delivery(text, text, text), public.sms_record_inbound(text, text, text, text),
  public.verify_sms_token(text, text) from public, anon, authenticated;
grant execute on function public.sms_claim_batch(int), public.sms_record_send(uuid, boolean, text, text, text, text, boolean),
  public.sms_record_delivery(text, text, text), public.sms_record_inbound(text, text, text, text),
  public.verify_sms_token(text, text) to service_role;
