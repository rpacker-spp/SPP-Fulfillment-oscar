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

    // TEMPORARILY DISABLED: Service worker registration to fix caching issue
    // Re-enable after confirming app works correctly
    // if ('serviceWorker' in navigator) {
    //   navigator.serviceWorker.register('/sw.js')
    //     .then(registration => {
    //       console.log('SW registered:', registration);
    //       
    //       // Listen for updates
    //       registration.addEventListener('updatefound', () => {
    //         const newWorker = registration.installing;
    //         if (newWorker) {
    //           newWorker.addEventListener('statechange', () => {
    //             if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
    //               // New version available
    //               console.log('New version available');
    //             }
    //           });
    //         }
    //       });
    //     })
    //     .catch(error => {
    //       console.log('SW registration failed:', error);
    //     });
    // }
    console.log('✅ Service worker registration temporarily disabled for debugging');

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

  return {
    ...pwaState,
    installApp,
    requestPersistentStorage,
    getStorageEstimate
  };
}