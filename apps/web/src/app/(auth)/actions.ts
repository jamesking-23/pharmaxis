"use server";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { passwordSchema, signInSchema, signUpSchema } from "@pharmaxis/core";
import { z } from "zod";
import { getServerSupabase } from "@/lib/supabase/server";
import { parseForm, type ActionState } from "@/lib/actions";
import { SITE_URL } from "@/lib/env";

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
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { ok: false, message: error.message };
  // Revoke other sessions after a password change.
  await supabase.auth.signOut({ scope: "others" });
  return { ok: true, message: "Password updated.", redirectTo: "/dashboard" };
}
