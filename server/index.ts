import express, { type Request, Response, NextFunction } from "express";
import { registerRoutes } from "./routes";
import { setupVite, serveStatic, log } from "./vite";
import path from "path";
import { shutdownManager, waitForPort } from "./utils/shutdown-manager";

// Initialize shutdown manager immediately
shutdownManager.init();

const app = express();

// Store background sync intervals for cleanup
const backgroundIntervals: NodeJS.Timeout[] = [];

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
    initializeBackgroundServices();
  });
})();

// Initialize all background services (runs after server is listening)
async function initializeBackgroundServices() {
  // Log BigCommerce configuration status at startup
  try {
    const { getStoreHash, getAccessToken, validateBigCommerceCredentials } = await import('./services/bigcommerce-config');
    const validation = validateBigCommerceCredentials();
    
    console.log('🔧 BigCommerce Configuration Check:');
    console.log(`   Store Hash: ${validation.storeHash ? `✅ Found (${validation.storeHash.substring(0, 4)}...)` : '❌ Missing'}`);
    console.log(`   Access Token: ${validation.accessToken ? '✅ Found' : '❌ Missing'}`);
    console.log(`   Environment variables:`);
    console.log(`     - BIGCOMMERCE_STORE_HASH: ${process.env.BIGCOMMERCE_STORE_HASH ? '✅' : '❌'}`);
    console.log(`     - BC_STORE_HASH: ${process.env.BC_STORE_HASH ? '✅' : '❌'}`);
    console.log(`     - BIGCOMMERCE_API_PATH: ${process.env.BIGCOMMERCE_API_PATH ? '✅' : '❌'}`);
    console.log(`     - BIGCOMMERCE_ACCESS_TOKEN: ${process.env.BIGCOMMERCE_ACCESS_TOKEN ? '✅' : '❌'}`);
    
    if (!validation.isValid) {
      console.error('❌ BigCommerce credentials incomplete! Missing:', validation.missingFields.join(', '));
      console.error('   Invoice generation and webhooks will fail until credentials are configured.');
    } else {
      console.log('✅ BigCommerce credentials validated - invoice generation ready');
    }
  } catch (error) {
    console.error('❌ Failed to validate BigCommerce configuration:', error);
  }

  // PRE-WARM CHROMIUM: Initialize browser in background with retries
  (async () => {
    const MAX_PREWARM_ATTEMPTS = 3;
    const PREWARM_TIMEOUT_MS = 60000; // 60 seconds per attempt
    
    for (let attempt = 1; attempt <= MAX_PREWARM_ATTEMPTS; attempt++) {
      try {
        console.log(`🔥 Pre-warming Chromium browser for PDF generation (attempt ${attempt}/${MAX_PREWARM_ATTEMPTS})...`);
        const { launchBrowser, markChromiumPrewarmed } = await import('./services/chromium-manager');
        
        const timeoutPromise = new Promise<never>((_, reject) => 
          setTimeout(() => reject(new Error(`Chromium pre-warm timeout after ${PREWARM_TIMEOUT_MS/1000}s`)), PREWARM_TIMEOUT_MS)
        );
        
        const browser = await Promise.race([launchBrowser(), timeoutPromise]);
        await browser.close();
        markChromiumPrewarmed();
        console.log('✅ Chromium pre-warmed and ready for PDF generation');
        return; // Success - exit the retry loop
      } catch (error: any) {
        console.error(`⚠️ Failed to pre-warm Chromium (attempt ${attempt}/${MAX_PREWARM_ATTEMPTS}):`, error.message);
        
        if (attempt < MAX_PREWARM_ATTEMPTS) {
          const backoffMs = attempt * 5000; // 5s, 10s backoff
          console.log(`   Retrying in ${backoffMs/1000}s...`);
          await new Promise(resolve => setTimeout(resolve, backoffMs));
        } else {
          console.error('❌ All Chromium pre-warm attempts failed. Invoice worker will retry when processing jobs.');
        }
      }
    }
  })();

  // Start invoice queue worker
  try {
    const { invoiceWorker } = await import('./services/invoice-worker');
    await invoiceWorker.start();
    shutdownManager.register('Invoice Worker', () => invoiceWorker.stop(), 5);
    console.log('✅ Invoice queue worker started');
  } catch (error) {
    console.error('❌ Failed to start invoice queue worker:', error);
  }

  // Initialize webhook manager
  try {
    const { webhookManager } = await import('./services/webhook-manager');
    await webhookManager.initialize();
    console.log('✅ Webhook manager initialized successfully');
  } catch (error) {
    console.error('❌ Failed to initialize webhook manager:', error);
  }

  // Initialize Click & Collect scheduler
  try {
    const { clickCollectScheduler } = await import('./services/click-collect-scheduler');
    clickCollectScheduler.start();
    shutdownManager.register('Click & Collect Scheduler', () => clickCollectScheduler.stop(), 5);
    console.log('✅ Click & Collect scheduler initialized successfully');
  } catch (error) {
    console.error('❌ Failed to initialize Click & Collect scheduler:', error);
  }

  // Initialize Click & Collect poller
  try {
    const { clickCollectPoller } = await import('./services/click-collect-poller');
    clickCollectPoller.start();
    shutdownManager.register('Click & Collect Poller', () => clickCollectPoller.stop(), 5);
    console.log('✅ Click & Collect poller initialized successfully');
  } catch (error) {
    console.error('❌ Failed to initialize Click & Collect poller:', error);
  }

  // Start delayed order processor
  try {
    const { delayedOrderProcessor } = await import('./services/delayed-order-processor');
    delayedOrderProcessor.start();
  } catch (error) {
    console.error('❌ Failed to start delayed order processor:', error);
  }

  // Start invoice sweep service
  try {
    const { invoiceSweepService } = await import('./services/invoice-sweep-service');
    await invoiceSweepService.start();
    shutdownManager.register('Invoice Sweep Service', () => invoiceSweepService.stop(), 5);
    console.log('✅ Invoice sweep service started');
  } catch (error) {
    console.error('❌ Failed to start invoice sweep service:', error);
  }

  // Start B2B quote polling service
  try {
    const { B2BQuotePollingService } = await import('./services/b2b-quote-polling-service');
    const pollingService = B2BQuotePollingService.getInstance();
    await pollingService.start();
    shutdownManager.register('B2B Quote Polling', () => pollingService.stop(), 5);
  } catch (error) {
    console.error('❌ Failed to start B2B quote polling service:', error);
  }

  // Initialize background sync scheduler
  initializeBackgroundSync();
}

// Background sync scheduler
async function initializeBackgroundSync() {
  const { syncService } = await import('./services/syncService');
  const { variantSyncService } = await import('./services/variantSyncService');
  const { storage } = await import('./storage');
  
  // CRITICAL FIX: Clean up stuck sync records from previous crashes/restarts
  try {
    console.log('[Sync] Cleaning up stuck sync records from previous sessions...');
    await storage.cancelStuckSyncs();
    console.log('[Sync] Stuck sync cleanup completed');
  } catch (error) {
    console.error('[Sync] Failed to clean up stuck syncs:', error);
  }
  
  // Initial order sync to catch up on missing orders
  setTimeout(async () => {
    try {
      console.log('[Sync] Running initial order sync to backfill missing orders...');
      await syncService.syncOrders(false);
      console.log('[Sync] Initial order sync completed');
    } catch (error) {
      console.error('[Sync] Initial order sync failed:', error);
    }
  }, 30000); // 30 seconds delay
  
  // Schedule periodic syncs (every 4 hours for products, every 120 minutes for orders)
  const productSyncInterval = setInterval(async () => {
    try {
      console.log('[Sync] Running scheduled product sync...');
      await syncService.syncProducts(false);
      console.log('[Sync] Scheduled product sync completed');
    } catch (error) {
      console.error('[Sync] Scheduled product sync failed:', error);
    }
  }, 4 * 60 * 60 * 1000); // 4 hours
  backgroundIntervals.push(productSyncInterval);
  
  // Schedule gradual variant sync every 60 minutes (conservative settings after bug fixes)
  const variantSyncInterval = setInterval(async () => {
    try {
      // Check if variant sync is already complete
      const isComplete = await variantSyncService.isSyncComplete();
      if (isComplete) {
        console.log('[Variant Sync] All variants already synced, skipping scheduled sync');
        return;
      }
      
      console.log('[Variant Sync] Running scheduled gradual variant sync...');
      await variantSyncService.syncVariantsGradual(1); // Conservative: 1 page per run (250 variants)
      console.log('[Variant Sync] Scheduled variant sync completed');
      
      // Log progress
      const stats = await variantSyncService.getSyncStats();
      if (stats) {
        console.log(`[Variant Sync] Progress: ${stats.completion_percentage}% complete (${stats.synced_variants}/${stats.target_variants} variants)`);
      }
    } catch (error) {
      console.error('[Variant Sync] Scheduled variant sync failed:', error);
    }
  }, 60 * 60 * 1000); // 60 minutes - conservative interval with 5-minute timeout protection
  backgroundIntervals.push(variantSyncInterval);
  
  // Schedule periodic order syncs
  const orderSyncInterval = setInterval(async () => {
    try {
      console.log('[Sync] Running scheduled order sync...');
      await syncService.syncOrders(false);
      console.log('[Sync] Scheduled order sync completed');
    } catch (error) {
      console.error('[Sync] Scheduled order sync failed:', error);
    }
  }, 120 * 60 * 1000); // 120 minutes
  backgroundIntervals.push(orderSyncInterval);
  
  // Register background intervals for cleanup
  shutdownManager.register('Background Sync Intervals', () => {
    backgroundIntervals.forEach(interval => clearInterval(interval));
  }, 1);
  
  console.log('[Sync] Background sync scheduler initialized - Products: 4h, Orders: 2h, Variants: 1h (1 page/run, 5min timeout)');
  
  // Initialize quote rules
  try {
    const { initializeDefaultQuoteRules } = await import('./init-quote-rules');
    await initializeDefaultQuoteRules();
  } catch (error) {
    console.error('[Quote Rules] Failed to initialize quote rules:', error);
  }
}
