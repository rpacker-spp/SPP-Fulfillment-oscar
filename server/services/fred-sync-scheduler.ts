import { fredItemSyncService } from './fred-item-sync-service';
import { fredSupplierSyncService } from './fred-supplier-sync-service';
import { fredSupplierItemSyncService } from './fred-supplier-item-sync-service';
import { fredPriceStockSyncService } from './fred-price-stock-sync-service';
import { fredStockSyncService } from './fred-stock-sync-service';
import { fredInvoiceSyncService } from './fred-invoice-sync-service';
import { fredCategorySyncService } from './fred-category-sync-service';
import { fredOrderSweepService } from './fred-order-sweep-service';
import { storage } from '../storage';

interface SyncTask {
  name: string;
  syncFunction: () => Promise<any>;
}

export class FredSyncScheduler {
  private tasks: Map<string, SyncTask> = new Map();
  private schedulerHandle: NodeJS.Timeout | null = null;
  private frequentSyncHandle: NodeJS.Timeout | null = null;
  private isRunning = false;
  private lastScheduledRunDate: string | null = null;
  private lastFrequentSyncAt: Date | null = null;

  constructor() {
    console.log('⏰ Fred Sync Scheduler initialized');
    this.initializeTasks();
  }

  private initializeTasks(): void {
    this.tasks.set('items', {
      name: 'Fred Items Sync',
      syncFunction: () => fredItemSyncService.syncItems()
    });

    // 'stock' is a legacy alias — redirects to priceStock (ProductInventoryPricing endpoint)
    this.tasks.set('stock', {
      name: 'Fred Price & Stock Sync (ProductInventoryPricing) [via legacy stock alias]',
      syncFunction: () => fredPriceStockSyncService.syncPriceAndStock()
    });

    this.tasks.set('suppliers', {
      name: 'Fred Suppliers Sync',
      syncFunction: () => fredSupplierSyncService.syncSuppliers()
    });

    this.tasks.set('supplierItems', {
      name: 'Fred Supplier Items Sync (Reorder Codes)',
      syncFunction: () => fredSupplierItemSyncService.syncSupplierItems()
    });

    this.tasks.set('invoices', {
      name: 'Fred Invoices Sync',
      syncFunction: () => fredInvoiceSyncService.syncInvoicesReceived()
    });

    this.tasks.set('categories', {
      name: 'Fred Categories/Departments Sync',
      syncFunction: () => fredCategorySyncService.syncCategoriesAndDepartments()
    });

    // 'price' is a legacy alias — redirects to priceStock (ProductInventoryPricing endpoint)
    this.tasks.set('price', {
      name: 'Fred Price & Stock Sync (ProductInventoryPricing) [via legacy price alias]',
      syncFunction: () => fredPriceStockSyncService.syncPriceAndStock()
    });

    // Primary frequent sync: lightweight REST endpoint (no async polling)
    this.tasks.set('priceStock', {
      name: 'Fred Price & Stock Sync (ProductInventoryPricing)',
      syncFunction: () => fredPriceStockSyncService.syncPriceAndStock()
    });
  }

  private getAESTDate(): Date {
    const now = new Date();
    const aestOffset = 10 * 60;
    const utcMs = now.getTime() + (now.getTimezoneOffset() * 60000);
    return new Date(utcMs + (aestOffset * 60000));
  }

  private getAESTTimeString(): string {
    const aest = this.getAESTDate();
    return `${aest.getHours().toString().padStart(2, '0')}:${aest.getMinutes().toString().padStart(2, '0')}`;
  }

  private getAESTDayOfWeek(): number {
    return this.getAESTDate().getDay();
  }

  private getAESTDateString(): string {
    const aest = this.getAESTDate();
    return `${aest.getFullYear()}-${(aest.getMonth() + 1).toString().padStart(2, '0')}-${aest.getDate().toString().padStart(2, '0')}`;
  }

  private async isInAfterHoursWindow(): Promise<boolean> {
    const settings = await storage.getFredSyncSettings();
    if (!settings) return false;

    const aest = this.getAESTDate();
    const currentHour = aest.getHours();

    const startHour = settings.autoSyncStartHour ?? 20;
    const endHour = settings.autoSyncEndHour ?? 7;

    if (startHour > endHour) {
      return currentHour >= startHour || currentHour < endHour;
    }
    return currentHour >= startHour && currentHour < endHour;
  }

  async start(): Promise<void> {
    if (this.isRunning) {
      console.log('⚠️ Fred Sync Scheduler is already running');
      return;
    }

    console.log('🚀 Starting Fred Sync Scheduler');
    this.isRunning = true;

    const settings = await storage.getFredSyncSettings();
    if (!settings || !settings.enabled) {
      console.log('⚠️ Fred sync is disabled in settings');
      return;
    }

    if (settings.orderSweepEnabled) {
      await fredOrderSweepService.start();
    } else {
      await fredOrderSweepService.stop();
    }

    this.schedulerHandle = setInterval(async () => {
      await this.checkAndRunScheduledSync();
    }, 60000);

    this.frequentSyncHandle = setInterval(async () => {
      await this.checkAndRunFrequentSync();
    }, 60000);

    console.log('✅ Fred Sync Scheduler started - checking every minute for scheduled syncs');
  }

  private async checkAndRunScheduledSync(): Promise<void> {
    try {
      const settings = await storage.getFredSyncSettings();
      if (!settings || !settings.enabled) return;

      const frequency = (settings as any).scheduledSyncFrequency || 'off';
      if (frequency === 'off') return;

      const scheduledTime = (settings as any).scheduledSyncTime || '02:00';
      const scheduledDay = (settings as any).scheduledSyncDay ?? 1;
      const currentDay = this.getAESTDayOfWeek();
      const currentDate = this.getAESTDateString();

      if (this.lastScheduledRunDate === currentDate) return;

      const aest = this.getAESTDate();
      const currentMinutes = aest.getHours() * 60 + aest.getMinutes();
      const [schedH, schedM] = scheduledTime.split(':').map(Number);
      const scheduledMinutes = schedH * 60 + schedM;
      if (Math.abs(currentMinutes - scheduledMinutes) > 1) return;

      if (frequency === 'weekly' && currentDay !== scheduledDay) return;

      const inWindow = await this.isInAfterHoursWindow();
      if (!inWindow) {
        console.log(`⏭️ Scheduled sync skipped — not in after-hours window (AEST ${this.getAESTTimeString()})`);
        return;
      }

      console.log(`⏰ Scheduled sync triggered at ${scheduledTime} AEST (${frequency})`);
      this.lastScheduledRunDate = currentDate;

      // Daily scheduled sync runs items (delta) + supplierItems + categories + invoices + suppliers
      // priceStock is excluded (runs on its own frequent interval)
      const rawFields: string[] = (settings as any).scheduledSyncFields || ['items', 'supplierItems', 'suppliers', 'categories', 'invoices'];
      const FREQUENT_SYNC_FIELDS = new Set(['stock', 'price', 'priceStock']);
      const fields = rawFields.filter(f => !FREQUENT_SYNC_FIELDS.has(f));

      await this.runPartialSync(fields);

      // Expanding lookback passes — run after the standard 24h delta to cover the full catalogue
      // Each pass uses a wider lastUpdated window to fetch a different slice of the 5k-cap API.
      if (fields.includes('items')) {
        await this.runExpandingLookbackPasses();
      }

      await storage.updateFredSyncSettings({
        ...settings,
        lastScheduledSyncAt: new Date() as any
      } as any);

    } catch (error) {
      console.error('❌ Error in scheduled sync check:', error);
    }
  }

  private async checkAndRunFrequentSync(): Promise<void> {
    try {
      const settings = await storage.getFredSyncSettings();
      if (!settings || !settings.enabled) return;

      const inWindow = await this.isInAfterHoursWindow();
      if (!inWindow) return;

      const intervalHours = settings.frequentSyncIntervalHours ?? 6;
      const minIntervalMs = intervalHours * 60 * 60 * 1000;

      const now = Date.now();
      if (this.lastFrequentSyncAt && now - this.lastFrequentSyncAt.getTime() < minIntervalMs) return;

      this.lastFrequentSyncAt = new Date();
      console.log(`⏰ Frequent SOH+Price sync triggered at AEST ${this.getAESTTimeString()} (interval: ${intervalHours}h)`);

      await this.runPartialSync(['priceStock']);

    } catch (error) {
      console.error('❌ Error in frequent sync check:', error);
    }
  }

  private async runExpandingLookbackPasses(): Promise<void> {
    const windows: Array<{ label: string; days: number | null }> = [
      { label: '7d', days: 7 },
      { label: '30d', days: 30 },
      { label: '90d', days: 90 },
      { label: '365d', days: 365 },
      { label: 'full', days: null },
    ];

    for (const win of windows) {
      try {
        const lastUpdated = win.days != null
          ? new Date(Date.now() - win.days * 24 * 60 * 60 * 1000).toISOString()
          : undefined;
        console.log(`🔭 [Lookback] Starting ${win.label} pass (lastUpdated=${lastUpdated ?? 'none — full sync'})`);
        const result = await fredItemSyncService.syncItems(win.days === null, undefined, lastUpdated);
        console.log(`✅ [Lookback] ${win.label} pass: processed=${result.itemsProcessed} success=${result.success}`);
      } catch (err) {
        console.error(`❌ [Lookback] ${win.label} pass failed:`, err instanceof Error ? err.message : String(err));
      }
    }
  }

  async stop(): Promise<void> {
    if (!this.isRunning) return;

    console.log('🛑 Stopping Fred Sync Scheduler');

    await fredOrderSweepService.stop();

    if (this.schedulerHandle) {
      clearInterval(this.schedulerHandle);
      this.schedulerHandle = null;
    }

    if (this.frequentSyncHandle) {
      clearInterval(this.frequentSyncHandle);
      this.frequentSyncHandle = null;
    }

    this.isRunning = false;
    console.log('✅ Fred Sync Scheduler stopped');
  }

  async runManualSync(dataType: string): Promise<any> {
    // Task keys are stored with their original casing (e.g. 'priceStock', 'supplierItems').
    // Try exact match first, then fall back to a case-insensitive search.
    let task = this.tasks.get(dataType);
    if (!task) {
      const lower = dataType.toLowerCase();
      for (const [key, t] of this.tasks.entries()) {
        if (key.toLowerCase() === lower) {
          task = t;
          break;
        }
      }
    }

    if (!task) {
      throw new Error(`Unknown sync type: ${dataType}`);
    }

    console.log(`🔄 Running manual sync for ${task.name}...`);
    return task.syncFunction();
  }

  async runPartialSync(fields: string[]): Promise<Record<string, any>> {
    console.log(`🔄 Running partial sync for fields: ${fields.join(', ')}`);
    const results: Record<string, any> = {};

    for (const field of fields) {
      // Try exact match first, then case-insensitive fallback (handles camelCase keys from persisted settings)
      let task = this.tasks.get(field);
      if (!task) {
        const lower = field.toLowerCase();
        for (const [key, t] of this.tasks.entries()) {
          if (key.toLowerCase() === lower) { task = t; break; }
        }
      }
      if (task) {
        try {
          console.log(`🔄 Syncing ${task.name}...`);
          results[field] = await task.syncFunction();
          console.log(`✅ ${task.name} completed`);
        } catch (error) {
          results[field] = {
            success: false,
            error: error instanceof Error ? error.message : 'Unknown error'
          };
          console.error(`❌ ${task.name} failed:`, error);
        }
      }
    }

    return results;
  }

  async runFullSync(): Promise<{ results: Record<string, any> }> {
    console.log('🔄 Running full Fred sync...');
    const allFields = Array.from(this.tasks.keys());
    const results = await this.runPartialSync(allFields);
    return { results };
  }

  getStatus(): {
    isRunning: boolean;
    tasks: Array<{
      name: string;
      taskKey: string;
    }>;
  } {
    const taskStatus = Array.from(this.tasks.entries()).map(([key, task]) => ({
      name: task.name,
      taskKey: key
    }));

    return {
      isRunning: this.isRunning,
      tasks: taskStatus
    };
  }

  async updateSettings(): Promise<void> {
    const settings = await storage.getFredSyncSettings();
    if (!settings) return;

    if (this.isRunning) {
      await this.stop();
      await this.start();
    }
  }
}

export const fredSyncScheduler = new FredSyncScheduler();

setTimeout(async () => {
  const settings = await storage.getFredSyncSettings();
  if (settings?.enabled && settings?.autoSyncEnabled) {
    fredSyncScheduler.start().catch(error => {
      console.error('Failed to start Fred sync scheduler:', error);
    });
  }
}, 5000);
