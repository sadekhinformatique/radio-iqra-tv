/* RADIO IQRA TV - service worker
   Network-first pour les pages et les données, afin que les utilisateurs
   reçoivent toujours la dernière version publiée (et le bon logo).
   Bump CACHE_VERSION à chaque mise à jour du shell de l'application. */

const CACHE_VERSION = 'iqra-tv-v1';
const SHELL = [
  '/',
  '/index.html',
  '/manifest.json',
  '/logo.png',
  '/icon-192.png',
  '/icon-maskable-512.png',
  '/apple-touch-icon.png'
];

// Ces chemins sont volumineux et rarement modifiés : on ne les met pas en cache
// (Coran, tafsir), pour ne pas saturer le stockage du téléphone.
function skipCache(pathname) {
  return pathname.startsWith('/quran/') || pathname.startsWith('/tafsir/');
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(SHELL))
      .catch(() => undefined)
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_VERSION).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (skipCache(url.pathname)) return;

  // Navigations : réseau d'abord, cache en secours (mode hors ligne).
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put('/index.html', copy));
          return response;
        })
        .catch(() =>
          caches.match('/index.html').then((cached) => cached || caches.match('/'))
        )
    );
    return;
  }

  // Assets : cache immédiat, mise à jour en arrière-plan.
  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
