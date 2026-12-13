// Kono offline cache. Scope: /game/
const CACHE = 'kono-v8';
const CORE = ['./', './index.html', './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png', './kono.js', './kono.html', './hub.js', './g-cards.js', './g-ludo.js', './g-dice.js', './g-dare.js', './net.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(CORE.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('kono-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// Game files: network first (so everyone gets the same, latest version), the cache when offline.
// Fonts: cache first, refreshed in the background.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameScope = url.origin === location.origin && url.pathname.startsWith(new URL('./', self.registration.scope).pathname);
  const isFont = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (!sameScope && !isFont) return;
  e.respondWith(caches.open(CACHE).then(async cache => {
    const net = fetch(req).then(res => { if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone()); return res; }).catch(() => null);
    if (isFont) { const hit = await cache.match(req); if (hit) { e.waitUntil(net); return hit; } return (await net) || new Response('', { status: 503 }); }
    const res = await Promise.race([net, new Promise(r => setTimeout(() => r(undefined), 4000))]);
    if (res) return res;
    const hit = await cache.match(req, { ignoreSearch: true });
    return hit || (await net) || new Response('Offline', { status: 503 });
  }));
});
