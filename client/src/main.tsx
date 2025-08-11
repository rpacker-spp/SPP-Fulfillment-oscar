import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

// Clear all service worker caches and unregister
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then(function(registrations) {
    for(let registration of registrations) {
      console.log('Unregistering service worker');
      registration.unregister();
    }
  });
  
  // Clear all caches
  if ('caches' in window) {
    caches.keys().then(function(names) {
      for (let name of names) {
        console.log('Deleting cache:', name);
        caches.delete(name);
      }
    });
  }
}

// Clear browser cache and force reload to eliminate cached authentication issues
if (window.location.search.includes('clear-cache')) {
  window.location.replace(window.location.origin);
}

createRoot(document.getElementById("root")!).render(<App />);
