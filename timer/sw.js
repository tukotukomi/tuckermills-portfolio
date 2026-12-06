// Orbit Timer: works offline once opened, and never serves a stale copy when online.
// Every request goes to the network first with cache: 'no-cache', which revalidates
// past the browser's HTTP cache (GitHub Pages says max-age=600); the cache here is
// only the offline fallback. Updates themselves are noticed by app.js (version.json).
const CACHE = 'orbit-4';
const FILES = ['./', 'index.html', 'style.css', 'orrery.js', 'tones.js', 'app.js', 'manifest.webmanifest',
  'icons/icon.svg', 'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'no-cache' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('orbit-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.endsWith('/version.json')) return;   // always straight to the network
  // A navigation Request can't be re-made with options, so fetch its URL instead; and
  // Safari refuses a redirected response for a navigation, so let those through as-is.
  const net = req.mode === 'navigate'
    ? fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then((res) => (res.redirected ? fetch(req) : res))
    : fetch(req, { cache: 'no-cache' });
  e.respondWith(net.then((res) => {
    if (res.ok) {
      const copy = res.clone();
      // Store under the plain path so offline lookups work whatever ?v= the page asks for.
      const key = req.mode === 'navigate' ? './' : url.pathname;
      caches.open(CACHE).then((c) => c.put(key, copy));
    }
    return res;
  }).catch(() => caches.match(req.mode === 'navigate' ? './' : url.pathname)
    .then((r) => r || caches.match(req, { ignoreSearch: true }))
    .then((r) => r || caches.match('index.html'))));
});
