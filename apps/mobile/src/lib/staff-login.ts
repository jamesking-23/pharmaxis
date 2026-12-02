import * as SecureStore from "expo-secure-store";
import Constants from "expo-constants";
import { staffLoginMessage } from "@pharmaxis/core";
import { supabase } from "./supabase";

/** The last staff login used on this device, so the next sign-in only needs the PIN. */
const REMEMBER_KEY = "pharmaxis.staffLogin";
const LOCK_REASON_KEY = "pharmaxis.lockReason";

export async function rememberedStaff(): Promise<{ email: string; name: string } | null> {
  try {
    const raw = await SecureStore.getItemAsync(REMEMBER_KEY);
    return raw ? (JSON.parse(raw) as { email: string; name: string }) : null;
  } catch {
    return null;
  }
}
export async function rememberStaff(email: string, name: string) {
  await SecureStore.setItemAsync(REMEMBER_KEY, JSON.stringify({ email, name }));
}
export async function forgetStaff() {
  await SecureStore.deleteItemAsync(REMEMBER_KEY);
}
export async function setLockReason(reason: string | null) {
  if (reason) await SecureStore.setItemAsync(LOCK_REASON_KEY, reason);
  else await SecureStore.deleteItemAsync(LOCK_REASON_KEY);
}
export async function takeLockReason(): Promise<string | null> {
  const r = await SecureStore.getItemAsync(LOCK_REASON_KEY);
  if (r) await SecureStore.deleteItemAsync(LOCK_REASON_KEY);
  return r;
}

const extra = (Constants.expoConfig?.extra ?? {}) as { supabaseUrl?: string; supabasePublishableKey?: string; staffAuthUrl?: string };
const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? extra.supabaseUrl ?? "";
const KEY = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? extra.supabasePublishableKey ?? "";
const STAFF_AUTH_URL = process.env.EXPO_PUBLIC_STAFF_AUTH_URL ?? extra.staffAuthUrl ?? `${SUPABASE_URL}/functions/v1/staff-auth`;

/** Staff PIN sign-in through the staff-auth Edge Function; stores the session in the Keystore. */
export async function signInWithPin(email: string, pin: string): Promise<{ ok: true; name: string } | { ok: false; message: string }> {
  let res: { ok: boolean; code?: string; until?: string | null; remaining?: number | null; session?: { access_token: string; refresh_token: string }; user?: { full_name: string } };
  try {
    const r = await fetch(STAFF_AUTH_URL, { method: "POST", headers: { "content-type": "application/json", apikey: KEY }, body: JSON.stringify({ action: "login", email, pin }) });
    res = await r.json();
  } catch {
    return { ok: false, message: "No connection. Staff sign-in needs the internet." };
  }
  if (!res.ok || !res.session) return { ok: false, message: staffLoginMessage(res.code ?? "error", res.until, res.remaining) };
  const { error } = await supabase.auth.setSession({ access_token: res.session.access_token, refresh_token: res.session.refresh_token });
  if (error) return { ok: false, message: staffLoginMessage("error") };
  const name = res.user?.full_name ?? "";
  await rememberStaff(email, name);
  return { ok: true, name };
}
