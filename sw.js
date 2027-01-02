// Works offline: cache-first for static fonts/icons, network-first for app code.
const NAME = "pixelr-60", FILES = ["./", "index.html", "terms.html", "privacy.html", "style.css", "effects.js", "looks.js", "films.js", "prints.js", "presets.js", "packs.js", "build-info.js", "sfx.js", "native.js", "app.js", "mp4.js", "gallery.js", "viewer.js", "videokit.js", "clip.js", "editor.js", "gifmaker.js", "extras.js", "astro.js", "updater.js", "layout.js", "crop.js", "recreate.js", "poses.js", "poselab.js", "wheel.js", "camera.js", "stamp.js", "manifest.webmanifest", "pixelr-180.png", "pixelr-192.png", "pixelr-512.png", "fonts/silkscreen-400-latin.woff2", "fonts/silkscreen-700-latin.woff2", "fonts/chakra-petch-400-latin.woff2", "fonts/chakra-petch-700-latin.woff2"];
self.addEventListener("install", e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== NAME && n !== "pixelr-memes").map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  const u = new URL(e.request.url);
  if (u.origin !== location.origin || u.pathname.startsWith("/_capacitor_")) return;
  if (/\.(woff2|png)$/i.test(u.pathname)) {
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(NAME).then(k => k.put(e.request, c)); } return r; })));
    return;
  }
  e.respondWith(fetch(e.request, { cache: "no-cache" }).then(r => { if (r.ok) { const c = r.clone(); caches.open(NAME).then(k => k.put(e.request, c)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
