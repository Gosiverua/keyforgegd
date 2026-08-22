/* ── sw.js — Offline Cache Service Worker ───────
   Bump CACHE_NAME on every deploy that changes any cached file; the
   activate handler below purges old caches automatically. ─── */

const CACHE_NAME = 'keyforge-v2';

const ASSETS = [
  '/',
  '/index.html',
  '/tokens.css',
  '/layout.css',
  '/components.css',
  '/animations.css',
  '/theme.js',
  '/pasgen.js',
  '/entropy.js',
  '/ui.js',
  '/favicon.svg',
  '/manifest.json',
  '/Privacypolit.html',
  '/privacy.css',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      
      const results = await Promise.allSettled(
        ASSETS.map((url) => cache.add(url))
      );
      results.forEach((result, i) => {
        if (result.status === 'rejected') {
          console.warn('[SW] Skipped caching (non-fatal):', ASSETS[i], result.reason);
        }
      });
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      );
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  // Only GET is meaningful for a cache-first static-asset strategy.
  if (event.request.method !== 'GET') return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;

      return fetch(event.request).catch(() => {
        // Offline and not precached. For page navigations, fall back to
        // the cached app shell rather than surfacing a raw browser error.
        if (event.request.mode === 'navigate') {
          return caches.match('/index.html');
        }
        return Response.error();
      });
    })
  );
});
