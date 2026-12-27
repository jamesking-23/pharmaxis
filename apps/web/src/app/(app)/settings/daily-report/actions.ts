"use server";
import { parseDbError } from "@pharmaxis/core";
import { callRpc, done, fail, type ActionState } from "@/lib/actions";
import { getServerSupabase } from "@/lib/supabase/server";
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

/** Up to 2 phone numbers that get the one-part SMS summary of the scheduled daily report. */
export async function saveReportSmsPhones(phones: string[]): Promise<ActionState> {
  const ctx = await requirePermission("settings.manage");
  const r = await callRpc("set_daily_report_sms_phones", { p_org: ctx.org.id, p_phones: phones.map((x) => x.trim()).filter(Boolean) });
  if (r.error) return fail(r.error);
  const n = (r.data as string[] | null)?.length ?? 0;
  return done(n ? `SMS summary will go to ${n === 1 ? "1 number" : "2 numbers"}` : "SMS summary turned off", ["/settings/daily-report"]);
}

/** Email a report now: today's so far (no day), or yesterday's full day (day = "yesterday"). */
export async function sendReportNow(day?: "today" | "yesterday"): Promise<ActionState> {
  const ctx = await requirePermission("settings.manage");
  const supabase = await getServerSupabase();
  const body: { send_now: string; date?: string } = { send_now: ctx.org.id };
  if (day === "yesterday") {
    // The pharmacy's own calendar day; the database accepts only today or yesterday.
    const today = new Date().toLocaleDateString("en-CA", { timeZone: ctx.org.timezone });
    const d = new Date(`${today}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - 1);
    body.date = d.toISOString().slice(0, 10);
  }
  const { data, error } = await supabase.functions.invoke<{ status?: string; recipients?: string[]; error?: string }>("daily-reports", { body });
  if (error) {
    // The function answers 400 with the database's reason (permission, too soon, no recipients).
    let reason = "";
    try { reason = ((await (error as { context?: Response }).context?.json()) as { error?: string })?.error ?? ""; } catch { /* not JSON */ }
    if (reason) return fail(parseDbError({ message: reason }).message);
    return fail("The report could not be sent right now. Please try again in a minute.");
  }
  if (data?.status === "sent") return done(`${day === "yesterday" ? "Yesterday\u2019s report" : "Report"} sent to ${(data.recipients ?? []).join(", ")}`, ["/settings/daily-report"]);
  if (data?.status === "queued") return done("Report queued: it will arrive within 15 minutes", ["/settings/daily-report"]);
  if (data?.status === "skipped_no_provider") return fail("No email service is connected on the server, so the report was not emailed.");
  return fail("The email service did not accept the report. See Recent reports below for details.");
}
