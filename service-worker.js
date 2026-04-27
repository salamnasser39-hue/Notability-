/**
 * InkNote PWA — Service Worker
 * Provides offline caching and install support
 */

const CACHE_NAME = 'inknote-v1.2';
const STATIC_ASSETS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/fabric.js/5.3.1/fabric.min.js',
  'https://fonts.googleapis.com/css2?family=Tajawal:wght@300;400;500;700&display=swap',
];

// ── Install: Cache all static assets ─────────────────────
self.addEventListener('install', event => {
  console.log('[SW] Installing...');
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => {
        console.log('[SW] Caching assets');
        return cache.addAll(STATIC_ASSETS.map(url => new Request(url, { mode: 'cors' })))
          .catch(err => console.warn('[SW] Cache addAll partial fail:', err));
      })
      .then(() => self.skipWaiting())
  );
});

// ── Activate: Clean old caches ────────────────────────────
self.addEventListener('activate', event => {
  console.log('[SW] Activating...');
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys.filter(key => key !== CACHE_NAME)
            .map(key => {
              console.log('[SW] Deleting old cache:', key);
              return caches.delete(key);
            })
      )
    ).then(() => self.clients.claim())
  );
});

// ── Fetch: Cache-first strategy ───────────────────────────
self.addEventListener('fetch', event => {
  // Skip non-GET requests
  if (event.request.method !== 'GET') return;

  // Skip chrome-extension requests
  if (event.request.url.startsWith('chrome-extension')) return;

  event.respondWith(
    caches.match(event.request)
      .then(cached => {
        if (cached) {
          // Return cached + update in background
          const fetchUpdate = fetch(event.request)
            .then(resp => {
              if (resp && resp.status === 200) {
                const cloned = resp.clone();
                caches.open(CACHE_NAME).then(cache => cache.put(event.request, cloned));
              }
              return resp;
            })
            .catch(() => {});
          return cached;
        }

        // Not cached: fetch from network
        return fetch(event.request)
          .then(resp => {
            if (!resp || resp.status !== 200 || resp.type === 'opaque') {
              return resp;
            }
            const cloned = resp.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(event.request, cloned));
            return resp;
          })
          .catch(() => {
            // Offline fallback
            if (event.request.destination === 'document') {
              return caches.match('./index.html');
            }
          });
      })
  );
});

// ── Background sync (future feature) ─────────────────────
self.addEventListener('sync', event => {
  if (event.tag === 'sync-notes') {
    console.log('[SW] Background sync: sync-notes');
  }
});

// ── Push notifications (future feature) ──────────────────
self.addEventListener('push', event => {
  const data = event.data?.json() ?? {};
  self.registration.showNotification(data.title || 'InkNote', {
    body: data.body || '',
    icon: './icons/icon-192.png',
    badge: './icons/icon-192.png',
  });
});
