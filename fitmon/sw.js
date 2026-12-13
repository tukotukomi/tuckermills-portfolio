// Works offline at the gym: the app's own files come from the network when there is
// one (so updates arrive at once) and from this cache when there isn't.
const CACHE = 'fitmon-v16';
const SHELL = ['./', 'index.html', 'css/style.css', 'js/main.js', 'js/data.js', 'js/sprites.js', 'js/hoppers.js', 'js/theme.js', 'js/import.js', 'js/tracker-sheet.js',
  'account/tuko-account.js', 'account/config.js', 'manifest.webmanifest', 'assets/icon-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;   // Firebase, SheetJS: straight to the network
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
