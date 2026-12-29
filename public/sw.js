const CACHE_VER = 'suraagh-v37';
const APP_SHELL = [
  '/',
  '/beam',
  '/js/boot.js',
  '/js/page.js',
  '/js/beam-watch.js',
  '/apk',
  '/js/apk.js',
  '/js/apk-read.js',
  '/pause',
  '/js/pause.js',
  '/guard',
  '/js/guard.js',
  '/account',
  '/js/account.js',
  '/trail',
  '/golden',
  '/js/golden.js',
  '/js/seal.js',
  '/js/vendor/qrcode.js',
  '/app',
  '/js/trail.js',
  '/js/ledger.js',
  '/js/segbar.js',
  '/js/app.js',
  '/shield',
  '/xray',
  '/hygiene',
  '/daily',
  '/js/daily.js',
  '/js/daily-data.js',
  '/fonts/inter.woff2',
  '/fonts/amita.woff2',
  '/fonts/grotesk.woff2',
  '/fonts/mono.woff2',
  '/icons/mark.svg',
  '/js/scrub.js',
  '/how-it-works',
  '/css/app.css',
  '/js/common.js',
  '/js/fx.js',
  '/js/home.js',
  '/js/beam.js',
  '/js/shield.js',
  '/js/crypto.js',
  '/js/api.js',
  '/js/xray.js',
  '/js/scam-rules.js',
  '/js/hygiene.js',
  '/js/wordlist.js',
  '/icons/favicon.svg'
];

async function cleanResponse(res) {
  if (!res.redirected) return res;
  const body = await res.blob();
  return new Response(body, {
    status: res.status,
    statusText: res.statusText,
    headers: res.headers
  });
}

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE_VER);
    await Promise.all(
      APP_SHELL.map(async path => {
        try {
          const res = await fetch(path);
          if (res.ok) await cache.put(path, await cleanResponse(res));
        } catch {}
      })
    );
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE_VER && k !== 'share-target').map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;

  if (e.request.method === 'POST' && url.pathname === '/xray') {
    e.respondWith((async () => {
      try {
        const form = await e.request.formData();
        const cache = await caches.open('share-target');
        const media = form.get('media');
        if (media && typeof media.arrayBuffer === 'function') {
          await cache.put('/shared-image', new Response(media, {
            headers: { 'content-type': media.type || 'image/jpeg' }
          }));
        }
        const meta = {
          title: String(form.get('title') || ''),
          text: String(form.get('text') || ''),
          url: String(form.get('url') || '')
        };
        await cache.put('/shared-meta', new Response(JSON.stringify(meta), {
          headers: { 'content-type': 'application/json' }
        }));
      } catch {}
      return Response.redirect('/xray?shared=1', 303);
    })());
    return;
  }

  if (e.request.method !== 'GET') return;

  if (
    url.pathname.startsWith('/api/') ||
    url.pathname === '/v' || url.pathname === '/v.html' ||
    url.pathname === '/manage' || url.pathname === '/manage.html'
  ) {
    return;
  }

  if (e.request.mode === 'navigate') {
    e.respondWith(
      fetch(e.request).catch(async () => {
        const cleanPath = url.pathname.replace(/\.html$/, '') || '/';
        const hit = (await caches.match(cleanPath)) || (await caches.match(e.request));
        return hit ? cleanResponse(hit) : new Response('Offline', { status: 503 });
      })
    );
    return;
  }

  if (/^\/(fonts|icons)\//.test(url.pathname)) {
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request)));
    return;
  }

  e.respondWith((async () => {
    try {
      const fresh = await fetch(e.request);
      if (fresh && fresh.status === 200 && !e.request.headers.has('range')) {
        const clean = await cleanResponse(fresh.clone());
        const cache = await caches.open(CACHE_VER);
        cache.put(e.request, clean).catch(() => {});
      }
      return fresh;
    } catch {
      const hit = await caches.match(e.request);
      return hit || new Response('Offline', { status: 503 });
    }
  })());
});

self.addEventListener('push', e => e.waitUntil(self.registration.showNotification('Someone needs your answer before paying', { body: 'Open Family Guard to say Stop or Go ahead.', icon: '/icons/192.png', tag: 'guard', renotify: true, requireInteraction: true })));
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(self.clients.openWindow('/guard')); });
