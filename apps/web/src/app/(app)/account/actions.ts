"use server";
import { z } from "zod";
import { done, fail, type ActionState } from "@/lib/actions";
import { requireContext } from "@/lib/session";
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
