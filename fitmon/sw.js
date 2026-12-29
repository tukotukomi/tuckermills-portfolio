// Works offline at the gym, and picks up a new version the moment it's online.
// The app's own files always come from the network when there is one; `no-cache` makes the
// browser ask the site whether its copy is still current instead of reusing it for the
// 10 minutes GitHub Pages allows, so a deploy shows up on the next open. With no network,
// they come from this cache.
const CACHE = 'fitmon-v40';
const SHELL = ['./', 'index.html', 'css/style.css', 'js/main.js', 'js/data.js', 'js/sprites.js', 'js/hoppers.js', 'js/theme.js', 'js/radio.js',
  'js/import.js', 'js/tracker-sheet.js', 'account/tuko-account.js', 'account/tuko-stations.js', 'account/config.js', 'manifest.webmanifest', 'assets/tuko-lift2-192.png', 'assets/tuko-lift2-180.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'no-cache' })))));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;   // Firebase, SheetJS, fonts: straight to the network
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
