// Works offline: use the network when there is one, otherwise the last saved copy.
const NAME = "pixelr-5", FILES = ["./", "index.html", "style.css", "effects.js", "looks.js", "films.js", "packs.js", "app.js", "mp4.js", "gallery.js", "camera.js", "manifest.webmanifest", "pixelr-180.png", "pixelr-192.png", "pixelr-512.png"];
self.addEventListener("install", e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== NAME).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => { if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(NAME).then(k => k.put(e.request, c)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }))); });
