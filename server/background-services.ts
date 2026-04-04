/**
 * Background Services Bootstrap Module
 * 
 * This module uses STATIC imports (not dynamic) to ensure esbuild doesn't
 * tree-shake the background services during production bundling.
 * 
 * Previously, initializeBackgroundServices() in server/index.ts used dynamic
 * imports which esbuild would break, causing production to never start the
 * invoice worker, sweep service, and other background jobs.
 */

import { shutdownManager } from './utils/shutdown-manager';
import { invoiceWorker } from './services/invoice-worker';
import { invoiceSweepService } from './services/invoice-sweep-service';
import { webhookManager } from './services/webhook-manager';
import { clickCollectScheduler } from './services/click-collect-scheduler';
import { clickCollectPoller } from './services/click-collect-poller';
import { delayedOrderProcessor } from './services/delayed-order-processor';
import { B2BQuotePollingService } from './services/b2b-quote-polling-service';
import { syncService } from './services/syncService';
import { variantSyncService } from './services/variantSyncService';
import { fredItemSyncService } from './services/fred-item-sync-service';
import { fredSupplierSyncService } from './services/fred-supplier-sync-service';
import { fredStockSyncService } from './services/fred-stock-sync-service';
import { fredOrderSyncService } from './services/fred-order-sync-service';
import { storage } from './storage';
import { launchBrowser, markChromiumPrewarmed } from './services/chromium-manager';
import { validateBigCommerceCredentials } from './services/bigcommerce-config';
import { initializeDefaultQuoteRules } from './init-quote-rules';
import { statusUpdateRulesProcessor, initializeDefaultRules as initializeStatusUpdateRules } from './services/status-update-rules-engine';
import { initDeployCounter } from './services/version';

// Store background sync intervals for cleanup
const backgroundIntervals: NodeJS.Timeout[] = [];

// Service status tracking for health endpoint
interface ServiceStatus {
  name: string;
  started: boolean;
  startedAt: Date | null;
  error: string | null;
}

const serviceStatuses: Map<string, ServiceStatus> = new Map();

function updateServiceStatus(name: string, started: boolean, error: string | null = null) {
  serviceStatuses.set(name, {
    name,
    started,
    startedAt: started ? new Date() : null,
    error
  });
}

export function getBackgroundServicesStatus(): Record<string, ServiceStatus> {
  const result: Record<string, ServiceStatus> = {};
  serviceStatuses.forEach((status, name) => {
    result[name] = status;
  });
  return result;
}

export function isAllServicesRunning(): boolean {
  let allRunning = true;
  serviceStatuses.forEach((status) => {
    if (!status.started) allRunning = false;
  });
  return serviceStatuses.size > 0 && allRunning;
}

/**
 * Pre-warm Chromium browser for PDF generation
 * Retries up to 3 times with 60s timeout each
 */
async function prewarmChromium(): Promise<boolean> {
  const MAX_PREWARM_ATTEMPTS = 3;
  const PREWARM_TIMEOUT_MS = 60000;
  
  for (let attempt = 1; attempt <= MAX_PREWARM_ATTEMPTS; attempt++) {
    try {
      console.log(`🔥 Pre-warming Chromium browser for PDF generation (attempt ${attempt}/${MAX_PREWARM_ATTEMPTS})...`);
      
      const timeoutPromise = new Promise<never>((_, reject) => 
        setTimeout(() => reject(new Error(`Chromium pre-warm timeout after ${PREWARM_TIMEOUT_MS/1000}s`)), PREWARM_TIMEOUT_MS)
      );
      
      const browser = await Promise.race([launchBrowser(), timeoutPromise]);
      await browser.close();
      markChromiumPrewarmed();
      console.log('✅ Chromium pre-warmed and ready for PDF generation');
      return true;
    } catch (error: any) {
      console.error(`⚠️ Failed to pre-warm Chromium (attempt ${attempt}/${MAX_PREWARM_ATTEMPTS}):`, error.message);
      
      if (attempt < MAX_PREWARM_ATTEMPTS) {
        const backoffMs = attempt * 5000;
        console.log(`   Retrying in ${backoffMs/1000}s...`);
        await new Promise(resolve => setTimeout(resolve, backoffMs));
      } else {
        console.error('❌ All Chromium pre-warm attempts failed. Invoice worker will retry when processing jobs.');
        return false;
      }
    }
  }
  return false;
}

/**
 * Initialize background sync scheduler
 */
async function initializeBackgroundSync(): Promise<void> {
  console.log('[Background Services] Initializing background sync scheduler...');
  
  try {
    console.log('[Sync] Cleaning up stuck sync records from previous sessions...');
    await storage.cancelStuckSyncs();
    await storage.cancelStuckFredSyncs();
    console.log('[Sync] Stuck sync cleanup completed');
  } catch (error) {
    console.error('[Sync] Failed to clean up stuck syncs:', error);
  }

  // Resume any pending Fred item sync interrupted by a server restart.
  // Deterministic routing: inspect DB state first, then call the appropriate method.
  //   - currentCursor set (with or without pendingResponseId) => seed-sync in progress => resumeFromSavedState()
  //   - only pendingResponseId set (no currentCursor) => legacy / non-seed sync => resumePendingSync()
  setTimeout(async () => {
    try {
      const syncStatus = await storage.getFredSyncStatus('items');
      if (!syncStatus || syncStatus.syncStatus !== 'syncing') return;

      const hasCursor = !!syncStatus.currentCursor;
      const hasResponseId = !!syncStatus.pendingResponseId;

      if (hasCursor) {
        // Seed-sync is mid-pagination (currentCursor is the last completed page boundary)
        await fredItemSyncService.resumeFromSavedState();
      } else if (hasResponseId) {
        // Only a responseId is saved (no cursor): this is a legacy/non-seed item sync
        await fredItemSyncService.resumePendingSync();
      }
      // If neither is set, nothing to resume (cancelStuckFredSyncs already marked it failed)
    } catch (error) {
      console.error('[Sync] Failed to resume pending Fred item sync:', error);
    }
  }, 15000); // Wait 15s for app to fully initialize
  
  // Initial order sync to catch up on missing orders (delayed 30s)
  setTimeout(async () => {
    try {
      console.log('[Sync] Running initial order sync to backfill missing orders...');
      await syncService.syncOrders(false);
      console.log('[Sync] Initial order sync completed');
    } catch (error) {
      console.error('[Sync] Initial order sync failed:', error);
    }
  }, 30000);
  
  // Schedule periodic syncs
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
  
  const variantSyncInterval = setInterval(async () => {
    try {
      const isComplete = await variantSyncService.isSyncComplete();
      if (isComplete) {
        console.log('[Variant Sync] Full cycle complete — resetting page counter for next cycle');
        await variantSyncService.resetSyncProgress();
      }
      
      console.log('[Variant Sync] Running scheduled gradual variant sync...');
      await variantSyncService.syncVariantsGradual(1);
      console.log('[Variant Sync] Scheduled variant sync completed');
      
      const stats = await variantSyncService.getSyncStats();
      if (stats) {
        console.log(`[Variant Sync] Progress: ${stats.completion_percentage}% complete (${stats.synced_variants}/${stats.target_variants} variants)`);
      }
    } catch (error) {
      console.error('[Variant Sync] Scheduled variant sync failed:', error);
    }
  }, 60 * 60 * 1000); // 60 minutes
  backgroundIntervals.push(variantSyncInterval);
  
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
  
  shutdownManager.register('Background Sync Intervals', () => {
    backgroundIntervals.forEach(interval => clearInterval(interval));
  }, 1);
  
  console.log('[Sync] Background sync scheduler initialized - Products: 4h, Orders: 2h, Variants: 1h (1 page/run, 5min timeout)');
  
  try {
    await initializeDefaultQuoteRules();
  } catch (error) {
    console.error('[Quote Rules] Failed to initialize quote rules:', error);
  }
}

/**
 * Main bootstrap function for all background services
 * Uses static imports to ensure esbuild doesn't tree-shake in production
 */
export async function bootstrapBackgroundServices(): Promise<void> {
  // Initialise deploy counter early so getVersion() has the correct minor
  await initDeployCounter().catch(err =>
    console.warn('⚠️ [Version] Deploy counter init failed:', err.message)
  );

  console.log('');
  console.log('═══════════════════════════════════════════════════════════════');
  console.log('  🚀 STARTING BACKGROUND SERVICES');
  console.log(`  Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`  Timestamp: ${new Date().toISOString()}`);
  console.log('═══════════════════════════════════════════════════════════════');
  console.log('');

  // Log Fred service init messages now that the server is listening
  fredItemSyncService.logInit();
  fredSupplierSyncService.logInit();
  fredStockSyncService.logInit();
  fredOrderSyncService.logInit();

  // Log BigCommerce configuration status
  try {
    const validation = validateBigCommerceCredentials();
    
    console.log('🔧 BigCommerce Configuration Check:');
    console.log(`   Store Hash: ${validation.storeHash ? `✅ Found (${validation.storeHash.substring(0, 4)}...)` : '❌ Missing'}`);
    console.log(`   Environment variables:`);
    console.log(`     - BIGCOMMERCE_STORE_HASH: ${process.env.BIGCOMMERCE_STORE_HASH ? '✅' : '❌'}`);
    console.log(`     - BC_STORE_HASH: ${process.env.BC_STORE_HASH ? '✅' : '❌'}`);
    console.log(`     - BIGCOMMERCE_API_PATH: ${process.env.BIGCOMMERCE_API_PATH ? '✅' : '❌'}`);
    
    if (!validation.isValid) {
      console.error('❌ BigCommerce credentials incomplete! Missing:', validation.missingFields.join(', '));
      console.error('   Invoice generation and webhooks will fail until credentials are configured.');
    } else {
      console.log('✅ BigCommerce credentials validated - invoice generation ready');
    }
  } catch (error) {
    console.error('❌ Failed to validate BigCommerce configuration:', error);
  }

  // Pre-warm Chromium (non-blocking - runs in parallel)
  const chromiumPromise = prewarmChromium().then(success => {
    updateServiceStatus('chromium', success, success ? null : 'Failed to pre-warm');
  });

  // Start Invoice Queue Worker
  console.log('[Background Services] Starting Invoice Worker...');
  try {
    await invoiceWorker.start();
    shutdownManager.register('Invoice Worker', () => invoiceWorker.stop(), 5);
    console.log('✅ Invoice queue worker started');
    updateServiceStatus('invoiceWorker', true);
  } catch (error: any) {
    console.error('❌ Failed to start invoice queue worker:', error);
    updateServiceStatus('invoiceWorker', false, error.message);
  }

  // Initialize Webhook Manager
  console.log('[Background Services] Starting Webhook Manager...');
  try {
    await webhookManager.initialize();
    console.log('✅ Webhook manager initialized successfully');
    updateServiceStatus('webhookManager', true);
  } catch (error: any) {
    console.error('❌ Failed to initialize webhook manager:', error);
    updateServiceStatus('webhookManager', false, error.message);
  }

  // Initialize Click & Collect Scheduler
  console.log('[Background Services] Starting Click & Collect Scheduler...');
  try {
    clickCollectScheduler.start();
    shutdownManager.register('Click & Collect Scheduler', () => clickCollectScheduler.stop(), 5);
    console.log('✅ Click & Collect scheduler initialized successfully');
    updateServiceStatus('clickCollectScheduler', true);
  } catch (error: any) {
    console.error('❌ Failed to initialize Click & Collect scheduler:', error);
    updateServiceStatus('clickCollectScheduler', false, error.message);
  }

  // Initialize Click & Collect Poller
  console.log('[Background Services] Starting Click & Collect Poller...');
  try {
    clickCollectPoller.start();
    shutdownManager.register('Click & Collect Poller', () => clickCollectPoller.stop(), 5);
    console.log('✅ Click & Collect poller initialized successfully');
    updateServiceStatus('clickCollectPoller', true);
  } catch (error: any) {
    console.error('❌ Failed to initialize Click & Collect poller:', error);
    updateServiceStatus('clickCollectPoller', false, error.message);
  }

  // Start Delayed Order Processor
  console.log('[Background Services] Starting Delayed Order Processor...');
  try {
    delayedOrderProcessor.start();
    console.log('✅ Delayed order processor started');
    updateServiceStatus('delayedOrderProcessor', true);
  } catch (error: any) {
    console.error('❌ Failed to start delayed order processor:', error);
    updateServiceStatus('delayedOrderProcessor', false, error.message);
  }

  // Start Invoice Sweep Service
  console.log('[Background Services] Starting Invoice Sweep Service...');
  try {
    await invoiceSweepService.start();
    shutdownManager.register('Invoice Sweep Service', () => invoiceSweepService.stop(), 5);
    console.log('✅ Invoice sweep service started');
    updateServiceStatus('invoiceSweepService', true);
  } catch (error: any) {
    console.error('❌ Failed to start invoice sweep service:', error);
    updateServiceStatus('invoiceSweepService', false, error.message);
  }

  // Start B2B Quote Polling Service
  console.log('[Background Services] Starting B2B Quote Polling Service...');
  try {
    const pollingService = B2BQuotePollingService.getInstance();
    await pollingService.start();
    shutdownManager.register('B2B Quote Polling', () => pollingService.stop(), 5);
    console.log('✅ B2B quote polling service started');
    updateServiceStatus('b2bQuotePolling', true);
  } catch (error: any) {
    console.error('❌ Failed to start B2B quote polling service:', error);
    updateServiceStatus('b2bQuotePolling', false, error.message);
  }

  // Initialize Status Update Rules Processor
  console.log('[Background Services] Starting Status Update Rules Processor...');
  try {
    await initializeStatusUpdateRules();
    statusUpdateRulesProcessor.start();
    shutdownManager.register('Status Update Rules', () => statusUpdateRulesProcessor.stop(), 5);
    console.log('✅ Status Update Rules processor started');
    updateServiceStatus('statusUpdateRules', true);
  } catch (error: any) {
    console.error('❌ Failed to start Status Update Rules processor:', error);
    updateServiceStatus('statusUpdateRules', false, error.message);
  }

  // Initialize Background Sync Scheduler
  console.log('[Background Services] Starting Background Sync Scheduler...');
  try {
    await initializeBackgroundSync();
    console.log('✅ Background sync scheduler initialized');
    updateServiceStatus('backgroundSync', true);
  } catch (error: any) {
    console.error('❌ Failed to initialize background sync:', error);
    updateServiceStatus('backgroundSync', false, error.message);
  }

  // Wait for Chromium prewarm to complete
  await chromiumPromise;

  console.log('');
  console.log('═══════════════════════════════════════════════════════════════');
  console.log('  ✅ BACKGROUND SERVICES STARTUP COMPLETE');
  console.log(`  Services running: ${serviceStatuses.size}`);
  console.log('═══════════════════════════════════════════════════════════════');
  console.log('');
}
