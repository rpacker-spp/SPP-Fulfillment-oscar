import express, { type Request, Response, NextFunction } from "express";
import helmet from "helmet";
import cors from "cors";
import { registerRoutes } from "./routes";
import { setupVite, serveStatic, log } from "./vite";
import path from "path";
import { shutdownManager, waitForPort } from "./utils/shutdown-manager";
import { bootstrapBackgroundServices, getBackgroundServicesStatus, isAllServicesRunning } from "./background-services";

// Initialize shutdown manager immediately
shutdownManager.init();

const app = express();

// --- Security headers (helmet) ---
// In development, disable CSP to avoid blocking Vite HMR / inline scripts.
// In production, apply a strict policy.
if (process.env.NODE_ENV === 'production') {
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:", "https://api.dicebear.com"],
        connectSrc: ["'self'"],
        frameSrc: ["'none'"],
        objectSrc: ["'none'"],
      },
    },
    frameguard: { action: 'deny' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  }));
} else {
  app.use(helmet({ contentSecurityPolicy: false, frameguard: false }));
}

// --- CORS allowlist ---
// The BigCommerce webhook is called by an external server, so it gets its own
// permissive CORS rule before the global policy applies.
app.use('/api/webhooks', cors({ origin: '*', credentials: false }));

// All other routes only allow our own domains.
const allowedOrigins: (string | RegExp)[] = [
  'https://oscarspp.replit.app',
  /\.replit\.dev$/,
  /\.repl\.co$/,
];
app.use(cors({
  origin: allowedOrigins,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
}));

// Capture raw body for webhook signature verification
app.use('/api/webhooks/order-created', express.json({ 
  limit: '10mb',
  verify: (req: any, _res, buf) => {
    req.rawBody = buf;
  }
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: false, limit: '10mb' }));

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }

      if (logLine.length > 80) {
        logLine = logLine.slice(0, 79) + "…";
      }

      log(logLine);
    }
  });

  next();
});

(async () => {
  // Helper to resolve public assets correctly in both dev and production
  // In production (Reserved VM), files are at dist/public relative to the bundle
  // In development, files are at ./public relative to cwd
  const resolvePublicAsset = (filename: string): string => {
    if (process.env.NODE_ENV === "production") {
      return path.resolve(import.meta.dirname, "public", filename);
    }
    return path.resolve(process.cwd(), "public", filename);
  };

  // Serve PWA files with correct MIME types before other middleware
  
  // Recovery service worker - NEVER cache this
  app.get('/sw-recovery.js', (req, res) => {
    res.setHeader('Content-Type', 'application/javascript');
    res.setHeader('Service-Worker-Allowed', '/');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.sendFile(resolvePublicAsset("sw-recovery.js"));
  });

  // Recovery page - NEVER cache this
  app.get('/recovery.html', (req, res) => {
    res.setHeader('Content-Type', 'text/html');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.sendFile(resolvePublicAsset("recovery.html"));
  });
  
  app.get('/sw.js', (req, res) => {
    res.setHeader('Content-Type', 'application/javascript');
    res.setHeader('Service-Worker-Allowed', '/');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.sendFile(resolvePublicAsset("sw.js"));
  });

  app.get('/manifest.json', (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(resolvePublicAsset("manifest.json"));
  });

  // Add cache control headers for static assets in production
  if (process.env.NODE_ENV === "production") {
    app.use((req, res, next) => {
      const url = req.url;
      
      // Immutable caching for hashed assets
      if (/\.[a-f0-9]{8,}\.(js|css|woff2?|ttf|eot|svg|png|jpg|jpeg|gif|ico|webp)$/i.test(url)) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }
      // Cache assets in /assets/ folder as immutable
      else if (url.includes('/assets/')) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }
      // No caching for HTML files
      else if (url.endsWith('.html') || url === '/') {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
      }
      
      next();
    });
  }

  const server = await registerRoutes(app);

  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";

    res.status(status).json({ message });
    // Do not throw err - error has been handled and response sent
  });

  // importantly only setup vite in development and after
  // setting up all the other routes so the catch-all route
  // doesn't interfere with the other routes
  if (process.env.NODE_ENV === "development") {
    console.log('🔧 Setting up Vite dev server...');
    try {
      await setupVite(app, server);
      console.log('✅ Vite dev server setup complete');
    } catch (error) {
      console.error('❌ Failed to setup Vite:', error);
      throw error;
    }
  } else {
    try {
      serveStatic(app);
      console.log('✅ Static file serving initialized');
    } catch (error) {
      console.error('❌ Failed to initialize static file serving:', error);
      throw error; // This is critical - can't serve frontend without it
    }
  }

  // ALWAYS serve the app on port 5000
  // this serves both the API and the client.
  // It is the only port that is not firewalled.
  const port = 5000;
  
  // Wait for port to be available (handles restart race conditions)
  const portAvailable = await waitForPort(port, 5, 500);
  if (!portAvailable) {
    console.error(`❌ Port ${port} still in use after retries. Forcing cleanup...`);
    // Last resort: continue anyway with reusePort
  }
  
  // Register HTTP server for graceful shutdown (high priority - closes last)
  shutdownManager.registerHttpServer(server);
  
  server.listen({
    port,
    host: "0.0.0.0",
    reusePort: true,
  }, () => {
    log(`serving on port ${port}`);
    
    // Initialize all background services AFTER server is listening
    // This ensures health checks pass quickly during deployment
    // Using static imports in background-services.ts ensures esbuild doesn't tree-shake in production
    bootstrapBackgroundServices().catch(error => {
      console.error('❌ Critical: Failed to bootstrap background services:', error);
    });
  });
})();
