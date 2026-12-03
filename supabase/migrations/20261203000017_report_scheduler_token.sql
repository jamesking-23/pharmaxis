-- Migration 0017: authenticate the end-of-day report scheduler without a shared secret typed by anyone.
-- A random token is generated inside the database and kept in Supabase Vault. The pg_cron job sends it
-- to the `daily-reports` Edge Function, which checks it with verify_report_scheduler_token (service role).
-- The schedule itself is created per environment (see docs/DEPLOYMENT.md → Daily email reports).

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'daily_reports_cron_token') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'daily_reports_cron_token', 'Token the scheduler sends to the daily-reports Edge Function');
  end if;
end $$;

create or replace function public.verify_report_scheduler_token(p_token text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(length(p_token) >= 32 and p_token = (select decrypted_secret from vault.decrypted_secrets where name = 'daily_reports_cron_token'), false)
$$;
revoke all on function public.verify_report_scheduler_token(text) from public, anon, authenticated;
grant execute on function public.verify_report_scheduler_token(text) to service_role;
