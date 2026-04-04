import { storage } from '../storage';
import { fredOrderSyncService } from './fred-order-sync-service';

/**
 * Fred Order Sweep Service
 * 
 * Monitors BigCommerce orders for status changes to "Shipped" or "Completed"
 * and automatically triggers Fred POS sync with AEST timezone support
 */
export class FredOrderSweepService {
  private isRunning = false;
  private sweepInterval: NodeJS.Timeout | null = null;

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

      const targetStatuses = settings.syncOrderStatuses || ['Shipped', 'External Delivery Completed'];
      const minOrderId = settings.minOrderId ?? null;
      console.log(`📋 Fred Order Sweep: Checking orders with statuses: ${targetStatuses.join(', ')}${minOrderId !== null ? `, min order ID: ${minOrderId}` : ''}`);

      // Get orders from last sync time or last 24 hours
      const syncFromDate = settings.syncFromDate || this.get24HoursAgo();
      
      // Get all orders matching the target statuses
      const allOrders = await storage.getAllOrders();
      let eligibleOrders = allOrders.filter((order: any) => {
        const orderDate = order.dateCreated ? new Date(order.dateCreated) : null;
        const isInDateRange = !orderDate || orderDate >= syncFromDate;
        const hasTargetStatus = targetStatuses.includes(order.orderStatus || '');
        
        return isInDateRange && hasTargetStatus;
      });

      // Filter out orders below the minimum order ID threshold
      if (minOrderId !== null) {
        const beforeCount = eligibleOrders.length;
        eligibleOrders = eligibleOrders.filter((order: any) =>
          parseInt(order.bigcommerceOrderId, 10) >= minOrderId
        );
        const blockedCount = beforeCount - eligibleOrders.length;
        if (blockedCount > 0) {
          results.skipped += blockedCount;
          console.log(`📋 Fred Order Sweep: Skipped ${blockedCount} orders below minimum order ID ${minOrderId}`);
        }
      }

      results.checked = eligibleOrders.length;
      console.log(`📋 Fred Order Sweep: Found ${eligibleOrders.length} eligible orders`);

      // Check each order's sync status — orders are synced immediately regardless of time of day
      for (const order of eligibleOrders) {
        try {
          // Check if already synced successfully
          const syncLog = await storage.getFredOrderSyncLogByOrderId(order.bigcommerceOrderId);
          
          if (syncLog?.syncStatus === 'success') {
            results.skipped++;
            continue;
          }

          // Attempt to sync the order immediately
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
