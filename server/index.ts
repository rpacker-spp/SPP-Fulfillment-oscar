import express, { type Request, Response, NextFunction } from "express";
import { registerRoutes } from "./routes";
import { setupVite, serveStatic, log } from "./vite";
import path from "path";

const app = express();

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
  // Serve PWA files with correct MIME types before other middleware
  app.get('/sw.js', (req, res) => {
    res.setHeader('Content-Type', 'application/javascript');
    res.setHeader('Service-Worker-Allowed', '/');
    res.setHeader('Cache-Control', 'no-cache');
    const swPath = path.resolve(process.cwd(), "public", "sw.js");
    res.sendFile(swPath);
  });

  app.get('/manifest.json', (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-cache');
    const manifestPath = path.resolve(process.cwd(), "public", "manifest.json");
    res.sendFile(manifestPath);
  });

  // Initialize webhook manager ONCE at startup (before routes)
  // TEMPORARILY DISABLED due to database connectivity issues
  /*
  try {
    const { webhookManager } = await import('./services/webhook-manager');
    await webhookManager.initialize();
    console.log('✅ Webhook manager initialized successfully');
  } catch (error) {
    console.error('❌ Failed to initialize webhook manager:', error);
  }
  */
  console.log('⏸️ Webhook manager temporarily disabled due to database connectivity issues');

  const server = await registerRoutes(app);

  // Start delayed order processor
  // TEMPORARILY DISABLED due to database connectivity issues
  /*
  const { delayedOrderProcessor } = await import('./services/delayed-order-processor');
  delayedOrderProcessor.start();
  */
  console.log('⏸️ Delayed order processor temporarily disabled due to database connectivity issues');

  // Start invoice sweep service (fallback mechanism)
  // TEMPORARILY DISABLED due to database connectivity issues
  /*
  try {
    const { invoiceSweepService } = await import('./services/invoice-sweep-service');
    await invoiceSweepService.start();
    console.log('✅ Invoice sweep service started');
  } catch (error) {
    console.error('❌ Failed to start invoice sweep service:', error);
  }
  */
  console.log('⏸️ Invoice sweep service temporarily disabled due to database connectivity issues');

  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";

    res.status(status).json({ message });
    throw err;
  });

  // importantly only setup vite in development and after
  // setting up all the other routes so the catch-all route
  // doesn't interfere with the other routes
  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  // ALWAYS serve the app on port 5000
  // this serves both the API and the client.
  // It is the only port that is not firewalled.
  const port = 5000;
  server.listen({
    port,
    host: "0.0.0.0",
    reusePort: true,
  }, () => {
    log(`serving on port ${port}`);
    
    // Initialize background sync scheduler
    initializeBackgroundSync();
  });
})();

// Background sync scheduler
async function initializeBackgroundSync() {
  const { syncService } = await import('./services/syncService');
  const { variantSyncService } = await import('./services/variantSyncService');
  
  // Initial sync on startup DISABLED to prevent constant updates during development
  // Uncomment the block below if you need to run an initial sync
  /*
  setTimeout(async () => {
    try {
      console.log('[Sync] Running initial product sync...');
      await syncService.syncProducts(false);
      console.log('[Sync] Initial product sync completed');
    } catch (error) {
      console.error('[Sync] Initial product sync failed:', error);
    }
    
    // Initial order sync disabled to prevent rate limiting
    // Uncomment below to re-enable initial order sync
    try {
      console.log('[Sync] Running initial order sync...');
      await syncService.syncOrders(false);
      console.log('[Sync] Initial order sync completed');
    } catch (error) {
      console.error('[Sync] Initial order sync failed:', error);
    }
  }, 30000); // 30 seconds delay
  */
  
  // Schedule periodic syncs (every 4 hours for products, every 120 minutes for orders)
  setInterval(async () => {
    try {
      console.log('[Sync] Running scheduled product sync...');
      await syncService.syncProducts(false);
      console.log('[Sync] Scheduled product sync completed');
    } catch (error) {
      console.error('[Sync] Scheduled product sync failed:', error);
    }
  }, 4 * 60 * 60 * 1000); // 4 hours
  
  // Schedule gradual variant sync every 30 minutes (respect rate limits)
  setInterval(async () => {
    try {
      // Check if variant sync is already complete
      const isComplete = await variantSyncService.isSyncComplete();
      if (isComplete) {
        console.log('[Variant Sync] All variants already synced, skipping scheduled sync');
        return;
      }
      
      console.log('[Variant Sync] Running scheduled gradual variant sync...');
      await variantSyncService.syncVariantsGradual(3); // Process 3 pages per run (750 variants)
      console.log('[Variant Sync] Scheduled variant sync completed');
      
      // Log progress
      const stats = await variantSyncService.getSyncStats();
      if (stats) {
        console.log(`[Variant Sync] Progress: ${stats.completion_percentage}% complete (${stats.synced_variants}/${stats.target_variants} variants)`);
      }
    } catch (error) {
      console.error('[Variant Sync] Scheduled variant sync failed:', error);
    }
  }, 30 * 60 * 1000); // 30 minutes
  
  // Schedule periodic order syncs (disabled to prevent rate limiting)
  // Uncomment below to re-enable automatic order syncing
  /*
  setInterval(async () => {
    try {
      console.log('[Sync] Running scheduled order sync...');
      await syncService.syncOrders(false);
      console.log('[Sync] Scheduled order sync completed');
    } catch (error) {
      console.error('[Sync] Scheduled order sync failed:', error);
    }
  }, 120 * 60 * 1000); // 120 minutes
  */
  
  console.log('[Sync] Background sync scheduler initialized with variant sync every 30 minutes');
  
  // Initialize quote rules
  try {
    const { initializeDefaultQuoteRules } = await import('./init-quote-rules');
    await initializeDefaultQuoteRules();
  } catch (error) {
    console.error('[Quote Rules] Failed to initialize quote rules:', error);
  }
}
