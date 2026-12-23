/**
 * Pharmacy access (subscription) as returned by the `my_org_access` RPC, and the banner each
 * state shows on web and Android. The database enforces access; this only explains it.
 */
export type AccessState = "trial" | "active" | "pending_payment" | "suspended";

export interface OrgAccess {
  access_status: "trial" | "active" | "suspended";
  state: AccessState;
  trial_ends_at: string | null;
  paid_until: string | null;
  ends_at: string | null;
  lifetime: boolean;
  can_write: boolean;
  suspended_reason: string | null;
  /** Only returned to owners. */
  payment_instructions: string | null;
}

export interface AccessBanner {
  tone: "info" | "warning" | "danger";
  title: string;
  body: string;
  /** Shown to owners only (null for everyone else). */
  payment: string | null;
  /** True when selling and changes are blocked. */
  blocked: boolean;
  /** A quiet one-line notice (a trial with more than a week left), not a reminder. */
  compact?: boolean;
}

/** Days before the end when the reminder appears. */
export const ACCESS_REMINDER_DAYS = 7;

function formatDay(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone }).format(new Date(iso));
}

/** Whole days left, rounded up (a trial ending in 3 hours has 1 day left). */
export function accessDaysLeft(endsAt: string, now: Date = new Date()): number {
  return Math.max(0, Math.ceil((new Date(endsAt).getTime() - now.getTime()) / 86_400_000));
}

export function accessBanner(access: OrgAccess | null | undefined, timeZone = "Africa/Kampala", now: Date = new Date()): AccessBanner | null {
  if (!access) return null;
  const payment = access.payment_instructions?.trim() || null;
  const safe = "Your records are safe, and you can still view and export them.";
  switch (access.state) {
    case "suspended":
      return { tone: "danger", blocked: true, payment: null, title: "This account is on hold", body: `${safe} Selling and changes are paused. Contact PharmAxis support.` };
    case "pending_payment":
      return {
        tone: "danger",
        blocked: true,
        payment,
        title: access.access_status === "trial" ? "Your free trial has ended" : "Your subscription has ended",
        body: `${safe} Pay to continue selling.`,
      };
    case "trial":
    case "active": {
      if (access.lifetime || !access.ends_at) return null;
      const days = accessDaysLeft(access.ends_at, now);
      const left = days <= 1 ? "1 day" : `${days} days`;
      const on = formatDay(access.ends_at, timeZone);
      // A trial is always marked, so a new pharmacy knows it is on one; the payment reminder waits for the last week.
      if (days > ACCESS_REMINDER_DAYS) {
        return access.state === "trial"
          ? { tone: "info", blocked: false, payment: null, compact: true, title: `Free trial: ${left} left`, body: `Your free trial ends on ${on}.` }
          : null;
      }
      return access.state === "trial"
        ? { tone: "info", blocked: false, payment, title: `Free trial: ${left} left`, body: `Pay before ${on} to keep selling.` }
        : { tone: "warning", blocked: false, payment, title: `Subscription ends on ${on}`, body: `Pay before then to keep selling (${left} left).` };
    }
    default:
      return null;
  }
}
