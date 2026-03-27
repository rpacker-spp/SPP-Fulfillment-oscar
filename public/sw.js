// Service Worker for Enhanced PWA Functionality
// Stable version-based caching (no volatile BUILD_ID)
const APP_VERSION = '1.1.6';
const CACHE_NAME = `oscar-v${APP_VERSION}`;
const STATIC_CACHE = `oscar-static-v${APP_VERSION}`;
const DYNAMIC_CACHE = `oscar-dynamic-v${APP_VERSION}`;

console.log(`[SW] Version ${APP_VERSION} - Stable caching`);

// Resources to cache immediately (minimal for safety)
const STATIC_ASSETS = [
  '/manifest.json'
];

// API endpoints that should be cached (NEVER cache auth/user endpoints - PII risk!)
const API_CACHE_PATTERNS = [
  '/api/orders',
  '/api/products'
];

// Install event - create cache but don't aggressively prefetch
self.addEventListener('install', event => {
  console.log(`[SW] Installing version ${APP_VERSION}`);
  event.waitUntil(
    caches.open(STATIC_CACHE)
      .then(cache => {
        console.log('[SW] Caching minimal static assets');
        return cache.addAll(STATIC_ASSETS);
      })
      .catch(err => {
        console.error('[SW] Cache installation failed:', err);
      })
  );
  // Don't skipWaiting automatically - let user choose via update prompt
  console.log('[SW] New version installed, waiting for activation');
});

// Activate event - clean up old caches and take control
self.addEventListener('activate', event => {
  console.log(`[SW] Activating version ${APP_VERSION}`);
  event.waitUntil(
    Promise.all([
      // Clean up old caches
      caches.keys().then(cacheNames => {
        return Promise.all(
          cacheNames.map(cacheName => {
            // Delete caches from different versions only
            if (cacheName.startsWith('oscar-') && !cacheName.includes(APP_VERSION)) {
              console.log('[SW] Deleting old cache:', cacheName);
              return caches.delete(cacheName);
            }
          })
        );
      }),
      // Take control of all clients immediately
      self.clients.claim()
    ]).then(() => {
      console.log(`[SW] Activated and controlling clients (v${APP_VERSION})`);
      // Notify all clients about successful activation
      return self.clients.matchAll().then(clients => {
        clients.forEach(client => {
          client.postMessage({
            type: 'SW_ACTIVATED',
            version: APP_VERSION
          });
        });
      });
    })
  );
});

// Listen for messages from clients
self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    console.log('[SW] Received SKIP_WAITING, activating new version');
    self.skipWaiting();
  }
  
  if (event.data && event.data.type === 'GET_VERSION') {
    event.ports[0].postMessage({
      type: 'VERSION_INFO',
      version: APP_VERSION
    });
  }
  
  if (event.data && event.data.type === 'CLEAR_CACHE') {
    console.log('[SW] Received CLEAR_CACHE request');
    event.waitUntil(
      caches.keys().then(cacheNames => {
        return Promise.all(
          cacheNames.map(cacheName => {
            console.log('[SW] Clearing cache:', cacheName);
            return caches.delete(cacheName);
          })
        );
      }).then(() => {
        console.log('[SW] All caches cleared');
        if (event.ports[0]) {
          event.ports[0].postMessage({ type: 'CACHE_CLEARED' });
        }
      })
    );
  }
});

// Fetch event - network first with cache fallback
self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET requests
  if (request.method !== 'GET') {
    return;
  }

  // Skip unsupported schemes (chrome-extension, moz-extension, etc.)
  if (!url.protocol.startsWith('http')) {
    return;
  }

  // Skip cross-origin requests that we shouldn't cache
  if (url.origin !== self.location.origin) {
    return;
  }

  // Always use network-first for HTML to ensure fresh index.html
  if (request.destination === 'document' || url.pathname === '/' || url.pathname.endsWith('.html')) {
    event.respondWith(
      fetch(request)
        .then(response => {
          // Don't cache HTML in production to ensure updates
          return response;
        })
        .catch(() => caches.match(request))
    );
    return;
  }
  
  // In development, always use network-first for better update experience
  if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') {
    event.respondWith(
      fetch(request).catch(() => caches.match(request))
    );
    return;
  }

  // Handle API requests
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(handleApiRequest(request));
    return;
  }

  // Handle navigation requests
  if (request.mode === 'navigate') {
    event.respondWith(handleNavigationRequest(request));
    return;
  }

  // Handle static assets
  event.respondWith(handleStaticRequest(request));
});

// Handle API requests with network-first strategy
async function handleApiRequest(request) {
  const url = new URL(request.url);
  const shouldCache = API_CACHE_PATTERNS.some(pattern => 
    url.pathname.startsWith(pattern)
  );

  try {
    // Try network first
    const networkResponse = await fetch(request);
    
    // Cache successful responses for cacheable endpoints
    if (shouldCache && networkResponse.ok) {
      const cache = await caches.open(DYNAMIC_CACHE);
      cache.put(request, networkResponse.clone());
    }
    
    return networkResponse;
  } catch (error) {
    console.log('[SW] Network failed for API request, trying cache');
    
    // Fallback to cache
    const cachedResponse = await caches.match(request);
    if (cachedResponse) {
      return cachedResponse;
    }
    
    // Return offline response for specific endpoints
    if (url.pathname === '/api/auth/user') {
      return new Response(JSON.stringify({ offline: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // For all other API endpoints with no cache fallback, return a structured
    // 503 response so the client can handle it gracefully instead of crashing
    return new Response(JSON.stringify({
      error: 'network_error',
      message: 'Connection issue — please try again'
    }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}

// Handle navigation requests
async function handleNavigationRequest(request) {
  try {
    // Try network first
    const networkResponse = await fetch(request);
    return networkResponse;
  } catch (error) {
    console.log('[SW] Network failed for navigation, serving offline page');
    
    // Fallback to cached version or index
    const cachedResponse = await caches.match(request) || 
                          await caches.match('/');
    
    if (cachedResponse) {
      return cachedResponse;
    }
    
    // Return basic offline page
    return new Response(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>OSCAR SPP - Offline</title>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <style>
            body { font-family: Arial, sans-serif; text-align: center; padding: 50px; }
            .offline { color: #666; }
          </style>
        </head>
        <body>
          <h1>OSCAR SPP</h1>
          <p class="offline">You're offline. Please check your connection and try again.</p>
          <button onclick="location.reload()">Retry</button>
        </body>
      </html>
    `, {
      status: 200,
      headers: { 'Content-Type': 'text/html' }
    });
  }
}

// Handle static asset requests with cache-first for hashed assets
async function handleStaticRequest(request) {
  const url = new URL(request.url);
  
  // Additional safety check for cacheable schemes
  if (!url.protocol.startsWith('http')) {
    console.log('[SW] Skipping unsupported scheme:', url.protocol);
    return fetch(request);
  }

  // For hashed assets (contain hash in filename), use cache-first
  const isHashedAsset = /\.[a-f0-9]{8,}\./.test(url.pathname) || 
                        url.pathname.includes('/assets/');
  
  if (isHashedAsset) {
    // Try cache first for immutable hashed assets
    const cachedResponse = await caches.match(request);
    if (cachedResponse) {
      return cachedResponse;
    }
  }

  try {
    // Fetch from network
    const networkResponse = await fetch(request);
    
    // Cache successful responses for same-origin assets
    if (networkResponse.ok && url.origin === self.location.origin) {
      const cache = await caches.open(STATIC_CACHE);
      try {
        cache.put(request, networkResponse.clone());
      } catch (cacheError) {
        console.log('[SW] Failed to cache request:', request.url, cacheError.message);
      }
    }
    
    return networkResponse;
  } catch (error) {
    // Fallback to cache for network errors
    const cachedResponse = await caches.match(request);
    if (cachedResponse) {
      console.log('[SW] Network failed, serving from cache:', request.url);
      return cachedResponse;
    }
    console.log('[SW] Failed to fetch static asset:', request.url);
    throw error;
  }
}

// Handle background sync (for offline actions)
self.addEventListener('sync', event => {
  console.log('[SW] Background sync triggered:', event.tag);
  
  if (event.tag === 'sync-orders') {
    event.waitUntil(syncOfflineActions());
  }
});

// Sync offline actions when connection is restored
async function syncOfflineActions() {
  console.log('[SW] Syncing offline actions');
  // Implementation for syncing offline data would go here
  // This could include pending fulfillment updates, scanned items, etc.
}

// Handle push notifications (if needed in future)
self.addEventListener('push', event => {
  if (event.data) {
    const data = event.data.json();
    console.log('[SW] Push notification received:', data);
    
    const options = {
      body: data.body || 'New notification from OSCAR SPP',
      icon: '/icon-192.png',
      badge: '/icon-72.png',
      tag: data.tag || 'oscar-notification',
      requireInteraction: true,
      actions: [
        {
          action: 'view',
          title: 'View',
          icon: '/icon-192.png'
        },
        {
          action: 'dismiss',
          title: 'Dismiss'
        }
      ]
    };
    
    event.waitUntil(
      self.registration.showNotification(data.title || 'OSCAR SPP', options)
    );
  }
});

// Handle notification clicks
self.addEventListener('notificationclick', event => {
  console.log('[SW] Notification clicked:', event.action);
  event.notification.close();
  
  if (event.action === 'view') {
    event.waitUntil(
      clients.openWindow('/')
    );
  }
});

// Log service worker lifecycle for debugging
console.log(`[SW] Service Worker loaded - Version ${APP_VERSION}`);
