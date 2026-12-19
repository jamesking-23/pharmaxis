"use server";
import { z } from "zod";
import { cookies, headers } from "next/headers";
import { isStaffEmail } from "@pharmaxis/core";
import { SITE_URL } from "@/lib/env";
import { callRpc, done, fail, type ActionState } from "@/lib/actions";
import { BRANCH_COOKIE, ORG_COOKIE, requireContext } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";

export async function saveProfile(_: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireContext();
  const p = z.object({ full_name: z.string().trim().min(2).max(120), phone: z.string().trim().max(40).optional() }).safeParse(Object.fromEntries(fd));
  if (!p.success) return fail(p.error.issues[0]!.message);
  const { error } = await (await getServerSupabase()).from("profiles").update({ full_name: p.data.full_name, phone: p.data.phone || null }).eq("id", ctx.user.id);
  return error ? fail(error.message) : done("Profile saved", ["/account"]);
}

export async function signOutOtherSessions(): Promise<ActionState> {
  const { error } = await (await getServerSupabase()).auth.signOut({ scope: "others" });
  return error ? fail(error.message) : done("Signed out of all other sessions");
}

export async function leaveOrganisation(orgId: string): Promise<ActionState> {
  const ctx = await requireContext();
  if (!ctx.orgs.some((o) => o.id === orgId)) return fail("You are not a member of that pharmacy.");
  const res = await callRpc("leave_organisation", { p_org: orgId });
  if (res.error) return fail(res.token === "last_owner_cannot_leave" ? "You are the only owner. Transfer ownership (Staff → member → Transfer ownership) before leaving." : res.error);
  const store = await cookies();
  if (store.get(ORG_COOKIE)?.value === orgId || ctx.org.id === orgId) {
    store.delete(ORG_COOKIE);
    store.delete(BRANCH_COOKIE);
  }
  return done("You have left the pharmacy.", ["/"], { redirectTo: "/dashboard" });
}

const TIMEZONES = ["Africa/Kampala", "Africa/Nairobi", "Africa/Dar_es_Salaam", "Africa/Kigali", "UTC"] as const;

/** Owner changes their sign-in email. Supabase Auth emails a confirmation link; the change applies once confirmed. */
export async function changeEmail(_: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireContext();
  if (!ctx.orgs.some((o) => o.is_owner)) return fail("Only pharmacy owners can change their sign-in email here. Ask an owner to update your details.");
  const email = z.string().trim().toLowerCase().email("Enter a valid email address").max(254).safeParse(fd.get("email"));
  if (!email.success) return fail(email.error.issues[0]!.message);
  const supabase = await getServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return fail("Your session has ended. Sign in again.");
  if (isStaffEmail(user.email ?? "")) return fail("Staff sign-in accounts use a PharmAxis login name, not an email address.");
  if (isStaffEmail(email.data)) return fail("That address belongs to PharmAxis staff logins. Use your own email address.");
  if (email.data === (user.email ?? "").toLowerCase()) return fail("That is already your sign-in email.");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const origin = host ? `${h.get("x-forwarded-proto") ?? "https"}://${host}` : SITE_URL;
  const { error } = await supabase.auth.updateUser({ email: email.data }, { emailRedirectTo: `${origin}/auth/callback?next=/account` });
  if (error) return fail(/already|registered|exists/i.test(error.message) ? "Another account already uses that email address." : /rate|limit/i.test(error.message) ? "Too many emails were sent. Try again in an hour." : error.message);
  return done(`Confirmation sent. Open the link emailed to ${email.data} to finish the change. Until then, keep signing in with your current email.`, ["/account"]);
}

/** Rename / edit a pharmacy's details from My account (owners and administrators with settings.manage; enforced by RLS). */
export async function savePharmacy(orgId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireContext();
  if (!ctx.orgs.some((o) => o.id === orgId)) return fail("You are not a member of that pharmacy.");
  const opt = z.string().trim().max(300).optional().transform((v) => v || null);
  const p = z.object({
    name: z.string().trim().min(2, "Enter the pharmacy name (at least 2 characters)").max(160),
    legal_name: opt, registration_number: opt, tax_identification_number: opt, phone: opt,
    email: z.string().trim().max(254).optional().transform((v) => v || null).refine((v) => !v || z.string().email().safeParse(v).success, "Enter a valid pharmacy email"),
    address: opt, timezone: z.enum(TIMEZONES),
  }).safeParse(Object.fromEntries(fd));
  if (!p.success) return fail(p.error.issues[0]!.message);
  const { data, error } = await (await getServerSupabase()).from("organisations").update(p.data).eq("id", orgId).select("id");
  if (error) return fail(error.message);
  if (!data?.length) return fail("You don't have permission to edit this pharmacy's details.");
  return done("Pharmacy details saved", ["/account", "/settings", "/", "/dashboard"]);
}
