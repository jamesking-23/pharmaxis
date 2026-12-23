// The one SMS provider adapter: EgoSMS (Pahappa Comms, Uganda). Switching provider means replacing this file
// (and the secret names in sms-send). Plain TypeScript with fetch and no Deno APIs, so the unit tests import it.
//
// API (developers.pahappa.com, "Comms API Docs" v1.1):
//   POST https://comms.egosms.co/api/v1/json/          (live)
//   POST https://comms-test.pahappa.net/api/v1/json/   (sandbox; sign up at comms-test.pahappa.net/register)
//   JSON {method: "SendSms", userdata: {username, password}, msgdata: [{number, message, senderid, priority}]}
//   number: international format without "+" (256700111222). senderid: one configured in the account (≤ 11 chars).
//   Reply (always HTTP 200): {Status: "OK", Cost, MsgFollowUpUniqueCode} or {Status: "Failed", Message}.
//   A "Failed" reply fails the same way when repeated; only transport failures (no reply, timeout, HTTP 5xx) are
//   worth retrying. There is no idempotency key, so a retry after a lost reply can send a message twice.
//   Delivery reports: POST JSON {MsgFollowUpUniqueCode, number, Status ("Success" …), deliveryDate} to the webhook
//   URL set in Settings > API Settings. The docs list no inbound replies (STOP) for this API.

export type ProviderConfig = { username: string; password: string; senderId?: string | null; live?: boolean };

export type SendResult = {
  ok: boolean;
  providerMessageId: string | null;
  providerStatus: string | null;
  cost: string | null;
  error: string | null;
  /** The failure is temporary: try again later. */
  retry: boolean;
};

export const PROVIDER = "egosms";

export function smsEndpoint(live = false): string {
  return live ? "https://comms.egosms.co/api/v1/json/" : "https://comms-test.pahappa.net/api/v1/json/";
}

/** EgoSMS wants 256700111222, not +256700111222. */
export function providerNumber(e164: string): string {
  return e164.replace(/^\+/, "");
}

/** Reads the provider's reply to a single-message send. */
export function parseSendResponse(httpStatus: number, payload: unknown, rawText = ""): SendResult {
  const fail = (error: string, retry: boolean): SendResult =>
    ({ ok: false, providerMessageId: null, providerStatus: null, cost: null, error, retry });
  if (httpStatus >= 500 || httpStatus === 429 || httpStatus === 408) return fail(`HTTP ${httpStatus} ${rawText}`.trim().slice(0, 300), true);
  const r = (payload ?? null) as { Status?: string; Message?: string; Cost?: number | string; MsgFollowUpUniqueCode?: string } | null;
  if (!r || typeof r.Status !== "string") return fail(`HTTP ${httpStatus}: ${rawText || "unreadable reply"}`.slice(0, 300), false);
  if (r.Status.toUpperCase() === "OK") {
    return {
      ok: true, providerMessageId: r.MsgFollowUpUniqueCode || null, providerStatus: "OK",
      cost: r.Cost != null ? `UGX ${r.Cost}` : null, error: null, retry: false,
    };
  }
  const message = String(r.Message ?? r.Status);
  // Not documented as an error message, but an empty balance clears once the account is topped up.
  return { ...fail(message.slice(0, 300), /balance|credit/i.test(message)), providerStatus: r.Status };
}

export async function sendSms(cfg: ProviderConfig, to: string, message: string, fetchImpl: typeof fetch = fetch): Promise<SendResult> {
  const body = {
    method: "SendSms",
    userdata: { username: cfg.username, password: cfg.password },
    msgdata: [{ number: providerNumber(to), message, ...(cfg.senderId ? { senderid: cfg.senderId } : {}), priority: 1 }],
  };
  let res: Response;
  try {
    res = await fetchImpl(smsEndpoint(cfg.live), {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
  } catch (e) {
    return { ok: false, providerMessageId: null, providerStatus: null, cost: null, error: `network: ${String(e)}`.slice(0, 300), retry: true };
  }
  const text = await res.text();
  let payload: unknown = null;
  try { payload = JSON.parse(text); } catch { /* plain-text error */ }
  return parseSendResponse(res.status, payload, text.slice(0, 300));
}

export type Callback =
  | { type: "delivery"; providerMessageId: string; status: string; failureReason: string | null }
  | { type: "inbound"; from: string; text: string; providerMessageId: string | null }
  | { type: "optout"; phone: string }
  | { type: "unknown" };

/**
 * Reads a provider callback (JSON or form fields). EgoSMS sends delivery reports only:
 * {MsgFollowUpUniqueCode, number, Status, deliveryDate}. `inbound` and `optout` stay for a provider that
 * supports replies (hint = the ?type= of the callback URL).
 */
export function parseCallback(f: Record<string, string>, hint?: string | null): Callback {
  if (f.MsgFollowUpUniqueCode && f.Status) {
    return { type: "delivery", providerMessageId: f.MsgFollowUpUniqueCode, status: f.Status, failureReason: f.Status === "Success" ? null : f.Status };
  }
  if (hint === "inbound" && f.from) return { type: "inbound", from: f.from, text: f.text ?? "", providerMessageId: f.id || null };
  if (hint === "optout" && f.phoneNumber) return { type: "optout", phone: f.phoneNumber };
  return { type: "unknown" };
}
