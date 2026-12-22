// Lets the app open with no signal: use the network when it answers quickly, otherwise the saved copy.
const CACHE = "run-1", FILES = ["./", "track.js", "manifest.webmanifest", "icon.png"];
self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES))); });
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE), saved = await cache.match(e.request, { ignoreSearch: true });
    const fresh = fetch(e.request).then((r) => { if (r.ok) cache.put(e.request, r.clone()); return r; });
    if (!saved) return fresh;
    const slow = new Promise((r) => setTimeout(r, 2000, saved));
    return Promise.race([fresh.catch(() => saved), slow]);
  })());
});
