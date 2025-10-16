import { fredItemSyncService } from './fred-item-sync-service';
import { fredSupplierSyncService } from './fred-supplier-sync-service';
import { fredStockSyncService } from './fred-stock-sync-service';
import { fredInvoiceSyncService } from './fred-invoice-sync-service';
import { fredCategorySyncService } from './fred-category-sync-service';
import { fredOrderSweepService } from './fred-order-sweep-service';
import { storage } from '../storage';

interface ScheduledTask {
  name: string;
  interval: number; // milliseconds
  lastRun: Date | null;
  isRunning: boolean;
  enabled: boolean;
  syncFunction: () => Promise<any>;
}

export class FredSyncScheduler {
  private tasks: Map<string, ScheduledTask> = new Map();
  private intervalHandles: Map<string, NodeJS.Timeout> = new Map();
  private isRunning = false;

  constructor() {
    console.log('⏰ Fred Sync Scheduler initialized');
    this.initializeTasks();
  }

  private initializeTasks(): void {
    // Define sync tasks with default intervals
    this.tasks.set('items', {
      name: 'Fred Items Sync',
      interval: 60 * 60 * 1000, // 1 hour
      lastRun: null,
      isRunning: false,
      enabled: false,
      syncFunction: () => fredItemSyncService.syncItems()
    });

    this.tasks.set('stock', {
      name: 'Fred Stock Sync',
      interval: 60 * 60 * 1000, // 1 hour
      lastRun: null,
      isRunning: false,
      enabled: false,
      syncFunction: () => fredStockSyncService.syncStockLevels()
    });

    this.tasks.set('suppliers', {
      name: 'Fred Suppliers Sync',
      interval: 24 * 60 * 60 * 1000, // 24 hours
      lastRun: null,
      isRunning: false,
      enabled: false,
      syncFunction: () => fredSupplierSyncService.syncSuppliers()
    });

    this.tasks.set('invoices', {
      name: 'Fred Invoices Sync',
      interval: 60 * 60 * 1000, // 1 hour
      lastRun: null,
      isRunning: false,
      enabled: false,
      syncFunction: () => fredInvoiceSyncService.syncInvoicesReceived()
    });

    this.tasks.set('categories', {
      name: 'Fred Categories/Departments Sync',
      interval: 24 * 60 * 60 * 1000, // 24 hours
      lastRun: null,
      isRunning: false,
      enabled: false,
      syncFunction: () => fredCategorySyncService.syncCategoriesAndDepartments()
    });
  }

  async start(): Promise<void> {
    if (this.isRunning) {
      console.log('⚠️ Fred Sync Scheduler is already running');
      return;
    }

    console.log('🚀 Starting Fred Sync Scheduler');
    this.isRunning = true;

    // Load settings
    const settings = await storage.getFredSyncSettings();
    if (!settings || !settings.enabled) {
      console.log('⚠️ Fred sync is disabled in settings');
      return;
    }

    // Enable tasks based on settings
    this.tasks.get('items')!.enabled = settings.itemSyncEnabled || false;
    this.tasks.get('stock')!.enabled = settings.stockSyncEnabled || false;
    this.tasks.get('suppliers')!.enabled = settings.supplierSyncEnabled || false;
    this.tasks.get('invoices')!.enabled = settings.invoiceSyncEnabled || false;
    this.tasks.get('categories')!.enabled = settings.categorySyncEnabled || false;

    // Start/stop order sweep service based on settings
    if (settings.orderSweepEnabled) {
      await fredOrderSweepService.start();
    } else {
      await fredOrderSweepService.stop();
    }

    // Run initial sync for enabled tasks
    for (const [taskName, task] of this.tasks) {
      if (task.enabled) {
        console.log(`📋 Scheduling ${task.name} every ${this.formatInterval(task.interval)}`);
        
        // Run immediately on startup
        this.runTask(taskName).catch(error => {
          console.error(`❌ Initial sync failed for ${taskName}:`, error);
        });

        // Schedule recurring runs
        const handle = setInterval(() => {
          this.runTask(taskName).catch(error => {
            console.error(`❌ Scheduled sync failed for ${taskName}:`, error);
          });
        }, task.interval);

        this.intervalHandles.set(taskName, handle);
      }
    }

    console.log('✅ Fred Sync Scheduler started successfully');
  }

  async stop(): Promise<void> {
    if (!this.isRunning) {
      return;
    }

    console.log('🛑 Stopping Fred Sync Scheduler');

    // Stop order sweep service
    await fredOrderSweepService.stop();

    // Clear all intervals
    for (const [taskName, handle] of this.intervalHandles) {
      clearInterval(handle);
      console.log(`⏸️ Stopped scheduling for ${taskName}`);
    }

    this.intervalHandles.clear();
    this.isRunning = false;

    console.log('✅ Fred Sync Scheduler stopped');
  }

  async runTask(taskName: string): Promise<void> {
    const task = this.tasks.get(taskName);
    if (!task) {
      console.error(`❌ Unknown task: ${taskName}`);
      return;
    }

    if (!task.enabled) {
      console.log(`⏭️ Skipping disabled task: ${taskName}`);
      return;
    }

    if (task.isRunning) {
      console.log(`⏳ ${task.name} is already running, skipping...`);
      return;
    }

    try {
      task.isRunning = true;
      console.log(`🔄 Running ${task.name}...`);

      const result = await task.syncFunction();
      task.lastRun = new Date();

      if (result.success) {
        console.log(`✅ ${task.name} completed successfully`);
      } else {
        console.error(`❌ ${task.name} failed:`, result.error);
      }
    } catch (error) {
      console.error(`❌ Error running ${task.name}:`, error);
    } finally {
      task.isRunning = false;
    }
  }

  async runManualSync(dataType: string): Promise<any> {
    const taskName = dataType.toLowerCase();
    const task = this.tasks.get(taskName);
    
    if (!task) {
      throw new Error(`Unknown sync type: ${dataType}`);
    }

    console.log(`🔄 Running manual sync for ${task.name}...`);
    return task.syncFunction();
  }

  async runFullSync(): Promise<{
    results: Record<string, any>;
  }> {
    console.log('🔄 Running full Fred sync...');
    const results: Record<string, any> = {};

    // Run all enabled tasks
    for (const [taskName, task] of this.tasks) {
      if (task.enabled) {
        try {
          results[taskName] = await task.syncFunction();
        } catch (error) {
          results[taskName] = {
            success: false,
            error: error instanceof Error ? error.message : 'Unknown error'
          };
        }
      }
    }

    return { results };
  }

  getStatus(): {
    isRunning: boolean;
    tasks: Array<{
      name: string;
      enabled: boolean;
      interval: string;
      lastRun: Date | null;
      isRunning: boolean;
    }>;
  } {
    const taskStatus = Array.from(this.tasks.entries()).map(([key, task]) => ({
      name: task.name,
      enabled: task.enabled,
      interval: this.formatInterval(task.interval),
      lastRun: task.lastRun,
      isRunning: task.isRunning
    }));

    return {
      isRunning: this.isRunning,
      tasks: taskStatus
    };
  }

  private formatInterval(milliseconds: number): string {
    const minutes = Math.floor(milliseconds / (60 * 1000));
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (days > 0) {
      return `${days} day${days > 1 ? 's' : ''}`;
    } else if (hours > 0) {
      return `${hours} hour${hours > 1 ? 's' : ''}`;
    } else {
      return `${minutes} minute${minutes > 1 ? 's' : ''}`;
    }
  }

  async updateSettings(): Promise<void> {
    const settings = await storage.getFredSyncSettings();
    if (!settings) return;

    // Update task enabled status
    const itemsTask = this.tasks.get('items');
    if (itemsTask) itemsTask.enabled = settings.itemSyncEnabled || false;

    const stockTask = this.tasks.get('stock');
    if (stockTask) stockTask.enabled = settings.stockSyncEnabled || false;

    const suppliersTask = this.tasks.get('suppliers');
    if (suppliersTask) suppliersTask.enabled = settings.supplierSyncEnabled || false;

    const invoicesTask = this.tasks.get('invoices');
    if (invoicesTask) invoicesTask.enabled = settings.invoiceSyncEnabled || false;

    // If running, restart to apply new settings
    if (this.isRunning) {
      await this.stop();
      await this.start();
    }
  }
}

// Create and export singleton instance
export const fredSyncScheduler = new FredSyncScheduler();

// Start the scheduler on service initialization
setTimeout(async () => {
  const settings = await storage.getFredSyncSettings();
  if (settings?.enabled && settings?.autoSyncEnabled) {
    fredSyncScheduler.start().catch(error => {
      console.error('Failed to start Fred sync scheduler:', error);
    });
  }
}, 5000); // Delay startup by 5 seconds to ensure database is ready