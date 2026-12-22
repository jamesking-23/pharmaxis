// Supabase Edge Function: the SMS provider's callbacks (delivery reports, replies, opt-outs).
// The provider does not sign callbacks, so each callback URL set in the provider dashboard carries the
// Vault token sms_webhook_token (migration 0042):
//   …/functions/v1/sms-callback?type=delivery&token=<token>
//   …/functions/v1/sms-callback?type=inbound&token=<token>
//   …/functions/v1/sms-callback?type=optout&token=<token>
// verify_jwt is off (the provider sends no Supabase token); the URL token is the check.
// Read the token in the SQL editor: select decrypted_secret from vault.decrypted_secrets where name = 'sms_webhook_token';
import { createClient } from "jsr:@supabase/supabase-js@2";
import { parseCallback } from "../_shared/sms-provider.ts";

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const url = new URL(req.url);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  const token = url.searchParams.get("token") ?? "";
  const ok = token.length >= 32 && (await db.rpc("verify_sms_token", { p_kind: "webhook", p_token: token })).data === true;
  if (!ok) return new Response("Forbidden", { status: 403 });

  const fields: Record<string, string> = {};
  const type = req.headers.get("content-type") ?? "";
  if (type.includes("application/json")) {
    const j = await req.json().catch(() => ({}));
    for (const [k, v] of Object.entries(j ?? {})) fields[k] = String(v ?? "");
  } else {
    const form = new URLSearchParams(await req.text());
    for (const [k, v] of form) fields[k] = v;
  }

  const cb = parseCallback(fields, url.searchParams.get("type"));
  let result: unknown = "ignored";
  if (cb.type === "delivery") {
    result = (await db.rpc("sms_record_delivery", { p_provider_message_id: cb.providerMessageId, p_status: cb.status, p_failure_reason: cb.failureReason })).data;
  } else if (cb.type === "inbound") {
    result = (await db.rpc("sms_record_inbound", { p_from: cb.from, p_text: cb.text, p_provider_message_id: cb.providerMessageId, p_source: "reply" })).data;
  } else if (cb.type === "optout") {
    result = (await db.rpc("sms_record_inbound", { p_from: cb.phone, p_text: "provider opt-out", p_source: "provider" })).data;
  }
  // Always 200 once authorised, so the provider does not retry a report we chose to ignore.
  return Response.json({ type: cb.type, result });
});
