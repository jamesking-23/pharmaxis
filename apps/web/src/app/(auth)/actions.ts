"use server";
import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { isStaffEmail, passwordSchema, signInSchema, signUpSchema, staffLoginMessage, STAFF_EMAIL_DOMAIN, toStaffEmail } from "@pharmaxis/core";
import { staffAuth } from "@/lib/staff-auth";
import { z } from "zod";
import { getServerSupabase } from "@/lib/supabase/server";
import { parseForm, type ActionState } from "@/lib/actions";
import { SITE_URL } from "@/lib/env";

const STAFF_LOGIN_COOKIE = "px_staff_login"; // also read in login/page.tsx

function safeNext(next: string | null | undefined) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
}

async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "http";
  return host ? `${proto}://${host}` : SITE_URL;
}

export async function signIn(_: ActionState, formData: FormData): Promise<ActionState> {
  const { data, state } = parseForm(signInSchema, formData);
  if (!data) return state!;
  if (isStaffEmail(data.email)) {
    const msg = `${STAFF_EMAIL_DOMAIN} logins use a PIN. Choose “Login as staff”.`;
    return { ok: false, message: msg, fieldErrors: { email: msg } };
  }
  const supabase = await getServerSupabase();
  const { error } = await supabase.auth.signInWithPassword({ email: data.email, password: data.password });
  if (error) {
    const msg = error.message === "Email not confirmed"
      ? "Please confirm your email address first — check your inbox."
      : /rate limit|too many/i.test(error.message)
        ? "Too many sign-in attempts. Please wait a few minutes and try again."
        : "Incorrect email or password.";
    return { ok: false, message: msg, fieldErrors: { password: msg } };
  }
  await supabase.rpc("accept_pending_invitations");
  redirect(safeNext(formData.get("next") as string));
}

function friendlyAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("already registered") || m.includes("already exists")) return "An account with this email already exists. Sign in instead, or reset your password.";
  if (m.includes("weak") || m.includes("pwned") || m.includes("leaked") || m.includes("compromised"))
    return "This password is too weak or has appeared in a known data breach. Please choose a different one.";
  if (m.includes("rate limit") || m.includes("too many")) return "Too many attempts. Please wait a few minutes and try again.";
  if (m.includes("password")) return message;
  return "We couldn't create your account. Please try again.";
}

export async function signUp(_: ActionState, formData: FormData): Promise<ActionState> {
  const { data, state } = parseForm(signUpSchema, formData);
  const confirm = formData.get("confirmPassword");
  if (!data) {
    if (state?.fieldErrors?.password) state.message = "Your password doesn't meet the requirements. Your other details have been kept.";
    return state!;
  }
  if (confirm !== null && confirm !== data.password) {
    return { ok: false, message: "The passwords don't match.", fieldErrors: { confirmPassword: "Passwords do not match" } };
  }
  if (isStaffEmail(data.email)) return { ok: false, message: `${STAFF_EMAIL_DOMAIN} addresses are reserved for staff logins created by an administrator.`, fieldErrors: { email: "Use your own email address" } };
  const supabase = await getServerSupabase();
  const { data: res, error } = await supabase.auth.signUp({
    email: data.email,
    password: data.password,
    options: { data: { full_name: data.fullName }, emailRedirectTo: `${await origin()}/auth/callback?next=/onboarding` },
  });
  if (error) return { ok: false, message: friendlyAuthError(error.message), fieldErrors: /password/i.test(error.message) ? { password: friendlyAuthError(error.message) } : undefined };
  if (!res.session) {
    return { ok: true, message: "Check your email to confirm your account, then sign in." };
  }
  await supabase.rpc("accept_pending_invitations");
  redirect("/onboarding");
}

export async function requestPasswordReset(_: ActionState, formData: FormData): Promise<ActionState> {
  const email = z.string().trim().toLowerCase().email().safeParse(formData.get("email"));
  if (!email.success) return { ok: false, fieldErrors: { email: "Enter a valid email address" } };
  // Staff logins have no mailbox: their PIN is reset by an administrator, never by email.
  if (isStaffEmail(email.data)) return { ok: false, message: `Staff logins (${STAFF_EMAIL_DOMAIN}) don't use passwords. Ask your administrator to reset your PIN.` };
  const supabase = await getServerSupabase();
  await supabase.auth.resetPasswordForEmail(email.data, { redirectTo: `${await origin()}/auth/callback?next=/reset-password` });
  // Same response whether or not the account exists (prevents account enumeration).
  return { ok: true, message: "If an account exists for that email, a reset link is on its way." };
}

export async function updatePassword(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z
    .object({ password: passwordSchema, confirm: z.string() })
    .refine((v) => v.password === v.confirm, { message: "Passwords do not match", path: ["confirm"] })
    .safeParse({ password: formData.get("password"), confirm: formData.get("confirm") });
  if (!parsed.success) {
    const fe: Record<string, string> = {};
    for (const i of parsed.error.issues) fe[i.path.join(".")] ??= i.message;
    return { ok: false, fieldErrors: fe };
  }
  const supabase = await getServerSupabase();
  const { data: who } = await supabase.auth.getUser();
  if (who.user && (who.user.app_metadata?.system_account === true || isStaffEmail(who.user.email ?? ""))) {
    return { ok: false, message: "Staff logins use a PIN, not a password. Only the pharmacy owner can change your PIN." };
  }
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { ok: false, message: error.message };
  // Revoke other sessions after a password change.
  await supabase.auth.signOut({ scope: "others" });
  return { ok: true, message: "Password updated.", redirectTo: "/dashboard" };
}

/** Staff login: <name>@pharmaxis.shop (or just <name>) + 6-digit PIN, verified by the staff-auth function. */
export async function signInStaff(_: ActionState, formData: FormData): Promise<ActionState> {
  const login = String(formData.get("login") ?? "");
  const pin = String(formData.get("pin") ?? "");
  const email = toStaffEmail(login);
  if (!email) return { ok: false, message: `Enter your staff login, e.g. tracy@${STAFF_EMAIL_DOMAIN}.`, fieldErrors: { login: "Check your staff login" } };
  if (!/^\d{6}$/.test(pin)) return { ok: false, message: "Enter your 6-digit PIN.", fieldErrors: { pin: "6 digits" } };
  const r = await staffAuth<{ ok: boolean; code?: string; until?: string | null; remaining?: number | null; session?: { access_token: string; refresh_token: string } }>({ action: "login", email, pin });
  if (!r?.ok || !r.session) {
    const msg = staffLoginMessage(r?.code ?? "error", r?.until, r?.remaining);
    return { ok: false, message: msg, fieldErrors: { pin: msg } };
  }
  const supabase = await getServerSupabase();
  const { error } = await supabase.auth.setSession({ access_token: r.session.access_token, refresh_token: r.session.refresh_token });
  if (error) return { ok: false, message: staffLoginMessage("error") };
  // Remember the login name on this browser so next time only the PIN is needed.
  (await cookies()).set(STAFF_LOGIN_COOKIE, email.split("@")[0]!, { httpOnly: true, sameSite: "lax", secure: (await origin()).startsWith("https:"), path: "/", maxAge: 60 * 60 * 24 * 180 });
  redirect(safeNext(formData.get("next") as string));
}

export async function forgetStaffLogin(): Promise<void> {
  (await cookies()).delete(STAFF_LOGIN_COOKIE);
}
