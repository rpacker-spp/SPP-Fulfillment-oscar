import { storage } from '../storage';
import { fredOrderSyncService } from './fred-order-sync-service';
import { toZonedTime, format } from 'date-fns-tz';

/**
 * Fred Order Sweep Service
 * 
 * Monitors BigCommerce orders for status changes to "Shipped" or "Completed"
 * and automatically triggers Fred POS sync with AEST timezone support
 */
export class FredOrderSweepService {
  private isRunning = false;
  private sweepInterval: NodeJS.Timeout | null = null;
  private readonly AEST_TIMEZONE = 'Australia/Sydney';

  /**
   * Start the sweep service with configured interval
   */
  async start(): Promise<void> {
    const settings = await storage.getFredSyncSettings();
    
    if (!settings || !settings.orderSweepEnabled) {
      console.log('📋 Fred Order Sweep: Service is disabled');
      return;
    }

    if (this.sweepInterval) {
      console.log('📋 Fred Order Sweep: Service already running');
      return;
    }

    const intervalMinutes = settings.orderSweepIntervalMinutes || 15;
    const intervalMs = intervalMinutes * 60 * 1000;

    console.log(`📋 Fred Order Sweep: Starting service (interval: ${intervalMinutes} minutes)`);

    // Run initial sweep
    await this.runSweep();

    // Schedule periodic sweeps
    this.sweepInterval = setInterval(async () => {
      await this.runSweep();
    }, intervalMs);
  }

  /**
   * Stop the sweep service
   */
  async stop(): Promise<void> {
    if (this.sweepInterval) {
      clearInterval(this.sweepInterval);
      this.sweepInterval = null;
      console.log('📋 Fred Order Sweep: Service stopped');
    }
  }

  /**
   * Run a single sweep operation
   */
  async runSweep(): Promise<{
    checked: number;
    synced: number;
    failed: number;
    skipped: number;
  }> {
    if (this.isRunning) {
      console.log('📋 Fred Order Sweep: Sweep already in progress, skipping');
      return { checked: 0, synced: 0, failed: 0, skipped: 0 };
    }

    this.isRunning = true;
    const results = {
      checked: 0,
      synced: 0,
      failed: 0,
      skipped: 0
    };

    try {
      const settings = await storage.getFredSyncSettings();
      
      if (!settings?.orderSweepEnabled) {
        return results;
      }

      const targetStatuses = settings.syncOrderStatuses || ['Shipped', 'Completed'];
      console.log(`📋 Fred Order Sweep: Checking orders with statuses: ${targetStatuses.join(', ')}`);

      // Get orders from last sync time or last 24 hours
      const syncFromDate = settings.syncFromDate || this.get24HoursAgo();
      
      // Get all orders matching the target statuses
      const allOrders = await storage.getAllOrders();
      const eligibleOrders = allOrders.filter((order: any) => {
        const orderDate = order.dateCreated ? new Date(order.dateCreated) : null;
        const isInDateRange = !orderDate || orderDate >= syncFromDate;
        const hasTargetStatus = targetStatuses.includes(order.orderStatus || '');
        
        return isInDateRange && hasTargetStatus;
      });

      results.checked = eligibleOrders.length;
      console.log(`📋 Fred Order Sweep: Found ${eligibleOrders.length} eligible orders`);

      // Check if we're in the sync window (AEST timezone)
      const inSyncWindow = await this.isInSyncWindow();
      const aestTime = this.getAESTTime();
      
      if (!inSyncWindow) {
        console.log(`⏰ Fred Order Sweep: Outside sync window (AEST: ${aestTime}) - marking orders as pending`);
      }

      // Check each order's sync status
      for (const order of eligibleOrders) {
        try {
          // Check if already synced successfully
          const syncLog = await storage.getFredOrderSyncLogByOrderId(order.bigcommerceOrderId);
          
          if (syncLog?.syncStatus === 'success') {
            results.skipped++;
            continue;
          }

          // If outside sync window, mark as pending instead of syncing
          if (!inSyncWindow) {
            // Create or update sync log as pending
            if (!syncLog || syncLog.syncStatus !== 'pending') {
              await storage.createFredOrderSyncLog({
                bigcommerceOrderId: order.bigcommerceOrderId,
                syncStatus: 'pending',
                errorMessage: `Pending sync - outside sync window (AEST: ${aestTime})`
              });
              console.log(`⏸️  Order ${order.bigcommerceOrderId} marked as pending (outside sync window)`);
            }
            results.skipped++;
            continue;
          }

          // Attempt to sync the order (within sync window)
          console.log(`📋 Fred Order Sweep: Syncing order ${order.bigcommerceOrderId}`);
          const syncResult = await fredOrderSyncService.syncOrder(order.bigcommerceOrderId);

          if (syncResult.success) {
            results.synced++;
          } else if (syncResult.unmappedSkus) {
            results.skipped++;
          } else {
            results.failed++;
          }

          // Small delay between orders
          await this.sleep(200);

        } catch (error) {
          console.error(`📋 Fred Order Sweep: Error syncing order ${order.bigcommerceOrderId}:`, error);
          results.failed++;
        }
      }

      console.log(`📋 Fred Order Sweep: Complete - Checked: ${results.checked}, Synced: ${results.synced}, Failed: ${results.failed}, Skipped: ${results.skipped}`);
      
      // Update sync status
      await storage.updateFredSyncStatus('order_sweep', {
        lastSyncedAt: new Date(),
        lastSuccessfulSync: new Date(),
        recordCount: results.synced,
        syncStatus: 'success'
      });

    } catch (error) {
      console.error('📋 Fred Order Sweep: Error during sweep:', error);
      
      await storage.updateFredSyncStatus('order_sweep', {
        lastSyncedAt: new Date(),
        lastFailedSync: new Date(),
        lastError: String(error),
        syncStatus: 'failed'
      });
    } finally {
      this.isRunning = false;
    }

    return results;
  }

  /**
   * Check if current AEST time is within sync window
   */
  private async isInSyncWindow(): Promise<boolean> {
    const settings = await storage.getFredSyncSettings();
    if (!settings) return false;

    const now = new Date();
    const aestTime = toZonedTime(now, this.AEST_TIMEZONE);
    const currentHour = aestTime.getHours();

    const startHour = settings.autoSyncStartHour || 20; // 8pm
    const endHour = settings.autoSyncEndHour || 7; // 7am

    // Handle overnight window (e.g., 8pm to 7am)
    if (startHour > endHour) {
      return currentHour >= startHour || currentHour < endHour;
    }
    // Handle same-day window (e.g., 9am to 5pm)
    return currentHour >= startHour && currentHour < endHour;
  }

  /**
   * Get current AEST time formatted
   */
  private getAESTTime(): string {
    const now = new Date();
    const aestTime = toZonedTime(now, this.AEST_TIMEZONE);
    return format(aestTime, 'yyyy-MM-dd HH:mm:ss zzz', { timeZone: this.AEST_TIMEZONE });
  }

  /**
   * Get date 24 hours ago as default sweep window
   */
  private get24HoursAgo(): Date {
    const date = new Date();
    date.setHours(date.getHours() - 24);
    return date;
  }

  /**
   * Sleep helper
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Check if service is ready to run
   */
  async isReady(): Promise<boolean> {
    const settings = await storage.getFredSyncSettings();
    return !!(settings?.orderSweepEnabled && settings?.orderSyncEnabled);
  }

  /**
   * Get service status
   */
  getStatus(): {
    running: boolean;
    hasInterval: boolean;
  } {
    return {
      running: this.isRunning,
      hasInterval: !!this.sweepInterval
    };
  }
}

// Export singleton instance
export const fredOrderSweepService = new FredOrderSweepService();
