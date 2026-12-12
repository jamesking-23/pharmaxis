/* PharmAxis service worker — keeps the web app readable without a network.
 *
 * - Navigations: network first (8 s timeout). Every successful signed-in page load is saved
 *   (the newest PAGE_LIMIT pages). Offline, the saved copy of that exact URL is served, then
 *   the same page without its query, and only then /offline. Pages are read-only copies;
 *   the POS keeps its own offline sale queue in IndexedDB.
 * - Client-side navigations whose data request fails fall back to a full navigation, which
 *   this worker answers from the saved pages.
 * - Next.js static assets (/_next/static, content-hashed), fonts and images: cache first.
 * - API, auth and all non-GET requests: never cached.
 * - Warm-up: the signed-in app posts { type: "warm-pages", urls } with the pages in the person's menu;
 *   each is fetched (one at a time, with the person's cookies) and saved with the scripts and
 *   styles it references, so menu pages open offline even if they were never visited here.
 * - Saved pages are per user and per pharmacy: they are deleted on sign-out (a navigation that
 *   lands on /login) and when the page posts { type: "clear-pages" } (pharmacy switch).
 */
const VERSION = "pharmaxis-sw-v3";
const SHELL = `${VERSION}-shell`;
const ASSETS = `${VERSION}-assets`;
const PAGES = `${VERSION}-pages`;
const PAGE_LIMIT = 150;
const PRECACHE = ["/offline", "/manifest.webmanifest", "/icon.svg", "/icon-192.png", "/icon-512.png"];
// Public or one-off pages that must never be served from a saved copy.
const NEVER_SAVE = ["/login", "/signup", "/forgot-password", "/reset-password", "/offline", "/auth", "/onboarding", "/legal"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((c) => Promise.allSettled(PRECACHE.map((u) => c.add(new Request(u, { cache: "reload" })))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "clear-pages") event.waitUntil(caches.delete(PAGES));
  if (event.data && event.data.type === "warm-pages" && Array.isArray(event.data.urls)) event.waitUntil(warmPages(event.data.urls));
});

let warming = false;
async function warmPages(urls) {
  if (warming) return;
  warming = true;
  try {
    const assets = await caches.open(ASSETS);
    for (const raw of urls.slice(0, 80)) {
      const url = new URL(raw, self.location.origin);
      if (url.origin !== self.location.origin || !isSavable(url.pathname)) continue;
      let res;
      try {
        res = await Promise.race([fetch(url.href, { credentials: "same-origin", cache: "no-store" }), timeout(15000)]);
      } catch {
        break; // offline or very slow: stop, try again next time
      }
      const landed = new URL(res.url || url.href);
      if (landed.pathname === "/login") { await caches.delete(PAGES); break; } // signed out meanwhile
      if (!res.ok || res.redirected || !(res.headers.get("Content-Type") || "").includes("text/html")) continue;
      const html = await res.clone().text();
      await savePage(url.href, res);
      // Scripts, styles and fonts the page needs (content-hashed, so safe to keep).
      const refs = [...new Set(html.match(/\/_next\/static\/[^"'\s)\\]+/g) ?? [])];
      for (const ref of refs) {
        const req = new Request(new URL(ref, self.location.origin).href);
        if (await assets.match(req)) continue;
        try {
          const a = await fetch(req);
          if (a.ok) await assets.put(req, a);
        } catch {
          /* skip this asset */
        }
      }
    }
  } finally {
    warming = false;
  }
}

function timeout(ms) {
  return new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), ms));
}

const isSavable = (path) => path !== "/" && !NEVER_SAVE.some((p) => path === p || path.startsWith(`${p}/`));

async function savePage(url, res) {
  const cache = await caches.open(PAGES);
  await cache.put(url, res);
  const keys = await cache.keys();
  // Cache keys are kept in insertion order; drop the oldest beyond the limit.
  for (const k of keys.slice(0, Math.max(0, keys.length - PAGE_LIMIT))) await cache.delete(k);
}

async function savedPage(url) {
  const cache = await caches.open(PAGES);
  const exact = await cache.match(url.href);
  if (exact) return exact;
  const bare = await cache.match(url.origin + url.pathname, { ignoreSearch: true });
  if (bare) return bare;
  // Legacy POS shell from v1 and any other page under the same section (e.g. /inventory/abc → /inventory).
  const section = `/${url.pathname.split("/")[1]}`;
  return (await cache.match(url.origin + section, { ignoreSearch: true })) ?? null;
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Supabase and other APIs: network only.
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth/")) return;

  if (url.pathname.startsWith("/_next/static/") || /\.(?:woff2?|svg|png|ico|webp|jpg)$/.test(url.pathname)) {
    event.respondWith(
      caches.open(ASSETS).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      }),
    );
    return;
  }

  const isRsc = req.headers.get("RSC") === "1" || url.searchParams.has("_rsc");
  if (req.mode !== "navigate" || isRsc) return;

  event.respondWith(
    (async () => {
      try {
        const res = await Promise.race([fetch(req), timeout(8000)]);
        const landed = new URL(res.url || req.url);
        if (landed.pathname === "/login") {
          // Signed out (or session expired): saved pages belong to the previous user.
          await caches.delete(PAGES);
        } else if (res.ok && !res.redirected && isSavable(url.pathname) && (res.headers.get("Content-Type") || "").includes("text/html")) {
          await savePage(url.href, res.clone());
        }
        return res;
      } catch {
        if (isSavable(url.pathname)) {
          const saved = await savedPage(url);
          if (saved) return saved;
        }
        const shell = await caches.open(SHELL);
        return (await shell.match("/offline")) ?? new Response("Offline", { status: 503, headers: { "Content-Type": "text/plain" } });
      }
    })(),
  );
});
