import "server-only";
import type { WaInteractive } from "@pharmaxis/core";

/** Meta WhatsApp Cloud API (Graph v25.0). Secrets come from the environment only. */
// WHATSAPP_GRAPH_BASE_URL exists only so local tests can point at a mock server.
const GRAPH = process.env.WHATSAPP_GRAPH_BASE_URL || "https://graph.facebook.com/v25.0";

export function waConfig() {
  return {
    token: process.env.WHATSAPP_TOKEN ?? "",
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID ?? "",
    appSecret: process.env.WHATSAPP_APP_SECRET ?? "",
    verifyToken: process.env.WEBHOOK_VERIFY_TOKEN ?? "",
    welcomeTemplate: process.env.WHATSAPP_WELCOME_TEMPLATE_NAME || "pharmacy_welcome",
    templateLanguage: process.env.WHATSAPP_TEMPLATE_LANGUAGE || "en",
  };
}

export type GraphResult = { ok: true; messageId: string | null } | { ok: false; status: number; code?: number; error: string };

async function post(body: Record<string, unknown>): Promise<GraphResult> {
  const { token, phoneNumberId } = waConfig();
  if (!token || !phoneNumberId) return { ok: false, status: 0, error: "WhatsApp is not configured (WHATSAPP_TOKEN / WHATSAPP_PHONE_NUMBER_ID)." };
  const res = await fetch(`${GRAPH}/${phoneNumberId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", ...body }),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as { messages?: { id: string }[]; error?: { message?: string; code?: number } };
  if (!res.ok) return { ok: false, status: res.status, code: json.error?.code, error: json.error?.message ?? `HTTP ${res.status}` };
  return { ok: true, messageId: json.messages?.[0]?.id ?? null };
}

/** Meta expects the number without "+". */
const to = (e164: string) => e164.replace(/^\+/, "");

export const sendInteractive = (phone: string, interactive: WaInteractive) =>
  post({ recipient_type: "individual", to: to(phone), type: "interactive", interactive });

export const sendText = (phone: string, text: string) =>
  post({ recipient_type: "individual", to: to(phone), type: "text", text: { preview_url: true, body: text } });

/** Blue ticks on the user's message (best effort). */
export const markRead = (messageId: string) => post({ status: "read", message_id: messageId });

/**
 * The approved Utility template (default "pharmacy_welcome") with a quick-reply button that opens the menu.
 * Sent with the pharmacy name as body parameter {{1}}; if the template has no parameters, it is resent without.
 * Meta's "English" can be en, en_US or en_GB depending on how the template was created, so each is tried
 * when Meta answers 132001 (no template in that language).
 */
export async function sendWelcomeTemplate(phone: string, pharmacyName: string): Promise<GraphResult> {
  const { welcomeTemplate, templateLanguage } = waConfig();
  const base = { recipient_type: "individual", to: to(phone), type: "template" };
  const quickReply = { type: "button", sub_type: "quick_reply", index: "0", parameters: [{ type: "payload", payload: "MAIN_MENU" }] };
  const languages = [...new Set([templateLanguage, "en", "en_US", "en_GB"])];
  let last: GraphResult = { ok: false, status: 0, error: "No template language to try" };
  for (const code of languages) {
    const template = (components: unknown[]) => ({ ...base, template: { name: welcomeTemplate, language: { code }, components } });
    last = await post(template([{ type: "body", parameters: [{ type: "text", text: pharmacyName.slice(0, 60) }] }, quickReply]));
    if (!last.ok && last.code === 132000) last = await post(template([quickReply])); // 132000: template has no {{1}}
    if (last.ok || last.code !== 132001) return last;
  }
  return {
    ...last,
    error: `${last.ok ? "" : last.error} — no approved template "${welcomeTemplate}" in ${languages.join(", ")}. Check its name, language and status in WhatsApp Manager.`,
  } as GraphResult;
}
