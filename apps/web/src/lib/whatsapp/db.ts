import "server-only";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/env";

/**
 * The webhook has no signed-in user. It calls the whatsapp_* database functions with the publishable key
 * plus WHATSAPP_BOT_DB_TOKEN (generated in the database, kept in Vault). No service-role key is needed.
 */
const client = () => createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const token = () => process.env.WHATSAPP_BOT_DB_TOKEN ?? "";

type Rpc = (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const db = client();
  const { data, error } = await (db.rpc.bind(db) as unknown as Rpc)(fn, { p_token: token(), ...args });
  if (error) throw new Error(`${fn}: ${error.message}`);
  return data as T;
}

export interface WaResolved { phone: string; orgs: { id: string; name: string; currency: string }[]; current: string | null }

export const claimMessage = (messageId: string, phone: string) => rpc<boolean>("whatsapp_claim_message", { p_message_id: messageId, p_phone: phone });
export const resolvePhone = (phone: string) => rpc<WaResolved>("whatsapp_resolve", { p_phone: phone });
export const selectOrg = (phone: string, orgId: string) => rpc<boolean>("whatsapp_select_org", { p_phone: phone, p_org: orgId });
export const fetchReport = (phone: string, orgId: string, kind: string) => rpc<Record<string, unknown>>("whatsapp_report", { p_phone: phone, p_org: orgId, p_kind: kind });
