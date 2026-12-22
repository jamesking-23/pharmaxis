// The one SMS provider adapter: Africa's Talking. Switching provider means replacing this file only.
// Plain TypeScript with fetch and no Deno APIs, so the unit tests import it directly.
//
// API (from the official africastalking SDK): POST https://api[.sandbox].africastalking.com/version1/messaging,
// form-encoded {username, to, message, from?}, header `apiKey`, `Accept: application/json`; 201 on success.
// Username "sandbox" uses the sandbox host: free, nothing reaches a real phone, the simulator shows it.

export type ProviderConfig = { username: string; apiKey: string; senderId?: string | null };

export type SendResult = {
  ok: boolean;
  providerMessageId: string | null;
  providerStatus: string | null;
  cost: string | null;
  error: string | null;
  /** The failure is temporary: try again later. */
  retry: boolean;
};

// Recipient statusCode values: 100 Processed, 101 Sent, 102 Queued are accepted. Of the failures,
// a lack of balance or a provider/gateway fault is temporary; the rest (invalid number, blacklisted,
// sender name not allowed …) will fail again.
const ACCEPTED = new Set([100, 101, 102]);
const TEMPORARY = new Set([405, 500, 501, 502]);

export function smsEndpoint(username: string): string {
  return username.toLowerCase() === "sandbox"
    ? "https://api.sandbox.africastalking.com/version1/messaging"
    : "https://api.africastalking.com/version1/messaging";
}

/** Reads the provider's reply to a single-recipient send. */
export function parseSendResponse(httpStatus: number, payload: unknown, rawText = ""): SendResult {
  const fail = (error: string, retry: boolean): SendResult =>
    ({ ok: false, providerMessageId: null, providerStatus: null, cost: null, error, retry });
  if (httpStatus === 401 || httpStatus === 403) return fail(`HTTP ${httpStatus}: provider refused the API key`, false);
  if (httpStatus >= 500 || httpStatus === 429) return fail(`HTTP ${httpStatus} ${rawText}`.trim().slice(0, 300), true);
  const data = (payload as { SMSMessageData?: { Message?: string; Recipients?: unknown[] } } | null)?.SMSMessageData;
  const r = (data?.Recipients?.[0] ?? null) as
    | { statusCode?: number | string; status?: string; messageId?: string; cost?: string; number?: string }
    | null;
  if (!r) return fail(`HTTP ${httpStatus}: ${data?.Message ?? (rawText || "no recipient in reply")}`.slice(0, 300), httpStatus >= 500);
  const code = Number(r.statusCode);
  const id = r.messageId && r.messageId !== "None" ? r.messageId : null;
  if (ACCEPTED.has(code)) {
    return { ok: true, providerMessageId: id, providerStatus: r.status ?? null, cost: r.cost ?? null, error: null, retry: false };
  }
  return { ...fail(`${code} ${r.status ?? ""}`.trim(), TEMPORARY.has(code)), providerStatus: r.status ?? null, providerMessageId: id };
}

export async function sendSms(cfg: ProviderConfig, to: string, message: string, fetchImpl: typeof fetch = fetch): Promise<SendResult> {
  const body = new URLSearchParams({ username: cfg.username, to, message });
  if (cfg.senderId) body.set("from", cfg.senderId);
  let res: Response;
  try {
    res = await fetchImpl(smsEndpoint(cfg.username), {
      method: "POST",
      headers: { apiKey: cfg.apiKey, Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
      body,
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
 * Reads a provider callback (form-encoded or JSON fields). `hint` is the ?type= of the callback URL set in
 * the provider dashboard (delivery, inbound, optout); without it the fields decide.
 * Delivery reports: id, status (Sent, Submitted, Buffered, Rejected, Success, Failed, AbsentSubscriber,
 * Expired), phoneNumber, failureReason. Incoming messages: from, to, text, id. Opt-out: phoneNumber, senderId.
 */
export function parseCallback(f: Record<string, string>, hint?: string | null): Callback {
  const type = hint ?? (f.status && f.id ? "delivery" : f.from && "text" in f ? "inbound" : f.phoneNumber ? "optout" : "unknown");
  if (type === "delivery" && f.id && f.status) return { type, providerMessageId: f.id, status: f.status, failureReason: f.failureReason || null };
  if (type === "inbound" && f.from) return { type, from: f.from, text: f.text ?? "", providerMessageId: f.id || null };
  if (type === "optout" && f.phoneNumber) return { type, phone: f.phoneNumber };
  return { type: "unknown" };
}
