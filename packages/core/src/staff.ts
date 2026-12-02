/**
 * Staff system logins: <name>@STAFF_EMAIL_DOMAIN + a 6-digit PIN.
 * Mirrors app.staff_email_domain(), app.staff_login_email() and app.assert_valid_pin() in
 * supabase/migrations/20261202000014_staff_system_accounts.sql — the database is the authority.
 */
export const STAFF_EMAIL_DOMAIN = "pharmaxis.shop";
export const STAFF_PIN_LENGTH = 6;

/** Web: sign out after this long without activity. */
export const WEB_IDLE_TIMEOUT_MS = 10 * 60 * 60 * 1000;
/** Android staff (PIN) sessions: lock after this long without activity. */
export const MOBILE_STAFF_IDLE_TIMEOUT_MS = 5 * 60 * 1000;

/** Full name, letters and digits only: "Ivan Kayanja" → "ivankayanja", "Émile N'Dour" → "emilendour". */
export function suggestLoginName(fullName: string): string {
  return normaliseLoginName(fullName.replace(/[^\p{L}\p{N}]/gu, "")).replace(/[._-]/g, "").replace(/^[0-9]+/, "").slice(0, 36);
}

export function normaliseLoginName(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/@.*$/, "")
    .replace(/[^a-z0-9._-]/g, "")
    .slice(0, 40);
}

export function loginNameError(name: string): string | null {
  if (name.length < 2) return "Use at least 2 characters.";
  if (!/^[a-z]/.test(name)) return "Start with a letter.";
  if (!/^[a-z][a-z0-9._-]{1,39}$/.test(name)) return "Use letters, digits, dots, dashes or underscores.";
  if (/[._-]{2}/.test(name) || /[._-]$/.test(name)) return "Don't repeat or end with a dot, dash or underscore.";
  return null;
}

export const staffEmail = (name: string) => `${name}@${STAFF_EMAIL_DOMAIN}`;

/** Accepts "tracy" or "tracy@pharmaxis.shop" and returns the full login email (or null). */
export function toStaffEmail(input: string): string | null {
  const v = input.trim().toLowerCase();
  const name = v.includes("@") ? (v.endsWith(`@${STAFF_EMAIL_DOMAIN}`) ? v.slice(0, -STAFF_EMAIL_DOMAIN.length - 1) : null) : v;
  if (name === null || loginNameError(name)) return null;
  return staffEmail(name);
}

export const isStaffEmail = (email: string | null | undefined) => !!email && email.toLowerCase().endsWith(`@${STAFF_EMAIL_DOMAIN}`);

export function pinError(pin: string): string | null {
  if (!/^\d{6}$/.test(pin)) return "The PIN must be exactly 6 digits.";
  if (/^(\d)\1{5}$/.test(pin) || "0123456789012345".includes(pin) || "9876543210987654".includes(pin)) return "Avoid repeated or sequential digits.";
  return null;
}

/** Friendly text for staff-auth login failures. */
export function staffLoginMessage(code: string, until?: string | null, remaining?: number | null): string {
  if (code === "locked") {
    const t = until ? new Date(until).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : null;
    return `Too many wrong PINs. This login is locked${t ? ` until ${t}` : " for 15 minutes"}. An administrator can reset the PIN.`;
  }
  if (code === "suspended") return "This staff login is suspended. Ask your administrator.";
  if (code === "invalid") return remaining != null && remaining <= 2 ? `Incorrect login or PIN. ${remaining} attempt${remaining === 1 ? "" : "s"} left before it locks.` : "Incorrect login or PIN.";
  return "Could not sign in. Check your connection and try again.";
}
