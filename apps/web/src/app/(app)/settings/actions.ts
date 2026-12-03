"use server";
import { z } from "zod";
import { callRpc, done, fail, type ActionState } from "@/lib/actions";
import { requireContext } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";

const opt = z.string().trim().max(300).optional().transform((v) => v || null);

export async function saveBusiness(_: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireContext();
  const p = z.object({ name: z.string().trim().min(2).max(160), legal_name: opt, registration_number: opt, tax_identification_number: opt, phone: opt, email: opt, address: opt, timezone: z.string().min(3) }).safeParse(Object.fromEntries(fd));
  if (!p.success) return fail(p.error.issues[0]!.message);
  const { error } = await (await getServerSupabase()).from("organisations").update(p.data).eq("id", ctx.org.id);
  return error ? fail(error.message) : done("Business details saved", ["/settings"]);
}

export async function saveOperations(_: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireContext();
  const b = (k: string) => fd.get(k) === "on";
  const n = (k: string) => Number(fd.get(k));
  const row = {
    expiry_alert_days: n("expiry_alert_days"), expiry_critical_days: n("expiry_critical_days"), min_days_to_expiry_for_sale: n("min_days_to_expiry_for_sale"),
    max_discount_pct: n("max_discount_pct"), enforce_prescription_link: b("enforce_prescription_link"), require_adjustment_approval: b("require_adjustment_approval"),
    allow_self_approval: b("allow_self_approval"), allow_credit_sales: b("allow_credit_sales"), low_stock_alerts: b("low_stock_alerts"),
    receipt_header: String(fd.get("receipt_header") ?? "") || null, receipt_footer: String(fd.get("receipt_footer") ?? "Thank you for your purchase."),
  };
  if (Object.values(row).some((v) => typeof v === "number" && !Number.isFinite(v))) return fail("Enter valid numbers");
  if (row.expiry_critical_days > row.expiry_alert_days) return fail("The critical window must be shorter than the alert window");
  const { error } = await (await getServerSupabase()).from("organisation_settings").update(row).eq("org_id", ctx.org.id);
  if (error) return fail(error.message);
  // Enabling credit sales also activates the credit payment method.
  await (await getServerSupabase()).from("payment_methods").update({ status: row.allow_credit_sales ? "active" : "inactive" }).eq("org_id", ctx.org.id).eq("kind", "credit");
  return done("Settings saved", ["/settings"]);
}

export async function updatePaymentMethod(id: string, patch: { status?: "active" | "inactive"; requires_reference?: boolean; name?: string }): Promise<ActionState> {
  const { error } = await (await getServerSupabase()).from("payment_methods").update(patch).eq("id", id);
  return error ? fail(error.message) : done("Payment method updated", ["/settings"]);
}

export async function addTaxRate(_: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireContext();
  const p = z.object({ name: z.string().trim().min(2), rate_pct: z.coerce.number().min(0).max(100), is_inclusive: z.string().optional() }).safeParse(Object.fromEntries(fd));
  if (!p.success) return fail(p.error.issues[0]!.message);
  const { error } = await (await getServerSupabase()).from("tax_rates").insert({ org_id: ctx.org.id, name: p.data.name, rate_pct: p.data.rate_pct, is_inclusive: p.data.is_inclusive === "on" });
  return error ? fail(error.message) : done("Tax rate added", ["/settings"]);
}

export async function setTaxRateStatus(id: string, active: boolean): Promise<ActionState> {
  const { error } = await (await getServerSupabase()).from("tax_rates").update({ status: active ? "active" : "inactive" }).eq("id", id);
  return error ? fail(error.message) : done("Tax rate updated", ["/settings"]);
}

export async function setDeviceAllocation(id: string, pct: number, name: string): Promise<ActionState> {
  const r = await callRpc("set_device_allocation", { p_device: id, p_pct: pct, p_name: name });
  return r.error ? fail(r.error) : done("Device updated", ["/settings/devices"]);
}

export async function revokeDevice(id: string): Promise<ActionState> {
  const r = await callRpc("revoke_device", { p_device: id });
  return r.error ? fail(r.error) : done("Device revoked — it can no longer sync or sell offline", ["/settings/devices"]);
}

export async function saveWhatsappNumber(_: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireContext();
  const r = await callRpc<string>("save_whatsapp_number", {
    p_org: ctx.org.id,
    p_phone: String(fd.get("phone") ?? ""),
    p_contact_name: String(fd.get("contact_name") ?? "").trim() || null,
    p_opt_in: fd.get("opt_in") === "on",
  });
  return r.error ? fail(r.error) : done("WhatsApp number saved", ["/settings/whatsapp"]);
}

export async function removeWhatsappNumber(id: string): Promise<ActionState> {
  const ctx = await requireContext();
  const r = await callRpc("remove_whatsapp_number", { p_org: ctx.org.id, p_id: id });
  return r.error ? fail(r.error) : done("WhatsApp number removed", ["/settings/whatsapp"]);
}
