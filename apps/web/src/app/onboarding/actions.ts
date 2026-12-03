"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { organisationSchema } from "@pharmaxis/core";
import { callRpc, parseForm, type ActionState } from "@/lib/actions";
import { BRANCH_COOKIE, ORG_COOKIE, getContext } from "@/lib/session";
import { sendWhatsappWelcome } from "@/lib/whatsapp/welcome";

export async function createOrganisation(_: ActionState, formData: FormData): Promise<ActionState> {
  const { data, state } = parseForm(organisationSchema, formData);
  if (!data) return state!;
  const res = await callRpc<string>("create_organisation", {
    p_name: data.name,
    p_branch_name: data.branchName,
    p_branch_code: data.branchCode,
    p_currency_code: data.currency,
    p_timezone: data.timezone,
    p_phone: data.phone,
    p_email: data.email || null,
    p_address: data.address,
  });
  if (res.error) return { ok: false, message: res.error };
  const store = await cookies();
  store.set(ORG_COOKIE, res.data!, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 31536000, secure: process.env.NODE_ENV === "production" });
  store.delete(BRANCH_COOKIE); // a branch of the previous pharmacy must not carry over
  await callRpc("set_default_organisation", { p_org: res.data! });
  // Optional WhatsApp bot registration. Never blocks creating the pharmacy; it can be done later in Settings → WhatsApp.
  const whatsapp = String(formData.get("whatsapp") ?? "").trim();
  if (whatsapp && formData.get("whatsapp_opt_in") === "on") {
    const saved = await callRpc("save_whatsapp_number", { p_org: res.data!, p_phone: whatsapp, p_contact_name: null, p_opt_in: true });
    if (!saved.error) await sendWhatsappWelcome(res.data!).catch(() => undefined);
  }
  redirect("/onboarding");
}

export async function finishOnboarding() {
  const ctx = await getContext();
  if (!ctx?.org) redirect("/onboarding");
  const res = await callRpc("complete_onboarding", { p_org: ctx.org.id });
  if (res.error) return { ok: false, message: res.error };
  redirect("/dashboard");
}
