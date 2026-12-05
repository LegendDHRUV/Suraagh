const CACHE_VER = 'shell-v2';
const APP_SHELL = [
  '/',
  '/index.html',
  '/shield.html',
  '/scam.html',
  '/hygiene.html',
  '/how-it-works.html',
  '/css/app.css',
  '/js/common.js',
  '/js/fx.js',
  '/js/home.js',
  '/js/shield.js',
  '/js/crypto.js',
  '/js/api.js',
  '/js/scam.js',
  '/js/scam-rules.js',
  '/js/scrub.js',
  '/js/card.js',
  '/js/hygiene.js',
  '/js/wordlist.js',
  '/icons/favicon.svg'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE_VER).then(c => c.addAll(APP_SHELL)));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_VER).map(k => caches.delete(k)))
    )
  );
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  // NEVER cache API requests, link viewer pages, or manage pages
  if (url.pathname.startsWith('/api/') || url.pathname === '/v.html' || url.pathname === '/manage.html') {
    return;
  }
  e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request)));
});
