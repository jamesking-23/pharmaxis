"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { BRANCH_COOKIE, ORG_COOKIE, getContext } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";

const cookieOpts = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 365 };

export async function selectBranch(branchId: string | null) {
  const ctx = await getContext();
  if (!ctx) redirect("/login");
  const store = await cookies();
  if (branchId && ctx.branches.some((b) => b.id === branchId)) store.set(BRANCH_COOKIE, branchId, cookieOpts);
  else store.delete(BRANCH_COOKIE);
  revalidatePath("/", "layout");
}

export async function selectOrganisation(orgId: string) {
  const ctx = await getContext();
  if (!ctx) redirect("/login");
  if (!ctx.orgs.some((o) => o.id === orgId)) return;
  const store = await cookies();
  store.set(ORG_COOKIE, orgId, cookieOpts);
  store.delete(BRANCH_COOKIE);
  // Remember the choice across devices (the Android app restores it too).
  await (await getServerSupabase()).rpc("set_default_organisation", { p_org: orgId });
  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function signOut() {
  const supabase = await getServerSupabase();
  await supabase.auth.signOut();
  const store = await cookies();
  store.delete(BRANCH_COOKIE);
  store.delete(ORG_COOKIE);
  redirect("/login");
}
