// FitMon moved to bytuko.fun/fitmon. This takes the place of its old offline worker, clears
// the old app's files (never the saves) and retires itself.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k.startsWith('fitmon-')).map(k => caches.delete(k))))
  .then(() => self.registration.unregister())));
