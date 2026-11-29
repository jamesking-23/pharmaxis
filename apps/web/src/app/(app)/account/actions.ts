"use server";
import { z } from "zod";
import { cookies } from "next/headers";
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
