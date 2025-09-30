import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

// Service worker and caching handled by usePWA hook
// Manual cache clear available via ?clear-cache query parameter if needed
if (window.location.search.includes('clear-cache')) {
  console.log('🧹 Manual cache clear requested');
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistrations().then(function(registrations) {
      for(let registration of registrations) {
        registration.unregister();
      }
    });
  }
  if ('caches' in window) {
    caches.keys().then(function(names) {
      for (let name of names) {
        caches.delete(name);
      }
    });
  }
  // Remove query parameter and reload
  window.history.replaceState({}, '', window.location.pathname);
  window.location.reload();
}

createRoot(document.getElementById("root")!).render(<App />);
