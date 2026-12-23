// Clock It service worker — offline app shell
const CACHE = 'clockit-v1.5.2';
const SHELL = ['./', 'index.html', 'styles.css', 'app.js', 'manifest.webmanifest', 'icons/favicon.png', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname === 'generativelanguage.googleapis.com') return; // never cache Gemini

  // Fonts: cache after first load
  if (url.hostname.endsWith('fonts.googleapis.com') || url.hostname.endsWith('fonts.gstatic.com')) {
    e.respondWith(
      caches.open(CACHE).then(async (c) => {
        const hit = await c.match(req);
        if (hit) return hit;
        try { const res = await fetch(req); c.put(req, res.clone()); return res; } catch { return hit || Response.error(); }
      })
    );
    return;
  }

  if (url.origin !== location.origin) return;

  // App files: network first (so updates show up), cache fallback when offline
  // App files: network first (so updates show up). If the network fails OR the site returns an
  // error page (404/500 — e.g. GitHub Pages switched off), fall back to the saved offline copy.
  const offline = (res) => caches.match(req, { ignoreSearch: true }).then((r) => r || (req.mode === 'navigate' ? caches.match('index.html') : null)).then((r) => r || res || Response.error());
  e.respondWith(
    fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }) // always check GitHub for the newest file
      .then((res) => {
        if (!res.ok) return offline(res);
        const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); return res;
      })
      .catch(() => offline())
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((cs) => (cs[0] ? cs[0].focus() : self.clients.openWindow('./'))));
});
