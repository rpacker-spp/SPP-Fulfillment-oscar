import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Download, X, Smartphone, Monitor, Apple, Chrome } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
}

interface DeviceInfo {
  isAndroid: boolean;
  isIOS: boolean;
  isWindows: boolean;
  isMacOS: boolean;
  isChrome: boolean;
  isSafari: boolean;
  isEdge: boolean;
  isMobile: boolean;
  isDesktop: boolean;
}

export default function PWAInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showInstallPrompt, setShowInstallPrompt] = useState(false);
  const [showManualInstructions, setShowManualInstructions] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);
  const [deviceInfo, setDeviceInfo] = useState<DeviceInfo | null>(null);

  useEffect(() => {
    // Detect device and browser information
    const detectDevice = (): DeviceInfo => {
      const userAgent = (navigator?.userAgent || '').toLowerCase();
      const platform = (navigator?.platform || '').toLowerCase();
      
      return {
        isAndroid: userAgent.includes('android'),
        isIOS: /iphone|ipad|ipod/.test(userAgent),
        isWindows: platform.includes('win'),
        isMacOS: platform.includes('mac'),
        isChrome: userAgent.includes('chrome') && !userAgent.includes('edg'),
        isSafari: userAgent.includes('safari') && !userAgent.includes('chrome'),
        isEdge: userAgent.includes('edg'),
        isMobile: /android|iphone|ipad|ipod|blackberry|windows phone/.test(userAgent) || 
                 ('ontouchstart' in window) || 
                 (window.innerWidth <= 768),
        isDesktop: window.innerWidth > 768
      };
    };

    const device = detectDevice();
    setDeviceInfo(device);

    // Check if app is already installed
    const checkInstalled = () => {
      return window.matchMedia('(display-mode: standalone)').matches ||
             (window.navigator as any).standalone ||
             document.referrer.includes('android-app://') ||
             window.location.search.includes('utm_source=homescreen');
    };

    setIsInstalled(checkInstalled());

    // Listen for beforeinstallprompt event (Chrome/Edge on Android/Windows)
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      
      if (!checkInstalled()) {
        const dismissed = localStorage.getItem('pwa-install-dismissed');
        const dismissedTime = dismissed ? parseInt(dismissed) : 0;
        const daysSinceDismissed = (Date.now() - dismissedTime) / (1000 * 60 * 60 * 24);
        
        if (!dismissed || daysSinceDismissed > 7) {
          setTimeout(() => setShowInstallPrompt(true), 3000);
        }
      }
    };

    // Check for iOS Safari or other browsers that need manual instructions
    const shouldShowManualPrompt = () => {
      if (checkInstalled()) return false;
      
      const dismissed = localStorage.getItem('pwa-manual-dismissed');
      const dismissedTime = dismissed ? parseInt(dismissed) : 0;
      const daysSinceDismissed = (Date.now() - dismissedTime) / (1000 * 60 * 60 * 24);
      
      // Show manual instructions for iOS Safari or desktop browsers
      if ((!dismissed || daysSinceDismissed > 14) && 
          ((device.isIOS && device.isSafari) || 
           (device.isDesktop && (device.isChrome || device.isEdge || device.isSafari)))) {
        setTimeout(() => setShowManualInstructions(true), 5000);
      }
    };

    // Listen for app installed event
    const handleAppInstalled = () => {
      setIsInstalled(true);
      setShowInstallPrompt(false);
      setShowManualInstructions(false);
      setDeferredPrompt(null);
      localStorage.removeItem('pwa-install-dismissed');
      localStorage.removeItem('pwa-manual-dismissed');
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    // Check for manual prompt after device detection
    setTimeout(shouldShowManualPrompt, 1000);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;

    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      
      if (outcome === 'accepted') {
        console.log('PWA installation accepted');
      }
      
      setDeferredPrompt(null);
      setShowInstallPrompt(false);
    } catch (error) {
      console.error('Error during PWA installation:', error);
    }
  };

  const handleDismiss = () => {
    setShowInstallPrompt(false);
    localStorage.setItem('pwa-install-dismissed', Date.now().toString());
  };

  const handleManualDismiss = () => {
    setShowManualInstructions(false);
    localStorage.setItem('pwa-manual-dismissed', Date.now().toString());
  };

  const getInstallInstructions = () => {
    if (!deviceInfo) return null;

    if (deviceInfo.isIOS && deviceInfo.isSafari) {
      return (
        <div className="text-xs space-y-2">
          <p className="font-medium">To install on iPhone/iPad:</p>
          <ol className="list-decimal list-inside space-y-1 text-xs">
            <li>Tap the Share button <span className="inline-block w-3 h-3 bg-blue-600 rounded-sm"></span></li>
            <li>Scroll down and tap "Add to Home Screen"</li>
            <li>Tap "Add" to confirm</li>
          </ol>
        </div>
      );
    }

    if (deviceInfo.isDesktop) {
      const browser = deviceInfo.isChrome ? 'Chrome' : 
                     deviceInfo.isEdge ? 'Edge' : 
                     deviceInfo.isSafari ? 'Safari' : 'your browser';
      
      return (
        <div className="text-xs space-y-2">
          <p className="font-medium">To install on {browser}:</p>
          <ol className="list-decimal list-inside space-y-1 text-xs">
            <li>Look for the install icon in the address bar</li>
            <li>Or go to Settings → Install OSCAR SPP</li>
            <li>Click "Install" to add to your desktop</li>
          </ol>
        </div>
      );
    }

    return null;
  };

  const getDeviceIcon = () => {
    if (!deviceInfo) return <Download className="h-5 w-5" />;
    
    if (deviceInfo.isIOS) return <Apple className="h-5 w-5" />;
    if (deviceInfo.isAndroid) return <Smartphone className="h-5 w-5" />;
    if (deviceInfo.isDesktop) return <Monitor className="h-5 w-5" />;
    return <Download className="h-5 w-5" />;
  };

  // Auto-install prompt (Chrome/Edge)
  if (showInstallPrompt && deferredPrompt && !isInstalled) {
    return (
      <div className="pwa-install-prompt fixed bottom-4 left-4 right-4 z-50 md:left-auto md:right-4 md:max-w-sm">
        <Card className="border-blue-200 bg-blue-50 dark:bg-blue-950 dark:border-blue-800 shadow-lg">
          <CardContent className="p-4">
            <div className="flex items-start gap-3">
              <div className="bg-blue-100 dark:bg-blue-900 p-2 rounded-full">
                {getDeviceIcon()}
              </div>
              
              <div className="flex-1 min-w-0">
                <h3 className="font-semibold text-blue-900 dark:text-blue-100 text-sm">
                  Install OSCAR SPP
                </h3>
                <p className="text-blue-700 dark:text-blue-300 text-xs mt-1">
                  Add to your {deviceInfo?.isMobile ? 'home screen' : 'desktop'} for quick access and offline use
                </p>
                
                <div className="flex gap-2 mt-3">
                  <Button 
                    onClick={handleInstallClick}
                    size="sm"
                    className="bg-blue-600 hover:bg-blue-700 text-white text-xs px-3 py-1.5"
                  >
                    Install App
                  </Button>
                  <Button 
                    onClick={handleDismiss}
                    variant="outline"
                    size="sm"
                    className="border-blue-300 text-blue-700 hover:bg-blue-100 dark:border-blue-700 dark:text-blue-300 dark:hover:bg-blue-900 text-xs px-3 py-1.5"
                  >
                    Later
                  </Button>
                </div>
              </div>
              
              <Button
                onClick={handleDismiss}
                variant="ghost"
                size="sm"
                className="p-1 h-auto text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-200"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Manual install instructions (iOS Safari, Desktop browsers)
  if (showManualInstructions && !isInstalled && deviceInfo) {
    return (
      <div className="pwa-install-prompt fixed bottom-4 left-4 right-4 z-50 md:left-auto md:right-4 md:max-w-sm">
        <Card className="border-green-200 bg-green-50 dark:bg-green-950 dark:border-green-800 shadow-lg">
          <CardContent className="p-4">
            <div className="flex items-start gap-3">
              <div className="bg-green-100 dark:bg-green-900 p-2 rounded-full">
                {getDeviceIcon()}
              </div>
              
              <div className="flex-1 min-w-0">
                <h3 className="font-semibold text-green-900 dark:text-green-100 text-sm">
                  Install OSCAR SPP
                </h3>
                
                <div className="mt-2 text-green-700 dark:text-green-300">
                  {getInstallInstructions()}
                </div>
                
                <div className="flex gap-2 mt-3">
                  <Button 
                    onClick={handleManualDismiss}
                    variant="outline"
                    size="sm"
                    className="border-green-300 text-green-700 hover:bg-green-100 dark:border-green-700 dark:text-green-300 dark:hover:bg-green-900 text-xs px-3 py-1.5"
                  >
                    Got it
                  </Button>
                </div>
              </div>
              
              <Button
                onClick={handleManualDismiss}
                variant="ghost"
                size="sm"
                className="p-1 h-auto text-green-600 hover:text-green-800 dark:text-green-400 dark:hover:text-green-200"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return null;
}