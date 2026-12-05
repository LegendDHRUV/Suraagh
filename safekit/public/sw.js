const CACHE = 'shell-v4';
const ASSETS = [
  '/',
  '/shield',
  '/scam',
  '/hygiene',
  '/css/app.css',
  '/js/common.js',
  '/js/shield.js',
  '/js/crypto.js',
  '/js/scam.js',
  '/js/scam-rules.js',
  '/js/scrub.js',
  '/js/fx.js',
  '/icons/favicon.svg',
  '/manifest.webmanifest'
];

function cleanResponse(res) {
  if (!res.redirected) return res;
  const headers = new Headers(res.headers);
  headers.delete('content-encoding');
  headers.delete('content-length');
  return new Response(res.body, {
    status: res.status,
    statusText: res.statusText,
    headers
  });
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) =>
        Promise.allSettled(
          ASSETS.map((url) =>
            fetch(url, { cache: 'reload', redirect: 'follow' }).then((res) => {
              if (res.ok) return cache.put(url, cleanResponse(res));
            })
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/v/') ||
    url.pathname === '/v' ||
    url.pathname === '/v.html' ||
    url.pathname.startsWith('/view') ||
    url.pathname.startsWith('/manage')
  ) {
    return;
  }

  if (req.mode === 'navigate') {
    const cleanPath = url.pathname.replace(/\/index\.html$/, '/').replace(/\.html$/, '') || '/';
    const fetchUrl = `${url.origin}${cleanPath}${url.search}`;

    event.respondWith(
      fetch(fetchUrl, { redirect: 'follow', credentials: 'same-origin' })
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const safe = cleanResponse(res);
          const copy = safe.clone();
          caches.open(CACHE).then((cache) => cache.put(cleanPath, copy));
          return safe;
        })
        .catch(async () => {
          return (
            (await caches.match(cleanPath)) ||
            (await caches.match('/')) ||
            new Response('Offline', { status: 503 })
          );
        })
    );
    return;
  }

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && !res.redirected && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(url.pathname, copy));
        }
        return res;
      })
      .catch(async () => {
        return (await caches.match(url.pathname)) || new Response('Offline', { status: 503 });
      })
  );
});