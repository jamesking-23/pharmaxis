-- Migration 0019: remove the WhatsApp bot (built in 0018, removed at the owner's request on 2026-12-04).
drop function if exists public.whatsapp_report(text, text, uuid, text);
drop function if exists public.whatsapp_select_org(text, text, uuid);
drop function if exists public.whatsapp_resolve(text, text);
drop function if exists public.whatsapp_claim_message(text, text, text);
drop function if exists public.mark_whatsapp_welcome(uuid, uuid, text);
drop function if exists public.whatsapp_welcome_targets(uuid);
drop function if exists public.remove_whatsapp_number(uuid, uuid);
drop function if exists public.save_whatsapp_number(uuid, text, text, boolean);
drop function if exists app.whatsapp_assert_token(text);
drop function if exists app.normalise_phone_e164(text, text);

drop table if exists public.whatsapp_sessions;
drop table if exists public.whatsapp_processed_messages;
drop table if exists public.organisation_whatsapp_numbers;

delete from vault.secrets where name = 'whatsapp_bot_token';
