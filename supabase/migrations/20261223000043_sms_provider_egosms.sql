-- SMS provider switched from Africa's Talking to EgoSMS (Pahappa Comms, Uganda) before any message was sent.
-- New messages record provider 'egosms'. Delivery reports are matched by the provider's message id whatever the
-- provider, and their status is read without depending on one provider's words: EgoSMS documents "Success";
-- failure words (Failed, Rejected, Undelivered, Expired …) mark the message failed; anything else (pending,
-- buffered, sent) leaves it as it is. Never moves a message backwards.

alter table public.sms_messages alter column provider set default 'egosms';

create or replace function public.sms_record_delivery(
  p_provider_message_id text, p_status text, p_failure_reason text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare v_msg public.sms_messages; v_status text; v_word text := lower(coalesce(p_status, ''));
begin
  select * into v_msg from public.sms_messages
   where provider_message_id = p_provider_message_id
   order by created_at desc limit 1 for update;
  if v_msg.id is null then return 'unknown'; end if;
  v_status := case
    when v_word in ('success', 'delivered', 'delivrd') then 'delivered'
    when v_word ~ '(fail|reject|undeliv|expire|absent|invalid|blacklist|blocked)' then 'failed'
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
revoke all on function public.sms_record_delivery(text, text, text) from public, anon, authenticated;
grant execute on function public.sms_record_delivery(text, text, text) to service_role;
