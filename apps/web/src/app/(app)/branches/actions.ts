"use server";
import { branchSchema } from "@pharmaxis/core";
import { done, fail, parseForm, type ActionState } from "@/lib/actions";
import { requireContext } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";

export async function saveBranch(id: string | null, _: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireContext();
  const { data, state } = parseForm(branchSchema, formData);
  if (!data) return state!;
  if (!id && !ctx.org.is_owner) return fail("Only the pharmacy owner can add a branch.");
  const supabase = await getServerSupabase();
  const { error } = id ? await supabase.from("branches").update(data).eq("id", id) : await supabase.from("branches").insert({ ...data, org_id: ctx.org.id });
  if (error) return fail(error.code === "23505" ? "That branch code is already used." : error.message);
  return done(id ? "Branch updated" : "Branch created", ["/branches"]);
}

export async function setBranchStatus(id: string, active: boolean): Promise<ActionState> {
  const supabase = await getServerSupabase();
  const { error } = await supabase.from("branches").update({ status: active ? "active" : "inactive" }).eq("id", id);
  return error ? fail(error.message) : done(active ? "Branch reactivated" : "Branch deactivated", ["/branches"]);
}
