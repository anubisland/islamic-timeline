// Offline support: precache the app shell, then network-first for same-origin
// GETs (so a deploy is picked up immediately) with the cache as fallback.
// Narration MP3s (~470MB across voices) are not cached: <audio> uses range
// requests, which pass straight to the network. Keep SHELL's ?v= in step with index.html and bump CACHE_NAME on release.
const CACHE_NAME = 'islamic-timeline-v3';
const SHELL = [
  './',
  'index.html',
  'style.css?v=3.6.8',
  'data.js?v=3.6.8',
  'data_imams.js?v=3.6.8',
  'app.js?v=3.6.8',
  'manifest.json',
  'icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.all(SHELL.map((url) => fetch(url).then((res) => {
        // Reject the SPA fallback (index.html served for a missing asset).
        const html = (res.headers.get('content-type') || '').includes('text/html');
        if (!res.ok || (html && url !== './' && url !== 'index.html')) {
          throw new Error('[sw] bad shell entry ' + url);
        }
        return cache.put(url, res);
      }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  // Range requests (audio seeking) return 206, which the Cache API rejects.
  if (req.headers.has('range')) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        // The host's SPA fallback answers missing files with index.html (200);
        // don't store that page under a non-navigation URL like an .mp3.
        const spaFallback = req.mode !== 'navigate' &&
          (res.headers.get('content-type') || '').includes('text/html');
        if (res.status === 200 && !spaFallback) {
          const copy = res.clone();
          event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(req, copy))
            .catch((err) => console.warn('[sw] cache.put failed', req.url, err)));
        }
        return res;
      })
      .catch(async () => {
        const hit = await caches.match(req);
        if (hit) return hit;
        if (req.mode === 'navigate') return (await caches.match('./')) || Response.error();
        return Response.error();
      })
  );
});
