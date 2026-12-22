// Rookberry Offline-First Field Service Worker (v2)
// Network-only for live API / hosted quotes; Stale-While-Revalidate for static bundles & fonts;
// Network-first with offline cache fallback for HTML workspaces and calculators.

const STATIC_CACHE = "rookberry-static-v2";
const PAGES_CACHE = "rookberry-pages-v1";
const ACTIVE_CACHES = new Set([STATIC_CACHE, PAGES_CACHE]);
const MAX_STATIC_ENTRIES = 120;

async function trimCache(cacheName, maxEntries) {
  try {
    const cache = await caches.open(cacheName);
    const keys = await cache.keys();
    if (keys.length <= maxEntries) return;
    const excess = keys.length - maxEntries;
    await Promise.all(keys.slice(0, excess).map((req) => cache.delete(req)));
  } catch {
    // Non-fatal cache eviction failure
  }
}

const PRECACHE_URLS = [
  "/",
  "/projects",
  "/planners/room-takeoff",
  "/manifest.webmanifest",
  "/favicon.svg",
  "/icon-192.png",
  "/brand/rookberry-mark-128.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => undefined))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => !ACTIVE_CACHES.has(k)).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Dynamic APIs, hosted client quote links, and Cloudflare internals are always network-only.
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/q/") ||
    url.pathname.startsWith("/cdn-cgi/")
  ) {
    return;
  }

  // Immutable assets, self-hosted fonts, brand PNGs, and PWA metadata: stale-while-revalidate.
  const isStaticAsset =
    url.pathname.startsWith("/_astro/") ||
    url.pathname.startsWith("/fonts/") ||
    url.pathname.startsWith("/brand/") ||
    url.pathname === "/manifest.webmanifest" ||
    url.pathname === "/icon-192.png" ||
    url.pathname === "/icon-512.png" ||
    url.pathname === "/favicon.svg";

  if (isStaticAsset) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((res) => {
            if (res && res.ok) {
              cache
                .put(request, res.clone())
                .then(() => trimCache(STATIC_CACHE, MAX_STATIC_ENTRIES))
                .catch(() => undefined);
            }
            return res;
          })
          .catch(() => null);
        if (cached) {
          event.waitUntil(networkPromise);
          return cached;
        }
        const net = await networkPromise;
        return net || new Response("", { status: 504, statusText: "Offline" });
      }),
    );
    return;
  }

  // HTML navigations and document pages: network-first with cached fallback.
  const acceptsHtml = (request.headers.get("accept") || "").includes("text/html");
  if (request.mode === "navigate" || acceptsHtml) {
    event.respondWith(
      caches.open(PAGES_CACHE).then(async (cache) => {
        try {
          const response = await fetch(request);
          if (response && response.ok && response.type === "basic") {
            cache.put(request, response.clone()).catch(() => undefined);
          }
          return response;
        } catch {
          const exact = await cache.match(request);
          if (exact) return exact;
          const projectsShell = await caches.match("/projects");
          if (projectsShell) return projectsShell;
          const homeShell = await caches.match("/");
          if (homeShell) return homeShell;
          return new Response(
            `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Rookberry — Offline</title><style>body{font-family:system-ui,-apple-system,sans-serif;background:#f8f7f3;color:#111;margin:0;padding:32px;line-height:1.5}.card{max-width:520px;margin:40px auto;background:#fff;border:1px solid #d7d3ca;border-radius:12px;padding:24px}h1{margin:0 0 8px;font-size:20px}p{margin:0 0 14px;color:#555}a{display:inline-block;padding:8px 14px;background:#b45309;color:#fff;text-decoration:none;border-radius:8px;font-weight:600;font-size:14px}</style></head><body><div class="card"><h1>You are offline</h1><p>Previously opened Rookberry calculators and your local IndexedDB Project BOM remain available on this device.</p><a href="/projects">Open Local Projects</a></div></body></html>`,
            {
              status: 503,
              statusText: "Offline",
              headers: { "Content-Type": "text/html; charset=utf-8" },
            },
          );
        }
      }),
    );
  }
});
