import { storage } from '../storage';

export interface SweepConfiguration {
  enabled: boolean;
  intervalMinutes: number;
  maxOrdersPerSweep: number;
  lookbackDays: number;
  rateLimitMs: number;
}

export interface SweepResult {
  sweepId: string;
  timestamp: Date;
  ordersChecked: number;
  invoicesCreated: number;
  errors: number;
  processingTimeMs: number;
  errorDetails: string[];
}

export class InvoiceSweepService {
  private static instance: InvoiceSweepService;
  private sweepTimer: NodeJS.Timeout | null = null;
  private isRunning: boolean = false;
  private lastSweepTime: Date | null = null;

  static getInstance(): InvoiceSweepService {
    if (!InvoiceSweepService.instance) {
      InvoiceSweepService.instance = new InvoiceSweepService();
    }
    return InvoiceSweepService.instance;
  }

  /**
   * Start the periodic sweep job
   */
  async start(): Promise<void> {
    console.log('🧹 Starting Invoice Sweep Service...');

    try {
      const config = await this.getSweepConfiguration();
      
      if (!config.enabled) {
        console.log('⏸️ Invoice sweep is disabled by configuration');
        return;
      }

      // Stop any existing timer
      this.stop();

      // Validate configuration before scheduling
      const intervalMs = config.intervalMinutes * 60 * 1000;
      if (intervalMs < 60000) { // Minimum 1 minute
        console.error('❌ Invalid sweep interval, aborting schedule');
        return;
      }

      // Schedule the periodic sweep
      this.sweepTimer = setInterval(() => {
        this.performSweep().catch(error => {
          console.error('❌ Error in periodic sweep:', error);
        });
      }, intervalMs);

      console.log(`✅ Invoice sweep scheduled every ${config.intervalMinutes} minutes`);

      // Run initial sweep after 2 minutes to allow system to stabilize
      setTimeout(() => {
        this.performSweep().catch(error => {
          console.error('❌ Error in initial sweep:', error);
        });
      }, 2 * 60 * 1000);

    } catch (error) {
      console.error('❌ Failed to start invoice sweep service:', error);
    }
  }

  /**
   * Stop the periodic sweep job
   */
  stop(): void {
    if (this.sweepTimer) {
      clearInterval(this.sweepTimer);
      this.sweepTimer = null;
      console.log('⏹️ Invoice sweep service stopped');
    }
  }

  /**
   * Safely parse integer with bounds checking and fallback
   */
  private safeParseInt(value: string | undefined, defaultValue: number, min: number, max: number): number {
    if (!value) return defaultValue;
    
    const parsed = parseInt(value, 10);
    if (isNaN(parsed)) {
      console.warn(`⚠️ Invalid configuration value "${value}", using default ${defaultValue}`);
      return defaultValue;
    }
    
    if (parsed < min || parsed > max) {
      console.warn(`⚠️ Configuration value ${parsed} out of bounds [${min}, ${max}], using default ${defaultValue}`);
      return defaultValue;
    }
    
    return parsed;
  }

  /**
   * Get sweep configuration from settings
   */
  private async getSweepConfiguration(): Promise<SweepConfiguration> {
    const settings = await Promise.all([
      storage.getInvoiceSetting('sweep_enabled'),
      storage.getInvoiceSetting('sweep_interval_minutes'),
      storage.getInvoiceSetting('sweep_max_orders'),
      storage.getInvoiceSetting('sweep_lookback_days'),
      storage.getInvoiceSetting('sweep_rate_limit_ms')
    ]);

    // Safely parse configuration with fallbacks for invalid values - handle JSON-encoded values
    const rawEnabled = settings[0]?.value;
    let enabled = false;
    if (rawEnabled) {
      // Handle various formats: 'true', '"true"', '"""true"""', true, etc.
      try {
        const parsed = JSON.parse(String(rawEnabled));
        enabled = parsed === true || parsed === 'true';
      } catch {
        // If JSON parsing fails, check string directly
        enabled = rawEnabled === 'true' || rawEnabled === true;
      }
    }
    const intervalMinutes = this.safeParseInt(String(settings[1]?.value || ''), 10, 1, 1440);
    const maxOrdersPerSweep = this.safeParseInt(String(settings[2]?.value || ''), 50, 1, 1000);
    const lookbackDays = this.safeParseInt(String(settings[3]?.value || ''), 7, 1, 90);
    const rateLimitMs = this.safeParseInt(String(settings[4]?.value || ''), 300, 0, 10000);

    return {
      enabled,
      intervalMinutes,
      maxOrdersPerSweep,
      lookbackDays,
      rateLimitMs
    };
  }

  /**
   * Perform a single sweep operation
   */
  async performSweep(): Promise<SweepResult> {
    if (this.isRunning) {
      console.log('⏳ Sweep already in progress, skipping this run');
      return {
        sweepId: `sweep-skipped-${Date.now()}`,
        timestamp: new Date(),
        ordersChecked: 0,
        invoicesCreated: 0,
        errors: 0,
        processingTimeMs: 0,
        errorDetails: ['Sweep already in progress']
      };
    }

    const startTime = Date.now();
    const sweepId = `sweep-${Date.now()}`;
    
    this.isRunning = true;
    this.lastSweepTime = new Date();

    console.log(`🧹 Starting invoice sweep: ${sweepId}`);

    try {
      const config = await this.getSweepConfiguration();

      if (!config.enabled) {
        console.log('⏸️ Sweep aborted - disabled by configuration');
        return {
          sweepId,
          timestamp: new Date(),
          ordersChecked: 0,
          invoicesCreated: 0,
          errors: 0,
          processingTimeMs: Date.now() - startTime,
          errorDetails: []
        };
      }

      // Calculate date range for sweep - use full days, not exact hours
      const endDate = new Date();
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - config.lookbackDays);
      // Set to beginning of day (midnight) to capture full day range
      startDate.setHours(0, 0, 0, 0);

      console.log(`🔍 Checking orders from ${startDate.toISOString()} to ${endDate.toISOString()}`);

      // Get orders without invoices
      const ordersWithoutInvoices = await storage.getOrdersWithoutInvoices(
        startDate,
        endDate,
        config.maxOrdersPerSweep
      );

      console.log(`📋 Found ${ordersWithoutInvoices.length} orders without invoices`);

      if (ordersWithoutInvoices.length === 0) {
        console.log('✅ No missing invoices found - sweep complete');
        return {
          sweepId,
          timestamp: new Date(),
          ordersChecked: 0,
          invoicesCreated: 0,
          errors: 0,
          processingTimeMs: Date.now() - startTime,
          errorDetails: []
        };
      }

      // Process orders
      const result = await this.processOrdersForInvoices(ordersWithoutInvoices, config, sweepId);

      console.log(`🎯 Sweep ${sweepId} completed: ${result.invoicesCreated} invoices created, ${result.errors} errors`);

      return result;

    } catch (error) {
      console.error(`❌ Sweep ${sweepId} failed:`, error);
      
      return {
        sweepId,
        timestamp: new Date(),
        ordersChecked: 0,
        invoicesCreated: 0,
        errors: 1,
        processingTimeMs: Date.now() - startTime,
        errorDetails: [error instanceof Error ? error.message : 'Unknown error']
      };
    } finally {
      this.isRunning = false;
    }
  }

  /**
   * Process orders to create missing invoices
   */
  private async processOrdersForInvoices(
    orders: any[],
    config: SweepConfiguration,
    sweepId: string
  ): Promise<SweepResult> {
    const result: SweepResult = {
      sweepId,
      timestamp: new Date(),
      ordersChecked: orders.length,
      invoicesCreated: 0,
      errors: 0,
      processingTimeMs: 0,
      errorDetails: []
    };

    const startTime = Date.now();

    try {
      // Import invoice service
      const { sendInvoice } = await import('./invoice-service');

      for (const order of orders) {
        try {
          // Skip SHOPIFY orders - they are excluded from invoicing
          // Note: Database returns column as bigcommerce_order_id (with underscores)
          const orderId = order.bigcommerce_order_id || order.bigcommerceOrderId;
          if (orderId?.startsWith('SHOPIFY-')) {
            console.log(`⏭️ Skipping SHOPIFY order ${orderId} - invoicing excluded`);
            continue;
          }
          
          // Skip eBay orders - they are excluded from invoicing
          const customerEmail = order.customerEmail || order.customer_email;
          if (customerEmail && customerEmail.toLowerCase().includes('@ebay.com')) {
            console.log(`⏭️ Skipping EBAY order ${orderId} - eBay email excluded (${customerEmail})`);
            continue;
          }
          
          // CRITICAL SAFETY CHECK: Skip orders older than 7 days to prevent sending outdated invoices
          const orderDate = new Date(order.dateCreated || order.date_created);
          const daysSinceOrder = Math.floor((Date.now() - orderDate.getTime()) / (1000 * 60 * 60 * 24));
          if (daysSinceOrder > 7) {
            console.log(`🚫 SKIPPING OLD ORDER ${orderId} - ${daysSinceOrder} days old (limit: 7 days) - order date: ${orderDate.toISOString()}`);
            continue;
          }
          
          // Skip incomplete orders - they shouldn't get invoices yet
          const orderStatus = order.orderStatus || order.order_status;
          if (!orderStatus || orderStatus.toLowerCase().includes('incomplete') || orderStatus.toLowerCase().includes('pending')) {
            console.log(`⏭️ Skipping INCOMPLETE order ${orderId} - order not complete (status: ${orderStatus})`);
            continue;
          }
          
          // Handle order processing based on status:
          // - "Awaiting Payment" = unpaid, needs invoice to prompt payment
          // - "Awaiting Fulfillment" = paid, needs invoice for receipt/records  
          // - "Completed" = fully processed, NEEDS invoice for records and accounting
          // - Geat2Go (geat2go3@) = ALWAYS process as UNPAID regardless of payment method
          const { isPaymentMethodPaid, isGeat2GoAccount } = await import('../utils/payment-status');
          const paymentMethod = order.paymentMethod || order.payment_method;
          
          // 🎯 CRITICAL: Geat2Go orders (geat2go3@) ALWAYS get invoices marked as UNPAID
          if (isGeat2GoAccount(customerEmail)) {
            console.log(`✅ Processing GEAT2GO order ${orderId} - always UNPAID (email: ${customerEmail})`);
          }
          // 🔧 Process completed orders - they need invoices for customer records
          else if (orderStatus.toLowerCase().includes('completed')) {
            console.log(`✅ Processing COMPLETED order ${orderId} - needs invoice for records (status: ${orderStatus})`);
            // Skip payment method checks for completed orders - they always need invoices
          }
          // 🔧 CRITICAL: For Shipped/Awaiting Fulfillment/Awaiting Shipment - check payment method type
          // Manual payment methods (30-day accounts) might still be awaiting payment even when shipped
          else if (
            orderStatus.toLowerCase().includes('shipped') ||
            orderStatus.toLowerCase().includes('awaiting fulfillment') ||
            orderStatus.toLowerCase().includes('awaiting shipment')
          ) {
            // If paid by Credit Card/PayPal/etc, always process
            if (isPaymentMethodPaid(paymentMethod)) {
              console.log(`✅ Processing order ${orderId} - paid method (status: ${orderStatus}, payment: ${paymentMethod})`);
            }
            // If manual payment method (Cheque, Money Order, 30-day account), check history
            else {
              // Check if order WAS EVER "Awaiting Payment"
              const isCurrentlyAwaitingPayment = orderStatus.toLowerCase().includes('awaiting payment');
              let wasEverAwaitingPayment = isCurrentlyAwaitingPayment;
              
              if (!isCurrentlyAwaitingPayment) {
                const { storage } = await import('../storage');
                const webhookEvents = await storage.getWebhookEventsByOrderId(orderId);
                wasEverAwaitingPayment = webhookEvents.some(event => 
                  event.orderStatus?.toLowerCase().includes('awaiting payment')
                );
              }
              
              if (wasEverAwaitingPayment) {
                console.log(`⏭️ Skipping order ${orderId} - manual payment method still awaiting payment (status: ${orderStatus}, payment: ${paymentMethod})`);
                continue;
              }
              console.log(`✅ Processing order ${orderId} - manual payment completed (status: ${orderStatus}, payment: ${paymentMethod})`);
            }
          }
          // Process unpaid orders - check if order WAS EVER "Awaiting Payment" (even briefly)
          // This catches cheque/money order payments that auto-transition from "Awaiting Payment" → "Order Confirmed"
          else if (!isPaymentMethodPaid(paymentMethod)) {
            // Check current status first
            const isCurrentlyAwaitingPayment = orderStatus.toLowerCase().includes('awaiting payment');
            
            // If not currently awaiting payment, check webhook history
            let wasEverAwaitingPayment = isCurrentlyAwaitingPayment;
            if (!isCurrentlyAwaitingPayment) {
              const { storage } = await import('../storage');
              const webhookEvents = await storage.getWebhookEventsByOrderId(orderId);
              wasEverAwaitingPayment = webhookEvents.some(event => 
                event.orderStatus?.toLowerCase().includes('awaiting payment')
              );
            }
            
            if (!wasEverAwaitingPayment) {
              console.log(`⏭️ Skipping UNPAID order ${orderId} - never awaiting payment (status: ${orderStatus}, payment: ${paymentMethod})`);
              continue;
            }
            console.log(`✅ Processing UNPAID order ${orderId} - was awaiting payment (status: ${orderStatus}, payment: ${paymentMethod})`);
          }
          // Process other paid orders
          else {
            console.log(`✅ Processing PAID order ${orderId} - verified payment (status: ${orderStatus}, payment: ${paymentMethod})`);
          }
          
          const orderIdForLog = order.bigcommerce_order_id || order.bigcommerceOrderId;
          console.log(`📄 Processing order ${orderIdForLog} for invoice creation`);

          // Create invoice for order (draft mode)
          const orderIdForInvoice = order.bigcommerce_order_id || order.bigcommerceOrderId;
          const invoiceResult = await sendInvoice(
            orderIdForInvoice,
            undefined, // toEmail
            undefined, // ccEmail
            true,      // allowDraft
            'Sweep Service' // performedBy
          );

          if (invoiceResult.success) {
            result.invoicesCreated++;
            const orderIdForSuccess = order.bigcommerce_order_id || order.bigcommerceOrderId;
            console.log(`✅ Created invoice for order ${orderIdForSuccess}`);
          } else {
            result.errors++;
            const orderIdForError = order.bigcommerce_order_id || order.bigcommerceOrderId;
            const errorMsg = `Order ${orderIdForError}: ${invoiceResult.message || 'Unknown error'}`;
            result.errorDetails.push(errorMsg);
            console.error(`❌ Failed to create invoice for order ${orderIdForError}: ${invoiceResult.message}`);
          }

          // Rate limiting
          if (config.rateLimitMs > 0) {
            await new Promise(resolve => setTimeout(resolve, config.rateLimitMs));
          }

        } catch (error: any) {
          result.errors++;
          const orderIdForCatch = order.bigcommerce_order_id || order.bigcommerceOrderId;
          const errorMsg = `Order ${orderIdForCatch}: ${error.message}`;
          result.errorDetails.push(errorMsg);
          console.error(`❌ Error processing order ${orderIdForCatch}:`, error);
        }
      }

    } catch (error: any) {
      result.errors++;
      result.errorDetails.push(`Service error: ${error.message}`);
      console.error('❌ Error in sweep processing:', error);
    }

    result.processingTimeMs = Date.now() - startTime;
    return result;
  }

  /**
   * Get sweep status and statistics
   */
  getStatus(): {
    isRunning: boolean;
    lastSweepTime: Date | null;
    isEnabled: boolean;
    nextSweepIn?: number;
  } {
    return {
      isRunning: this.isRunning,
      lastSweepTime: this.lastSweepTime,
      isEnabled: this.sweepTimer !== null
    };
  }

  /**
   * Trigger manual sweep (admin only)
   */
  async triggerManualSweep(): Promise<SweepResult> {
    console.log('🔧 Manual sweep triggered by admin');
    return await this.performSweep();
  }

  /**
   * Update sweep configuration
   */
  async updateConfiguration(updates: Partial<SweepConfiguration>): Promise<void> {
    console.log('⚙️ Updating sweep configuration:', updates);

    const settingUpdates = [];
    
    if (updates.enabled !== undefined) {
      settingUpdates.push(storage.setInvoiceSetting('sweep_enabled', updates.enabled.toString()));
    }
    if (updates.intervalMinutes !== undefined) {
      settingUpdates.push(storage.setInvoiceSetting('sweep_interval_minutes', updates.intervalMinutes.toString()));
    }
    if (updates.maxOrdersPerSweep !== undefined) {
      settingUpdates.push(storage.setInvoiceSetting('sweep_max_orders', updates.maxOrdersPerSweep.toString()));
    }
    if (updates.lookbackDays !== undefined) {
      settingUpdates.push(storage.setInvoiceSetting('sweep_lookback_days', updates.lookbackDays.toString()));
    }
    if (updates.rateLimitMs !== undefined) {
      settingUpdates.push(storage.setInvoiceSetting('sweep_rate_limit_ms', updates.rateLimitMs.toString()));
    }

    await Promise.all(settingUpdates);

    // Restart service with new configuration if enabled
    if (updates.enabled !== false) {
      await this.start();
    } else if (updates.enabled === false) {
      this.stop();
    }
  }
}

export const invoiceSweepService = InvoiceSweepService.getInstance();