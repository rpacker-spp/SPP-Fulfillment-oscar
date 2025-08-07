import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

// Register service worker for PWA functionality
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js')
      .then((registration) => {
        console.log('SW registered: ', registration);
        
        // Check for updates every 60 seconds in development, every 5 minutes in production
        const updateInterval = process.env.NODE_ENV === 'development' ? 60000 : 300000;
        setInterval(() => {
          registration.update();
        }, updateInterval);
        
        // Handle updates
        registration.addEventListener('updatefound', () => {
          const newWorker = registration.installing;
          if (newWorker) {
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                // New service worker is installed but waiting
                console.log('New content available, refresh to update');
                
                // Notify user about update
                if (window.confirm('A new version is available! Would you like to refresh?')) {
                  window.location.reload();
                }
              }
            });
          }
        });
      })
      .catch((registrationError) => {
        console.log('SW registration failed: ', registrationError);
      });
  });
  
  // Listen for update messages from service worker
  navigator.serviceWorker.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'SERVICE_WORKER_UPDATED') {
      console.log('Service worker updated to version:', event.data.version);
    }
  });
}

createRoot(document.getElementById("root")!).render(<App />);
