// Supabase Edge Function: sends due SMS from the outbox (public.sms_messages) through EgoSMS.
// Invoked every 5 minutes by pg_cron (docs/DEPLOYMENT.md → "SMS"), which sends the Vault token
// sms_cron_token (migration 0042) in the x-cron-secret header. verify_jwt is off; the token is the check.
//
// Secrets (Supabase → Edge Functions → Secrets; never in code):
//   EGOSMS_USERNAME   EgoSMS API username (Settings > API Settings in the Comms platform)
//   EGOSMS_PASSWORD   EgoSMS API password / key. Without these two nothing is claimed: messages wait as
//                     queued and expire after 2 days.
//   EGOSMS_LIVE       "true" to use the live platform; anything else (the default) uses the sandbox.
//   EGOSMS_SENDER_ID  optional sender name configured in the account, e.g. PHARMAXIS (≤ 11 characters).
//                     Unset: EgoSMS's default sender.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { sendSms } from "../_shared/sms-provider.ts";

type Claimed = { id: string; phone: string; body: string; attempts: number };

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  const presented = req.headers.get("x-cron-secret") ?? "";
  const ok = presented.length >= 32 && (await db.rpc("verify_sms_token", { p_kind: "cron", p_token: presented })).data === true;
  if (!ok) return new Response("Forbidden", { status: 403 });

  const username = Deno.env.get("EGOSMS_USERNAME");
  const password = Deno.env.get("EGOSMS_PASSWORD");
  if (!username || !password) return Response.json({ processed: 0, skipped: "no provider credentials" });
  const live = Deno.env.get("EGOSMS_LIVE") === "true";
  const cfg = { username, password, senderId: Deno.env.get("EGOSMS_SENDER_ID") ?? null, live };

  const { data, error } = await db.rpc("sms_claim_batch", { p_limit: 50 });
  if (error) return Response.json({ error: error.message }, { status: 500 });

  const results: { id: string; status: string }[] = [];
  for (const m of (data ?? []) as Claimed[]) {
    const r = await sendSms(cfg, m.phone, m.body);
    const { data: status, error: recErr } = await db.rpc("sms_record_send", {
      p_id: m.id, p_ok: r.ok, p_provider_message_id: r.providerMessageId, p_provider_status: r.providerStatus,
      p_cost: r.cost, p_error: r.error, p_retry: r.retry,
    });
    results.push({ id: m.id, status: recErr ? `record_failed: ${recErr.message}` : String(status) });
  }
  return Response.json({ processed: results.length, live, results });
});
