/**
 * sw.js — offline cache. Bump CACHE_NAME when files change.
 */

const CACHE_NAME = 'college-companion-v7';

const APP_SHELL = [
  './', './index.html', './styles.css', './storage.js',
  './simulator.js', './app.js', './manifest.json',
  './icon-192.png', './icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.all(APP_SHELL.map((url) => cache.add(url).catch(() => undefined))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((name) => name !== CACHE_NAME).map((name) => caches.delete(name))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // Google Fonts / Fontshare stylesheets and font files are cached too, so a
  // chosen font pack survives going offline after the first visit.
  if (url.origin !== self.location.origin) {
    const isFontAsset = ['style', 'font'].includes(request.destination)
      || /fonts\.googleapis\.com|fonts\.gstatic\.com|fontshare\.com/.test(url.hostname);
    if (!isFontAsset) return;

    event.respondWith(
      caches.match(request).then((cached) => cached || fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          return response;
        })
        .catch(() => cached || new Response('', { status: 200, headers: { 'Content-Type': 'text/css' } })))
    );
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy));
          }
          return response;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => cached || fetch(request).then((response) => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
      }
      return response;
    }))
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});
