/* PharmAxis service worker — keeps the Point of Sale available without a network.
 *
 * - Navigations: network first (8 s timeout). The POS shell (/pos) is cached on every
 *   successful load; when the network fails, /pos is served from cache and other
 *   pages fall back to /offline.
 * - Next.js static assets (/_next/static, content-hashed): cache first.
 * - API / Supabase requests and all non-GET requests: never cached. Sales made offline
 *   are stored by the POS in IndexedDB, not by this worker.
 */
const VERSION = "pharmaxis-sw-v1";
const SHELL = `${VERSION}-shell`;
const ASSETS = `${VERSION}-assets`;
const PRECACHE = ["/offline", "/manifest.webmanifest", "/icon.svg", "/icon-192.png", "/icon-512.png"];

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

function timeout(ms) {
  return new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), ms));
}

const CACHEABLE_PAGES = ["/pos"];

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Supabase and other APIs: network only.
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth/")) return;

  if (url.pathname.startsWith("/_next/static/") || /\.(?:woff2?|svg|png|ico)$/.test(url.pathname)) {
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
  if (req.mode === "navigate" && !isRsc) {
    const page = CACHEABLE_PAGES.find((p) => url.pathname === p);
    event.respondWith(
      (async () => {
        try {
          const res = await Promise.race([fetch(req), timeout(8000)]);
          // Only cache a real, signed-in POS page (not a redirect to /login).
          if (page && res.ok && !res.redirected) {
            const cache = await caches.open(SHELL);
            await cache.put(page, res.clone());
          }
          return res;
        } catch {
          const cache = await caches.open(SHELL);
          if (page || url.pathname.startsWith("/pos")) {
            const shell = await cache.match("/pos");
            if (shell) return shell;
          }
          return (await cache.match("/offline")) ?? new Response("Offline", { status: 503, headers: { "Content-Type": "text/plain" } });
        }
      })(),
    );
  }
});
