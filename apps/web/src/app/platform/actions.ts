"use server";
import { callRpc, done, fail, type ActionState } from "@/lib/actions";
import { requirePlatformAdmin } from "@/lib/platform";

const PERIODS = ["1m", "2m", "3m", "6m", "12m", "custom", "lifetime"] as const;

/** A YYYY-MM-DD date as the end of that day in Kampala (UTC+3, no daylight saving). */
function endOfDay(date: string): string | null {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T23:59:59+03:00` : null;
}

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function grantAccess(orgId: string, _: ActionState, f: FormData): Promise<ActionState> {
  await requirePlatformAdmin();
  const period = text(f, "period") as (typeof PERIODS)[number];
  if (!PERIODS.includes(period)) return { ok: false, message: "Choose how long to grant.", fieldErrors: { period: "Choose a period" } };
  const until = period === "custom" ? endOfDay(text(f, "until")) : null;
  if (period === "custom" && !until) return { ok: false, message: "Choose the end date.", fieldErrors: { until: "Choose a date" } };
  const amountRaw = text(f, "amount").replace(/,/g, "");
  const amount = amountRaw === "" ? 0 : Number(amountRaw);
  if (!Number.isFinite(amount) || amount < 0) return { ok: false, message: "Enter the amount received (0 for a free grant).", fieldErrors: { amount: "Enter 0 or more" } };
  const { error } = await callRpc("platform_grant_access", {
    p_org: orgId,
    p_period: period,
    p_until: until,
    p_amount: amount,
    p_reference: text(f, "reference") || null,
    p_note: text(f, "note") || null,
  });
  if (error) return fail(error);
  return done(period === "lifetime" ? "Lifetime access granted" : "Access granted", ["/platform", `/platform/${orgId}`]);
}

export async function extendTrial(orgId: string, _: ActionState, f: FormData): Promise<ActionState> {
  await requirePlatformAdmin();
  const until = endOfDay(text(f, "until"));
  if (!until) return { ok: false, message: "Choose the new trial end date.", fieldErrors: { until: "Choose a date" } };
  const { error } = await callRpc("platform_extend_trial", { p_org: orgId, p_until: until, p_note: text(f, "note") || null });
  return error ? fail(error) : done("Trial extended", ["/platform", `/platform/${orgId}`]);
}

export async function suspendPharmacy(orgId: string, reason: string): Promise<ActionState> {
  await requirePlatformAdmin();
  const { error } = await callRpc("platform_suspend", { p_org: orgId, p_reason: reason });
  return error ? fail(error) : done("Account put on hold", ["/platform", `/platform/${orgId}`]);
}

export async function reinstatePharmacy(orgId: string, note: string): Promise<ActionState> {
  await requirePlatformAdmin();
  const { error } = await callRpc("platform_reinstate", { p_org: orgId, p_note: note || null });
  return error ? fail(error) : done("Hold lifted", ["/platform", `/platform/${orgId}`]);
}

export async function saveSettings(_: ActionState, f: FormData): Promise<ActionState> {
  await requirePlatformAdmin();
  const trialDays = Number(text(f, "trial_days"));
  const grace = Number(text(f, "offline_grace_hours"));
  if (!Number.isInteger(trialDays) || trialDays < 1 || trialDays > 365) return { ok: false, message: "Trial length must be 1 to 365 days.", fieldErrors: { trial_days: "1 to 365 days" } };
  if (!Number.isInteger(grace) || grace < 0 || grace > 336) return { ok: false, message: "Offline grace must be 0 to 336 hours.", fieldErrors: { offline_grace_hours: "0 to 336 hours" } };
  const { error } = await callRpc("platform_update_settings", { p_trial_days: trialDays, p_offline_grace_hours: grace, p_payment_instructions: text(f, "payment_instructions") });
  return error ? fail(error) : done("Settings saved", ["/platform/settings"]);
}
