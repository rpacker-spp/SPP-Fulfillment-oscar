import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

// Temporarily disable service worker for debugging
// Will re-enable after fixing button functionality
console.log('Service worker temporarily disabled for debugging');

createRoot(document.getElementById("root")!).render(<App />);
