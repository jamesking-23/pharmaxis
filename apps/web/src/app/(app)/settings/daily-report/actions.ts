"use server";
import { callRpc, done, fail, type ActionState } from "@/lib/actions";
import { requirePermission } from "@/lib/session";

export type DayHours = { weekday: number; is_closed: boolean; opens_at: string; closes_at: string };

export async function saveBranchHours(branchId: string, hours: DayHours[]): Promise<ActionState> {
  await requirePermission("settings.manage");
  for (const h of hours) if (!h.is_closed && (!h.opens_at || !h.closes_at || h.closes_at <= h.opens_at)) return fail("Each open day needs an opening time before its closing time.");
  const r = await callRpc("set_branch_hours", { p_branch: branchId, p_hours: hours });
  return r.error ? fail(r.error) : done("Business hours saved", ["/settings/daily-report"]);
}

export async function saveReportSettings(enabled: boolean, recipients: string, delay: number): Promise<ActionState> {
  const ctx = await requirePermission("settings.manage");
  const list = recipients.split(/[,;\s]+/).map((x) => x.trim()).filter(Boolean);
  const r = await callRpc("set_daily_report_settings", { p_org: ctx.org.id, p_enabled: enabled, p_recipients: list, p_delay_minutes: delay });
  if (r.error) return fail(r.token === "recipients_required" ? "Add at least one recipient email to turn the daily report on." : r.error);
  return done(enabled ? "Daily report turned on" : "Daily report turned off", ["/settings/daily-report"]);
}
