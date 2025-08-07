import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { RefreshCw, AlertCircle } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';

export function ServiceWorkerUpdater() {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;

    // Listen for service worker controller changes
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      window.location.reload();
    });

    // Check for updates on component mount
    navigator.serviceWorker.ready.then(registration => {
      registration.addEventListener('updatefound', () => {
        const newWorker = registration.installing;
        if (newWorker) {
          newWorker.addEventListener('statechange', () => {
            if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
              setUpdateAvailable(true);
            }
          });
        }
      });
    });
  }, []);

  const handleUpdate = async () => {
    setIsUpdating(true);
    
    // Tell waiting service worker to skip waiting
    const registration = await navigator.serviceWorker.ready;
    if (registration.waiting) {
      registration.waiting.postMessage({ type: 'SKIP_WAITING' });
    }
    
    // Reload will happen automatically via controllerchange event
  };

  const handleClearCache = async () => {
    if (!('serviceWorker' in navigator)) return;

    try {
      // Create a message channel for response
      const messageChannel = new MessageChannel();
      
      // Send message to service worker to clear cache
      navigator.serviceWorker.controller?.postMessage(
        { type: 'CLEAR_CACHE' },
        [messageChannel.port2]
      );

      // Wait for response
      messageChannel.port1.onmessage = (event) => {
        if (event.data.type === 'CACHE_CLEARED') {
          console.log('Cache cleared successfully');
          window.location.reload();
        }
      };
    } catch (error) {
      console.error('Failed to clear cache:', error);
      // Fallback: clear browser caches directly
      if ('caches' in window) {
        const cacheNames = await caches.keys();
        await Promise.all(cacheNames.map(name => caches.delete(name)));
        window.location.reload();
      }
    }
  };

  // Only show in development or when update is available
  const isDevelopment = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
  
  if (!updateAvailable && !isDevelopment) {
    return null;
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 max-w-sm">
      {updateAvailable && (
        <Alert className="mb-2 bg-blue-50 border-blue-200">
          <AlertCircle className="h-4 w-4 text-blue-600" />
          <AlertDescription className="flex items-center justify-between">
            <span className="text-sm">New version available!</span>
            <Button
              size="sm"
              onClick={handleUpdate}
              disabled={isUpdating}
              className="ml-2"
            >
              {isUpdating ? (
                <RefreshCw className="h-3 w-3 animate-spin" />
              ) : (
                'Update'
              )}
            </Button>
          </AlertDescription>
        </Alert>
      )}
      
      {isDevelopment && (
        <Button
          size="sm"
          variant="outline"
          onClick={handleClearCache}
          className="w-full"
          title="Clear all caches and reload"
        >
          <RefreshCw className="h-3 w-3 mr-1" />
          Clear Cache
        </Button>
      )}
    </div>
  );
}