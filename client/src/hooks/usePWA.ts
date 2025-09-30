import { useEffect, useState } from 'react';

interface PWAState {
  isInstallable: boolean;
  isInstalled: boolean;
  isOffline: boolean;
  isStandalone: boolean;
  canInstall: boolean;
  deferredPrompt: any;
}

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
}

export function usePWA() {
  const [pwaState, setPwaState] = useState<PWAState>({
    isInstallable: false,
    isInstalled: false,
    isOffline: !navigator.onLine,
    isStandalone: false,
    canInstall: false,
    deferredPrompt: null
  });
  const [registration, setRegistration] = useState<ServiceWorkerRegistration | null>(null);

  useEffect(() => {
    // Check if running as installed PWA
    const checkStandalone = () => {
      return window.matchMedia('(display-mode: standalone)').matches ||
             (window.navigator as any).standalone ||
             document.referrer.includes('android-app://');
    };

    // Check if app can be installed
    const checkInstallable = () => {
      return 'serviceWorker' in navigator && 
             'BeforeInstallPromptEvent' in window;
    };

    // Update online/offline status
    const updateOnlineStatus = () => {
      setPwaState(prev => ({ ...prev, isOffline: !navigator.onLine }));
    };

    // Handle beforeinstallprompt event
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      const installPrompt = e as BeforeInstallPromptEvent;
      
      setPwaState(prev => ({
        ...prev,
        isInstallable: true,
        canInstall: true,
        deferredPrompt: installPrompt
      }));
    };

    // Handle app installed
    const handleAppInstalled = () => {
      setPwaState(prev => ({
        ...prev,
        isInstalled: true,
        isInstallable: false,
        canInstall: false,
        deferredPrompt: null
      }));
    };

    // Initialize state
    setPwaState(prev => ({
      ...prev,
      isStandalone: checkStandalone(),
      isInstallable: checkInstallable(),
      isOffline: !navigator.onLine
    }));

    // Register event listeners
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    window.addEventListener('online', updateOnlineStatus);
    window.addEventListener('offline', updateOnlineStatus);

    // Service worker registration with update detection
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js')
        .then(reg => {
          console.log('✅ Service worker registered:', reg.scope);
          setRegistration(reg); // Store registration for update flow
          
          // Check for updates periodically (reduced frequency to prevent cache thrashing)
          setInterval(() => {
            reg.update();
          }, 900000); // Check every 15 minutes
          
          // Listen for updates
          reg.addEventListener('updatefound', () => {
            const newWorker = reg.installing;
            if (newWorker) {
              console.log('🔄 New service worker installing...');
              newWorker.addEventListener('statechange', () => {
                if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                  // New version available - notify user
                  console.log('🎉 New version available!');
                  setRegistration(reg); // Update registration reference
                  window.dispatchEvent(new CustomEvent('sw-update-available', {
                    detail: { registration: reg, newWorker }
                  }));
                }
              });
            }
          });
          
          // Listen for controller change (activation)
          // Only reload if user explicitly triggered update via skipWaiting
          let userTriggeredUpdate = false;
          window.addEventListener('sw-user-update', () => {
            userTriggeredUpdate = true;
          });
          
          navigator.serviceWorker.addEventListener('controllerchange', () => {
            if (userTriggeredUpdate) {
              console.log('🔄 Service worker controller changed, reloading...');
              window.location.reload();
            } else {
              console.log('🔄 Service worker controller changed (passive)');
            }
          });
        })
        .catch(error => {
          console.error('❌ Service worker registration failed:', error);
        });
      
      // Listen for messages from service worker
      navigator.serviceWorker.addEventListener('message', (event) => {
        if (event.data && event.data.type === 'SW_ACTIVATED') {
          console.log(`✅ Service worker activated: v${event.data.version}`);
        }
      });
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('online', updateOnlineStatus);
      window.removeEventListener('offline', updateOnlineStatus);
    };
  }, []);

  const installApp = async () => {
    if (!pwaState.deferredPrompt) return false;

    try {
      await pwaState.deferredPrompt.prompt();
      const { outcome } = await pwaState.deferredPrompt.userChoice;
      
      if (outcome === 'accepted') {
        setPwaState(prev => ({
          ...prev,
          isInstalled: true,
          canInstall: false,
          deferredPrompt: null
        }));
        return true;
      }
      return false;
    } catch (error) {
      console.error('Installation error:', error);
      return false;
    }
  };

  const requestPersistentStorage = async () => {
    if ('storage' in navigator && 'persist' in navigator.storage) {
      try {
        const isPersistent = await navigator.storage.persist();
        console.log('Persistent storage:', isPersistent);
        return isPersistent;
      } catch (error) {
        console.error('Persistent storage request failed:', error);
        return false;
      }
    }
    return false;
  };

  const getStorageEstimate = async () => {
    if ('storage' in navigator && 'estimate' in navigator.storage) {
      try {
        const estimate = await navigator.storage.estimate();
        return {
          quota: estimate.quota || 0,
          usage: estimate.usage || 0,
          usageDetails: (estimate as any).usageDetails || {}
        };
      } catch (error) {
        console.error('Storage estimate failed:', error);
        return null;
      }
    }
    return null;
  };

  const skipWaiting = () => {
    // Post to waiting worker, not active controller
    if (registration && registration.waiting) {
      console.log('📨 Sending SKIP_WAITING to waiting service worker');
      registration.waiting.postMessage({ type: 'SKIP_WAITING' });
    } else {
      console.warn('⚠️ No waiting service worker found');
    }
  };

  const getVersion = async (): Promise<{ version: string; buildId: number } | null> => {
    if ('serviceWorker' in navigator) {
      const controller = navigator.serviceWorker.controller;
      if (controller) {
        return new Promise((resolve) => {
          const messageChannel = new MessageChannel();
          messageChannel.port1.onmessage = (event) => {
            if (event.data.type === 'VERSION_INFO') {
              resolve({
                version: event.data.version,
                buildId: event.data.buildId
              });
            }
          };
          controller.postMessage(
            { type: 'GET_VERSION' },
            [messageChannel.port2]
          );
          
          // Timeout after 1 second
          setTimeout(() => resolve(null), 1000);
        });
      }
    }
    return null;
  };

  return {
    ...pwaState,
    installApp,
    requestPersistentStorage,
    getStorageEstimate,
    skipWaiting,
    getVersion
  };
}