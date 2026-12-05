/*
 * The reception TV's offline copy (components/tv/Display.tsx). Only for pages under /tv (registered with scope /tv).
 * Production's public/tv-sw.js, with the demo's addresses:
 * - The /tv page: from the network when there is one, else the last saved copy (marked x-tv-offline).
 * - Pictures (/tv-slides/…; production /api/tv/img/…?v=…), Next's code, fonts and the logos: kept once fetched
 *   (their addresses change when they do).
 * - The feed: production keeps the last copy here too. In the demo the feed never reaches the network: the pretend
 *   server answers it inside the page, from this browser's storage, so it works offline anyway.
 * - The radio (/tv-radio/…) and everything else: network only.
 */
const CACHE = "northbank-tv-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

async function networkFirst(req, key) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(req);
    if (res.ok) await cache.put(key, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(key);
    if (!hit) throw err;
    const headers = new Headers(hit.headers);
    headers.set("x-tv-offline", "1");
    return new Response(await hit.blob(), { status: 200, headers });
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) await cache.put(req, res.clone());
  return res;
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const p = url.pathname;
  // One saved copy of the page, whatever the screen key (the key isn't stored in the cache's name).
  if (req.mode === "navigate" && p === "/tv") return e.respondWith(networkFirst(req, "/tv"));
  if (p.startsWith("/tv-slides/") || p.startsWith("/_next/static/") || /^\/northbank-[\w-]+\.svg$/.test(p))
    return e.respondWith(cacheFirst(req));
});
