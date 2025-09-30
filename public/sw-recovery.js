// Emergency Recovery Service Worker v1.1.1
// Self-destructing SW that purges all caches and unregisters itself
const RECOVERY_VERSION = '1.1.1-recovery';

console.log(`[SW RECOVERY] ${RECOVERY_VERSION} - Emergency cache purge initiated`);

// Install immediately
self.addEventListener('install', event => {
  console.log('[SW RECOVERY] Installing - will skip waiting');
  self.skipWaiting(); // Take control immediately
});

// Activate and destroy everything
self.addEventListener('activate', event => {
  console.log('[SW RECOVERY] Activating - purging all caches');
  event.waitUntil(
    Promise.all([
      // Delete ALL caches
      caches.keys().then(cacheNames => {
        console.log('[SW RECOVERY] Found caches:', cacheNames);
        return Promise.all(
          cacheNames.map(cacheName => {
            console.log('[SW RECOVERY] Deleting cache:', cacheName);
            return caches.delete(cacheName);
          })
        );
      }),
      // Take control of all clients
      self.clients.claim()
    ]).then(() => {
      console.log('[SW RECOVERY] All caches purged, taking control of clients');
      
      // Notify all clients to unregister this SW and reload
      return self.clients.matchAll().then(clients => {
        clients.forEach(client => {
          console.log('[SW RECOVERY] Notifying client to reload:', client.url);
          client.postMessage({
            type: 'RECOVERY_COMPLETE',
            action: 'UNREGISTER_AND_RELOAD'
          });
        });
      });
    }).then(() => {
      // Self-destruct after a delay to allow message delivery
      setTimeout(() => {
        console.log('[SW RECOVERY] Self-destructing...');
        self.registration.unregister().then(() => {
          console.log('[SW RECOVERY] Unregistered successfully');
        });
      }, 1000);
    })
  );
});

// Don't cache anything - this is recovery mode
self.addEventListener('fetch', event => {
  // Pass through all requests, no caching
  event.respondWith(fetch(event.request));
});
