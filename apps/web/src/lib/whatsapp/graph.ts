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
 */
export async function sendWelcomeTemplate(phone: string, pharmacyName: string): Promise<GraphResult> {
  const { welcomeTemplate, templateLanguage } = waConfig();
  const base = { recipient_type: "individual", to: to(phone), type: "template" };
  const quickReply = { type: "button", sub_type: "quick_reply", index: "0", parameters: [{ type: "payload", payload: "MAIN_MENU" }] };
  const withName = await post({ ...base, template: { name: welcomeTemplate, language: { code: templateLanguage }, components: [{ type: "body", parameters: [{ type: "text", text: pharmacyName.slice(0, 60) }] }, quickReply] } });
  if (withName.ok || withName.code !== 132000) return withName; // 132000: parameter count mismatch
  return post({ ...base, template: { name: welcomeTemplate, language: { code: templateLanguage }, components: [quickReply] } });
}
