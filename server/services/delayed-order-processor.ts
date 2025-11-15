/**
 * Delayed Order Processing System
 * 
 * Implements a three-tier delayed processing system:
 * 1. Immediate check (0 minutes): Create pending record
 * 2. First delay check (2 minutes): Check if order status has changed
 * 3. Fallback check (10 minutes): Final attempt to process order
 * 
 * This ensures invoices are sent only when orders are properly confirmed,
 * avoiding issues with declined PayPal orders or incomplete transactions.
 */

import { storage } from '../storage';

class DelayedOrderProcessor {
  private timers: Map<string, NodeJS.Timeout> = new Map();
  private isRunning = false;
  private checkInterval: NodeJS.Timeout | null = null;

  constructor() {
    console.log('🕐 Delayed Order Processor initialized');
  }

  start() {
    if (this.isRunning) {
      console.log('⚠️ Delayed Order Processor already running');
      return;
    }

    this.isRunning = true;
    console.log('🚀 Starting Delayed Order Processor');
    
    // Check for pending orders every 30 seconds
    this.checkInterval = setInterval(() => {
      this.processPendingOrders().catch(error => {
        console.error('❌ Error in delayed order processing:', error);
      });
    }, 30000);

    // Process any existing pending orders on startup
    this.processPendingOrders().catch(error => {
      console.error('❌ Error in initial pending order processing:', error);
    });
  }

  stop() {
    if (!this.isRunning) return;

    this.isRunning = false;
    console.log('⏹️ Stopping Delayed Order Processor');

    // Clear interval
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
    }

    // Clear all timers
    this.timers.forEach(timer => clearTimeout(timer));
    this.timers.clear();
  }

  /**
   * Create a pending order for delayed processing
   * Now uses 30-second checks (up to 3 attempts)
   */
  async createPendingOrder(orderId: string, currentStatus: string): Promise<void> {
    try {
      // Check if already exists
      const existing = await storage.getPendingOrderByOrderId(orderId);
      if (existing) {
        console.log(`⚠️ Pending order ${orderId} already exists - skipping creation`);
        return;
      }

      const now = new Date();
      const thirtySecondsLater = new Date(now.getTime() + 30 * 1000); // 30 seconds

      await storage.createPendingOrder({
        orderId,
        status: 'pending',
        initialOrderStatus: currentStatus,
        currentOrderStatus: currentStatus,
        nextCheckAt: thirtySecondsLater,
        checkAttempts: 0
      });

      console.log(`📝 Created pending order ${orderId} - first check scheduled for ${thirtySecondsLater.toISOString()}`);

      // Schedule immediate timer for 30-second check
      this.scheduleOrderCheck(orderId, thirtySecondsLater);

    } catch (error) {
      console.error(`❌ Error creating pending order ${orderId}:`, error);
    }
  }

  /**
   * Schedule a specific order check at a given time
   */
  private scheduleOrderCheck(orderId: string, checkTime: Date): void {
    const delay = checkTime.getTime() - Date.now();
    
    if (delay <= 0) {
      // Time has already passed, process immediately
      this.processSpecificOrder(orderId);
      return;
    }

    // Clear existing timer for this order
    const existingTimer = this.timers.get(orderId);
    if (existingTimer) {
      clearTimeout(existingTimer);
    }

    // Set new timer
    const timer = setTimeout(() => {
      this.processSpecificOrder(orderId);
      this.timers.delete(orderId);
    }, delay);

    this.timers.set(orderId, timer);
    console.log(`⏰ Scheduled check for order ${orderId} in ${Math.round(delay / 1000)} seconds`);
  }

  /**
   * Process all pending orders that are ready for checking
   */
  private async processPendingOrders(): Promise<void> {
    try {
      const pendingOrders = await storage.getPendingOrdersReadyForCheck();
      
      if (pendingOrders.length === 0) {
        return; // No orders to process
      }

      console.log(`🔄 Processing ${pendingOrders.length} pending orders`);

      for (const pendingOrder of pendingOrders) {
        await this.processSpecificOrder(pendingOrder.orderId);
      }

    } catch (error) {
      console.error('❌ Error processing pending orders:', error);
    }
  }

  /**
   * Process a specific order by checking its current status
   */
  private async processSpecificOrder(orderId: string): Promise<void> {
    try {
      const pendingOrder = await storage.getPendingOrderByOrderId(orderId);
      
      if (!pendingOrder || pendingOrder.status !== 'pending') {
        console.log(`⚠️ Order ${orderId} no longer pending - skipping`);
        return;
      }

      console.log(`🔍 Checking order ${orderId} (attempt ${(pendingOrder.checkAttempts || 0) + 1})`);

      // Special handling for incomplete_data status - check if data is now complete
      if (pendingOrder.status === 'incomplete_data') {
        try {
          const { fetchBigCommerceOrder } = await import('./invoice-service');
          const order = await fetchBigCommerceOrder(orderId);
          
          // Check if order now has complete data
          const hasBillingEmail = order.billing_address?.email;
          const hasProducts = order.products && order.products.length > 0;
          
          if (hasBillingEmail && hasProducts) {
            console.log(`✅ Order ${orderId} now has complete data - processing invoice`);
            await this.processConfirmedOrder(orderId, order.status);
            return;
          } else {
            // Still incomplete - check if we should try again
            const maxAttempts = 10; // More attempts for incomplete data (up to ~5 minutes)
            const currentAttempts = (pendingOrder.checkAttempts || 0) + 1;
            
            await storage.updatePendingOrder(pendingOrder.id, {
              checkAttempts: currentAttempts,
              lastCheckedAt: new Date()
            });
            
            if (currentAttempts >= maxAttempts) {
              console.log(`⚠️ Order ${orderId} still incomplete after ${maxAttempts} attempts (email: ${!!hasBillingEmail}, products: ${hasProducts ? order.products.length : 0})`);
              await this.markOrderCompleted(orderId, 'incomplete_data_max_attempts');
              return;
            }
            
            // Schedule next check in 30 seconds
            const nextCheck = new Date(Date.now() + 30 * 1000);
            await storage.updatePendingOrder(pendingOrder.id, {
              nextCheckAt: nextCheck
            });
            
            console.log(`⏳ Order ${orderId} still incomplete (email: ${!!hasBillingEmail}, products: ${hasProducts ? order.products.length : 0}), next check at ${nextCheck.toISOString()} (attempt ${currentAttempts}/${maxAttempts})`);
            this.scheduleOrderCheck(orderId, nextCheck);
            return;
          }
        } catch (error) {
          console.error(`❌ Error checking incomplete order ${orderId}:`, error);
          await this.handleFailedCheck(pendingOrder);
          return;
        }
      }

      // Regular pending order processing
      // Fetch current order status from BigCommerce
      const currentStatus = await this.fetchOrderStatus(orderId);
      
      if (!currentStatus) {
        // Order doesn't exist or can't be fetched - mark as completed with error
        console.log(`⚠️ Order ${orderId} could not be fetched - marking as completed`);
        await this.markOrderCompleted(orderId, 'order_not_found_or_invalid');
        return;
      }

      // Update current status
      await storage.updatePendingOrder(pendingOrder.id, {
        currentOrderStatus: currentStatus,
        checkAttempts: (pendingOrder.checkAttempts || 0) + 1,
        lastCheckedAt: new Date()
      });

      // Check if status has changed to a confirmed state
      const confirmedStatuses = ['Order Confirmed', 'Awaiting Payment', 'Awaiting Fulfillment', 'Awaiting Shipment', 'Shipped', 'Completed'];
      const isConfirmed = confirmedStatuses.includes(currentStatus);

      if (isConfirmed) {
        console.log(`✅ Order ${orderId} now confirmed (${currentStatus}) - processing invoice`);
        await this.processConfirmedOrder(orderId, currentStatus);
        return;
      }

      // Still not confirmed - check if we should try again
      const maxAttempts = 3; // 30s, 60s, 90s checks
      const currentAttempts = (pendingOrder.checkAttempts || 0) + 1;
      if (currentAttempts >= maxAttempts) {
        console.log(`⏰ Order ${orderId} reached max attempts (${maxAttempts}) - final status: ${currentStatus} - sweep will handle`);
        await this.markOrderCompleted(orderId, `max_attempts_reached_${currentStatus}`);
        return;
      }

      // Schedule next check in 30 seconds
      const nextCheck = new Date(Date.now() + 30 * 1000); // 30 seconds
      await storage.updatePendingOrder(pendingOrder.id, {
        nextCheckAt: nextCheck
      });

      console.log(`⏰ Order ${orderId} still ${currentStatus} - next check at ${nextCheck.toISOString()} (attempt ${currentAttempts}/${maxAttempts})`);
      this.scheduleOrderCheck(orderId, nextCheck);

    } catch (error) {
      console.error(`❌ Error processing order ${orderId}:`, error);
      const pendingOrder = await storage.getPendingOrderByOrderId(orderId);
      if (pendingOrder) {
        await this.handleFailedCheck(pendingOrder);
      }
    }
  }

  /**
   * Process a confirmed order by creating and sending invoice
   */
  private async processConfirmedOrder(orderId: string, status: string): Promise<void> {
    try {
      const { sendInvoice } = await import('./invoice-service');
      const result = await sendInvoice(orderId, undefined, undefined, true); // allowDraft=true

      if (result.success) {
        console.log(`📧 Successfully sent invoice for order ${orderId} (${status})`);
        await this.markOrderCompleted(orderId, `confirmed_${status}`);
      } else {
        console.error(`❌ Failed to send invoice for order ${orderId}:`, result.message);
        await this.markOrderCompleted(orderId, `failed_${result.message?.substring(0, 50) || 'unknown'}`);
      }

    } catch (error) {
      console.error(`❌ Error sending invoice for order ${orderId}:`, error);
      const errorMessage = error instanceof Error ? error.message : String(error);
      await this.markOrderCompleted(orderId, `error_${errorMessage?.substring(0, 50) || 'unknown'}`);
    }
  }

  /**
   * Fetch order status from BigCommerce API
   */
  private async fetchOrderStatus(orderId: string): Promise<string | null> {
    try {
      const storeHash = process.env.BIGCOMMERCE_STORE_HASH;
      const accessToken = process.env.BIGCOMMERCE_ACCESS_TOKEN;

      if (!storeHash || !accessToken) {
        throw new Error('BigCommerce credentials not configured');
      }

      // Validate order ID format
      if (!orderId || orderId.trim() === '') {
        console.error(`❌ Invalid order ID: empty or null`);
        return null;
      }

      const response = await fetch(
        `https://api.bigcommerce.com/stores/${storeHash}/v2/orders/${orderId}`,
        {
          headers: {
            'X-Auth-Token': accessToken,
            'Accept': 'application/json'
          }
        }
      );

      if (!response.ok) {
        // Handle specific error cases
        if (response.status === 404) {
          console.log(`⚠️ Order ${orderId} not found in BigCommerce (404) - likely deleted or invalid`);
          return null;
        }
        if (response.status === 400) {
          console.log(`⚠️ Bad request for order ${orderId} (400) - invalid order ID format`);
          return null;
        }
        if (response.status === 401 || response.status === 403) {
          console.error(`❌ Authentication error for order ${orderId} (${response.status}) - check API credentials`);
          throw new Error(`Authentication failed: ${response.statusText}`);
        }
        
        // Log the full error response for debugging
        const errorText = await response.text();
        console.error(`❌ BigCommerce API error for order ${orderId}: ${response.status} ${response.statusText}`, errorText);
        throw new Error(`BigCommerce API error: ${response.status}`);
      }

      const order = await response.json();
      return order.status || null;

    } catch (error) {
      // Only log errors that are unexpected (not 400/404 which are handled above)
      if (error instanceof Error && !error.message.includes('404') && !error.message.includes('400')) {
        console.error(`❌ Error fetching order status for ${orderId}:`, error);
      }
      return null;
    }
  }

  /**
   * Handle a failed check attempt
   */
  private async handleFailedCheck(pendingOrder: any): Promise<void> {
    const maxAttempts = 3;
    if ((pendingOrder.checkAttempts || 0) + 1 >= maxAttempts) {
      await this.markOrderCompleted(pendingOrder.orderId, 'failed_max_attempts');
      console.log(`⚠️ Order ${pendingOrder.orderId} failed after ${maxAttempts} attempts - marked as completed`);
    } else {
      // Schedule retry in 30 seconds
      const retryTime = new Date(Date.now() + 30 * 1000);
      await storage.updatePendingOrder(pendingOrder.id, {
        nextCheckAt: retryTime,
        checkAttempts: (pendingOrder.checkAttempts || 0) + 1
      });
      this.scheduleOrderCheck(pendingOrder.orderId, retryTime);
    }
  }

  /**
   * Mark order as completed and remove from pending queue
   */
  private async markOrderCompleted(orderId: string, processedVia: string): Promise<void> {
    await storage.markPendingOrderCompleted(orderId, processedVia);
    
    // Clear any scheduled timer
    const timer = this.timers.get(orderId);
    if (timer) {
      clearTimeout(timer);
      this.timers.delete(orderId);
    }

    console.log(`✅ Order ${orderId} processing completed via: ${processedVia}`);
  }

  /**
   * Get status of the processor
   */
  getStatus() {
    return {
      isRunning: this.isRunning,
      activeTimers: this.timers.size,
      uptime: this.isRunning ? Date.now() : 0
    };
  }
}

export const delayedOrderProcessor = new DelayedOrderProcessor();