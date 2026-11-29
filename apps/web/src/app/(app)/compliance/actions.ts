"use server";
import { z } from "zod";
import { done, fail, type ActionState } from "@/lib/actions";
import { requireContext } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";

export async function addInspection(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireContext();
  const p = z.object({
    branch_id: z.string().uuid(), inspection_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), authority: z.string().trim().min(2), inspector_names: z.string().optional(),
    inspection_type: z.string().default("routine"), outcome: z.enum(["compliant", "minor_findings", "major_findings", "pending"]), findings: z.string().optional(), corrective_actions: z.string().optional(),
    follow_up_date: z.string().optional(),
  }).safeParse(Object.fromEntries(formData));
  if (!p.success) return fail(p.error.issues[0]!.message);
  const supabase = await getServerSupabase();
  const { error } = await supabase.from("inspection_records").insert({ ...p.data, follow_up_date: p.data.follow_up_date || null, org_id: ctx.org.id, created_by: ctx.user.id });
  return error ? fail(error.message) : done("Inspection recorded", ["/compliance/inspections"]);
}

export async function saveRequirement(id: string | null, _: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireContext();
  const p = z.object({ code: z.string().trim().min(2).max(40), title: z.string().trim().min(2), description: z.string().trim().min(2), classification: z.enum(["confirmed_legal", "business_policy", "recommended_practice", "awaiting_verification"]), source_reference: z.string().trim().optional() }).safeParse(Object.fromEntries(formData));
  if (!p.success) return fail(p.error.issues[0]!.message);
  if (p.data.classification === "confirmed_legal" && !p.data.source_reference) return fail("A confirmed legal requirement must cite its authoritative source.");
  const supabase = await getServerSupabase();
  const row = { ...p.data, source_reference: p.data.source_reference || null, verified_by: p.data.classification === "confirmed_legal" ? ctx.user.id : null, verified_at: p.data.classification === "confirmed_legal" ? new Date().toISOString() : null };
  const { error } = id ? await supabase.from("regulatory_requirements").update(row).eq("id", id) : await supabase.from("regulatory_requirements").insert({ ...row, org_id: ctx.org.id });
  return error ? fail(error.message) : done("Requirement saved", ["/compliance/requirements"]);
}
