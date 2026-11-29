import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@pharmaxis/core";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/env";

/**
 * Logs failed Data API calls server-side so a broken query never degrades silently
 * into an empty page. Only the method, path, status and error message are logged
 * (no headers, tokens or request bodies).
 */
const loggingFetch: typeof fetch = async (input, init) => {
  const res = await fetch(input, init);
  if (res.status >= 400) {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    if (url.pathname.startsWith("/rest/v1")) {
      const body = await res.clone().text().catch(() => "");
      let message = body;
      try {
        message = (JSON.parse(body) as { message?: string }).message ?? body;
      } catch {}
      // Business-rule rejections from RPCs (e.g. insufficient_stock) are expected outcomes, not faults.
      const expected = url.pathname.startsWith("/rest/v1/rpc/") && /^[a-z_]+(:|$)/.test(message);
      if (!expected) console.error(`[pharmaxis:db-error] ${init?.method ?? "GET"} ${url.pathname} ${res.status} ${message.slice(0, 300)}`);
    }
  }
  return res;
};

/** Per-request client acting as the signed-in user (RLS applies). */
export async function getServerSupabase() {
  const cookieStore = await cookies();
  return createServerClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    global: { fetch: loggingFetch },
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          for (const { name, value, options } of toSet) cookieStore.set(name, value, options);
        } catch {
          // Called from a Server Component: the proxy refreshes the session instead.
        }
      },
    },
  });
}

/**
 * Privileged client. ONLY for Auth admin operations that have no user-level API
 * (sending invitation emails). Never used for data access.
 */
export function getAdminAuthClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) return null;
  return createClient(SUPABASE_URL, key, { auth: { persistSession: false, autoRefreshToken: false } }).auth.admin;
}
