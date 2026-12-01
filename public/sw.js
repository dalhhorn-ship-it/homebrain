// Minimal service worker: caches the static app shell so the app opens offline. It never touches /api, /auth or /health.
const CACHE = "hc-shell-v3";
const SHELL = ["/", "/theme-init.js", "/tokens.css", "/app.css", "/board.css", "/manifest.webmanifest", "/icon.svg", "/build/ui/main.js"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth/") || url.pathname === "/health") return;
  if (url.pathname === "/wall" || url.pathname === "/wall.html" || url.pathname === "/wall.js" || url.pathname === "/wall.css") return; // wall page: never use the app-shell fallback
  // Network first, fall back to the cached copy; refresh the cache on success.
  e.respondWith(
    fetch(e.request).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request).then((hit) => hit || (e.request.mode === "navigate" ? caches.match("/") : Response.error()))),
  );
});
