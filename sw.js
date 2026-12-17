// 電波なしで動かすための Service Worker。VERSION を変えるとキャッシュを入れ直す。
const VERSION = 'v1';
const CACHE = `dream-star-map-${VERSION}`;

const ASSETS = [
  './index.html',
  './style.css',
  './manifest.webmanifest',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './fonts/CormorantGaramond-SemiBold.woff2',
  './js/app.js',
  './js/backup.js',
  './js/model.js',
  './js/photo.js',
  './js/reminders.js',
  './js/sky.js',
  './js/store.js',
  './js/data/constellations.js',
  './js/ui/draw.js',
  './js/ui/dream.js',
  './js/ui/home.js',
  './js/ui/passport.js',
  './js/ui/review.js',
  './js/ui/setup.js',
  './js/ui/write.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((k) => k.startsWith('dream-star-map-') && k !== CACHE)
          .map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req).catch(() => {
        if (req.mode === 'navigate') {
          return caches.match('./index.html');
        }
        throw new Error('offline');
      });
    })
  );
});
