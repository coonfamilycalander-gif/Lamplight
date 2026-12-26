// Lamplight service worker: keeps the page itself available offline.
// Calendar and weather data are cached by the page, not here.
const CACHE = 'lamplight-v66';
const SHELL = ['./', './index.html', './phone.html', './phone-manifest.json', './tips.js', './install.js', './recipes.json', './manifest.json', './icon-192.png', './icon-512.png', './icon-maskable-192.png', './icon-maskable-512.png', './apple-touch-icon.png', './fonts/fonts.css', './fonts/literata.woff2', './fonts/literata-italic.woff2', './fonts/atkinson-400.woff2', './fonts/atkinson-700.woff2', './fonts/atkinson-400-italic.woff2'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);

  // The board's own files: network first so updates arrive, cache when offline.
  if (url.origin === location.origin) {
    e.respondWith(
      // no-cache: always ask GitHub whether the file changed, instead of using a copy up to 10 minutes old.
      fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' })
        .then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; })
        .catch(() => caches.match(e.request, { ignoreSearch: true }))
    );
    return;
  }

  // Fonts: cache first.
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(
      caches.match(e.request).then(hit => hit || fetch(e.request).then(r => {
        const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r;
      }))
    );
  }
});
