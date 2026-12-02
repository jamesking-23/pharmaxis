import "server-only";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/env";

/** URL of the staff-auth Edge Function (override for local testing with STAFF_AUTH_URL). */
const STAFF_AUTH_URL = process.env.STAFF_AUTH_URL ?? `${SUPABASE_URL}/functions/v1/staff-auth`;

export async function staffAuth<T>(body: Record<string, unknown>, accessToken?: string): Promise<T | null> {
  try {
    const res = await fetch(STAFF_AUTH_URL, {
      method: "POST",
      cache: "no-store",
      headers: { "content-type": "application/json", apikey: SUPABASE_PUBLISHABLE_KEY, ...(accessToken ? { authorization: `Bearer ${accessToken}` } : {}) },
      body: JSON.stringify(body),
    });
    return (await res.json()) as T;
  } catch {
    return null;
  }
}
