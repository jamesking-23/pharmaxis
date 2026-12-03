import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { WEB_IDLE_TIMEOUT_MS } from "@pharmaxis/core";

/** Last-activity time (ms). Signed-in sessions end after WEB_IDLE_TIMEOUT_MS (10 h) without activity. */
const LAST_SEEN = "px_last_seen";

// /webhook and /api/whatsapp authenticate themselves (Meta signature / Supabase session in the handler).
const PUBLIC_PATHS = ["/login", "/signup", "/forgot-password", "/auth", "/offline", "/legal", "/webhook", "/api/whatsapp"];

/**
 * Refreshes the Supabase session cookie and performs an optimistic redirect for
 * signed-out users. Authorisation is enforced by the database (RLS + RPC checks),
 * never by this proxy.
 */
export async function proxy(request: NextRequest) {
  // Meta's webhook carries no session cookie: skip the session refresh entirely.
  if (request.nextUrl.pathname === "/webhook") return NextResponse.next();
  let response = NextResponse.next({ request });
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet) => {
        for (const { name, value } of toSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of toSet) response.cookies.set(name, value, options);
      },
    },
  });

  let userId: string | null = null;
  try {
    const { data } = await supabase.auth.getClaims();
    userId = (data?.claims?.sub as string | undefined) ?? null;
  } catch {
    // Auth unreachable (offline server): let the page decide; the POS works from local data.
    return response;
  }

  const path = request.nextUrl.pathname;
  if (userId) {
    const now = Date.now();
    const last = Number(request.cookies.get(LAST_SEEN)?.value ?? 0);
    if (last > 0 && now - last > WEB_IDLE_TIMEOUT_MS) {
      await supabase.auth.signOut({ scope: "local" }); // clears the auth cookies on `response`
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.search = "";
      url.searchParams.set("expired", "1");
      if (!path.startsWith("/login")) url.searchParams.set("next", path);
      const redirect = NextResponse.redirect(url);
      for (const c of response.cookies.getAll()) redirect.cookies.set(c);
      redirect.cookies.delete(LAST_SEEN);
      return redirect;
    }
    if (now - last > 60_000) {
      response.cookies.set(LAST_SEEN, String(now), { httpOnly: true, sameSite: "lax", secure: request.nextUrl.protocol === "https:", path: "/", maxAge: 60 * 60 * 24 * 30 });
    }
  }
  const isPublic = path === "/" || PUBLIC_PATHS.some((p) => path === p || path.startsWith(`${p}/`));
  if (!userId && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", path);
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.webmanifest|icon.*|.*\\.(?:svg|png|jpg|jpeg|webp|ico|txt)$).*)"],
};
