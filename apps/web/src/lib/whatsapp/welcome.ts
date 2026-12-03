import "server-only";
import { getServerSupabase } from "@/lib/supabase/server";
import { sendWelcomeTemplate } from "./graph";

export interface WelcomeResult {
  sent: number;
  results: { phone: string; ok: boolean; error?: string }[];
}

type Rpc = (fn: string, a: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;

/**
 * Sends the approved welcome template to the pharmacy's opted-in WhatsApp numbers, as the signed-in user.
 * The database checks settings.manage. Numbers that already got it are skipped unless `resend`.
 */
export async function sendWhatsappWelcome(orgId: string, resend = false): Promise<WelcomeResult> {
  const supabase = await getServerSupabase();
  const rpc = supabase.rpc.bind(supabase) as unknown as Rpc; // keep `this`: supabase.rpc reads this.rest
  const { data, error } = await rpc("whatsapp_welcome_targets", { p_org: orgId });
  if (error) throw new Error(error.message);
  type Target = { number_id: string; phone_e164: string; org_name: string; welcome_sent_at: string | null };
  const targets = ((data as Target[] | null) ?? []).filter((t) => resend || !t.welcome_sent_at);
  const results: WelcomeResult["results"] = [];
  for (const t of targets) {
    const sent = await sendWelcomeTemplate(t.phone_e164, t.org_name);
    if (sent.ok) await rpc("mark_whatsapp_welcome", { p_org: orgId, p_number: t.number_id, p_message_id: sent.messageId });
    results.push(sent.ok ? { phone: t.phone_e164, ok: true } : { phone: t.phone_e164, ok: false, error: sent.error });
  }
  return { sent: results.filter((r) => r.ok).length, results };
}
