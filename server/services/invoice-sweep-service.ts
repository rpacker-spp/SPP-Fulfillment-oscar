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
   * Get the actual running status of the sweep service
   * This checks whether the timer is actually running, not just the config
   */
  getStatus(): {
    timerActive: boolean;
    isCurrentlyRunning: boolean;
    lastSweepTime: Date | null;
    timeSinceLastSweep: string | null;
  } {
    const lastSweep = this.lastSweepTime;
    let timeSinceLastSweep: string | null = null;
    
    if (lastSweep) {
      const diffMs = Date.now() - lastSweep.getTime();
      const diffMinutes = Math.floor(diffMs / 60000);
      const diffSeconds = Math.floor((diffMs % 60000) / 1000);
      timeSinceLastSweep = `${diffMinutes}m ${diffSeconds}s ago`;
    }
    
    return {
      timerActive: this.sweepTimer !== null,
      isCurrentlyRunning: this.isRunning,
      lastSweepTime: this.lastSweepTime,
      timeSinceLastSweep
    };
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
    const lookbackDays = this.safeParseInt(String(settings[3]?.value || ''), 30, 1, 90);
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

      // PHASE 1: Get orders without any invoice record
      const ordersWithoutInvoices = await storage.getOrdersWithoutInvoices(
        startDate,
        endDate,
        config.maxOrdersPerSweep
      );

      console.log(`📋 Found ${ordersWithoutInvoices.length} orders without invoices`);

      // PHASE 2: Get incomplete invoices (webhook created record but failed PDF generation)
      const incompleteInvoices = await storage.getIncompleteInvoices(config.maxOrdersPerSweep);
      
      console.log(`📋 Found ${incompleteInvoices.length} incomplete invoices (missing PDF) to retry`);

      // PHASE 3: Get unsent invoices (have PDF but email never sent - e.g., server restart during send)
      const unsentInvoices = await storage.getUnsentInvoices(config.maxOrdersPerSweep);
      
      console.log(`📋 Found ${unsentInvoices.length} unsent invoices (have PDF, never sent) to retry`);

      if (ordersWithoutInvoices.length === 0 && incompleteInvoices.length === 0 && unsentInvoices.length === 0) {
        console.log('✅ No missing, incomplete, or unsent invoices found - sweep complete');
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

      // Process orders without invoices
      let result: SweepResult = {
        sweepId,
        timestamp: new Date(),
        ordersChecked: 0,
        invoicesCreated: 0,
        errors: 0,
        processingTimeMs: 0,
        errorDetails: []
      };
      
      if (ordersWithoutInvoices.length > 0) {
        result = await this.processOrdersForInvoices(ordersWithoutInvoices, config, sweepId);
      }
      
      // Process incomplete invoices (retry PDF generation)
      if (incompleteInvoices.length > 0) {
        const retryResult = await this.retryIncompleteInvoices(incompleteInvoices, config, sweepId);
        result.ordersChecked += retryResult.ordersChecked;
        result.invoicesCreated += retryResult.invoicesCreated;
        result.errors += retryResult.errors;
        result.errorDetails.push(...retryResult.errorDetails);
      }

      // Process unsent invoices (retry email sending - PDF already exists)
      if (unsentInvoices.length > 0) {
        const sendResult = await this.retryUnsentInvoices(unsentInvoices, config, sweepId);
        result.ordersChecked += sendResult.ordersChecked;
        result.invoicesCreated += sendResult.invoicesCreated;
        result.errors += sendResult.errors;
        result.errorDetails.push(...sendResult.errorDetails);
      }

      console.log(`🎯 Sweep ${sweepId} completed: ${result.invoicesCreated} invoices created/fixed, ${result.errors} errors`);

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
          if (customerEmail && customerEmail.toLowerCase().includes('ebay.com')) {
            console.log(`⏭️ Skipping EBAY order ${orderId} - eBay email excluded (${customerEmail})`);
            continue;
          }
          
          // CRITICAL SAFETY CHECK: Skip orders older than 30 days to prevent sending outdated invoices
          // Use modification date (when order was last updated/shipped) rather than creation date
          const modifiedDate = new Date(order.bigcommerceModifiedAt || order.bigcommerce_modified_at || order.dateCreated || order.date_created);
          const daysSinceModified = Math.floor((Date.now() - modifiedDate.getTime()) / (1000 * 60 * 60 * 24));
          if (daysSinceModified > 30) {
            console.log(`🚫 SKIPPING OLD ORDER ${orderId} - ${daysSinceModified} days since last update (limit: 30 days) - modified: ${modifiedDate.toISOString()}`);
            continue;
          }
          
          // Skip incomplete orders - they shouldn't get invoices yet
          const orderStatus = order.orderStatus || order.order_status;
          if (!orderStatus || orderStatus.toLowerCase().includes('incomplete') || orderStatus.toLowerCase().includes('pending')) {
            console.log(`⏭️ Skipping INCOMPLETE order ${orderId} - order not complete (status: ${orderStatus})`);
            continue;
          }
          
          // ✅ SIMPLIFIED LOGIC: Process orders in valid statuses
          // Valid statuses: Awaiting Payment, Awaiting Fulfillment, Awaiting Shipment, Order Confirmed, Shipped, Completed
          // The status checks above already exclude: Pending, Incomplete, Cancelled, Declined, Disputed, Refunded
          const statusLower = orderStatus.toLowerCase();
          const validStatuses = [
            'awaiting payment',
            'awaiting fulfillment', 
            'awaiting shipment',
            'order confirmed',
            'shipped',
            'completed',
            'partially shipped'
          ];
          
          const isValidStatus = validStatuses.some(status => statusLower.includes(status));
          
          if (!isValidStatus) {
            console.log(`⏭️ Skipping order ${orderId} - not in valid status for invoicing (status: ${orderStatus})`);
            continue;
          }
          
          console.log(`✅ Processing order ${orderId} - valid status for invoicing (status: ${orderStatus})`)
          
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
   * Retry incomplete invoices (those with missing PDFs due to webhook failures)
   */
  private async retryIncompleteInvoices(
    incompleteInvoices: any[],
    config: SweepConfiguration,
    sweepId: string
  ): Promise<SweepResult> {
    const result: SweepResult = {
      sweepId,
      timestamp: new Date(),
      ordersChecked: incompleteInvoices.length,
      invoicesCreated: 0,
      errors: 0,
      processingTimeMs: 0,
      errorDetails: []
    };

    const startTime = Date.now();

    try {
      const { sendInvoice } = await import('./invoice-service');

      for (const invoice of incompleteInvoices) {
        try {
          const orderId = invoice.orderId || invoice.order_id;
          const billingEmail = invoice.billingEmail || invoice.billing_email;
          
          // Skip eBay orders
          if (billingEmail && billingEmail.toLowerCase().includes('ebay.com')) {
            console.log(`⏭️ Skipping EBAY invoice ${orderId} - eBay email excluded`);
            continue;
          }
          
          console.log(`🔄 Retrying incomplete invoice for order ${orderId} (missing PDF)`);

          const invoiceResult = await sendInvoice(
            orderId,
            undefined,
            undefined,
            true,
            'Sweep Service (Retry)'
          );

          if (invoiceResult.success) {
            result.invoicesCreated++;
            console.log(`✅ Fixed incomplete invoice for order ${orderId}`);
          } else {
            result.errors++;
            const errorMsg = `Retry ${orderId}: ${invoiceResult.message || 'Unknown error'}`;
            result.errorDetails.push(errorMsg);
            console.error(`❌ Failed to fix invoice for order ${orderId}: ${invoiceResult.message}`);
          }

          if (config.rateLimitMs > 0) {
            await new Promise(resolve => setTimeout(resolve, config.rateLimitMs));
          }

        } catch (error: any) {
          result.errors++;
          const orderId = invoice.orderId || invoice.order_id;
          const errorMsg = `Retry ${orderId}: ${error.message}`;
          result.errorDetails.push(errorMsg);
          console.error(`❌ Error retrying invoice ${orderId}:`, error);
        }
      }

    } catch (error: any) {
      result.errors++;
      result.errorDetails.push(`Retry service error: ${error.message}`);
      console.error('❌ Error in retry processing:', error);
    }

    result.processingTimeMs = Date.now() - startTime;
    return result;
  }

  /**
   * Retry unsent invoices (those with PDFs but email never sent - e.g., server restart during send)
   */
  private async retryUnsentInvoices(
    unsentInvoices: any[],
    config: SweepConfiguration,
    sweepId: string
  ): Promise<SweepResult> {
    const result: SweepResult = {
      sweepId,
      timestamp: new Date(),
      ordersChecked: unsentInvoices.length,
      invoicesCreated: 0,
      errors: 0,
      processingTimeMs: 0,
      errorDetails: []
    };

    const startTime = Date.now();

    try {
      const { sendInvoiceEmail } = await import('./invoice-email');

      for (const invoice of unsentInvoices) {
        try {
          const orderId = invoice.orderId || invoice.order_id;
          const billingEmail = invoice.billingEmail || invoice.billing_email;
          const pdfPath = invoice.pdfPath || invoice.pdf_path;
          
          // Skip eBay orders
          if (billingEmail && billingEmail.toLowerCase().includes('ebay.com')) {
            console.log(`⏭️ Skipping EBAY unsent invoice ${orderId} - eBay email excluded`);
            continue;
          }

          // Skip if no PDF path
          if (!pdfPath) {
            console.log(`⏭️ Skipping unsent invoice ${orderId} - no PDF path`);
            continue;
          }
          
          console.log(`📧 Retrying unsent invoice for order ${orderId} (has PDF, email not sent)`);

          // Get order data for email template - use BigCommerce order ID lookup
          const order = await storage.getOrderByBigCommerceId(orderId);
          if (!order) {
            console.log(`⏭️ Skipping unsent invoice ${orderId} - order not found in local DB`);
            continue;
          }

          // Load the existing PDF from storage
          let pdfBuffer: Buffer | null = null;
          try {
            if (pdfPath.startsWith('/objects/')) {
              // Load from App Storage
              const { ObjectStorageService } = await import('../objectStorage');
              const objectStorageService = new ObjectStorageService();
              const fileName = pdfPath.split('/').pop();
              if (fileName) {
                pdfBuffer = await objectStorageService.getInvoicePDFBuffer(fileName);
              }
            } else {
              // Load from local filesystem
              const fs = await import('fs/promises');
              const path = await import('path');
              const fullPath = path.join(process.cwd(), pdfPath);
              pdfBuffer = await fs.readFile(fullPath);
            }
          } catch (loadError) {
            console.log(`⏭️ Skipping unsent invoice ${orderId} - PDF not accessible at ${pdfPath}: ${loadError}`);
            continue;
          }
          
          if (!pdfBuffer) {
            console.log(`⏭️ Skipping unsent invoice ${orderId} - PDF buffer is null`);
            continue;
          }

          // Construct order data for email template
          const orderData = {
            id: orderId,
            date_created: order.dateCreated?.toISOString() || new Date().toISOString(),
            status: order.orderStatus || 'Unknown',
            total_inc_tax: order.totalIncTax || '0.00',
            payment_method: order.paymentMethod || 'Unknown',
            billing_address: {
              first_name: order.billingFirstName || '',
              last_name: order.billingLastName || '',
              email: billingEmail
            }
          };

          const emailResult = await sendInvoiceEmail({
            toEmail: billingEmail,
            ccEmail: 'onlineinvoices@superpharmacyplus.com.au',
            orderId,
            pdfBuffer,
            fileName: `invoice-${orderId}.pdf`,
            orderData
          });

          if (emailResult.success) {
            // Update invoice record - use the correct field name from schema
            const currentSendCount = invoice.sendCount ?? invoice.send_count ?? 0;
            await storage.updateInvoice(invoice.id, {
              lastSentAt: new Date()
            });
            
            // Log the send action
            await storage.createInvoiceHistory({
              invoiceId: invoice.id,
              action: 'sent',
              sentTo: billingEmail,
              sentCc: 'onlineinvoices@superpharmacyplus.com.au',
              sendgridMessageId: emailResult.messageId,
              performedBy: 'Sweep Service (Unsent Retry)'
            });

            result.invoicesCreated++;
            console.log(`✅ Sent unsent invoice for order ${orderId}`);
          } else {
            result.errors++;
            const errorMsg = `Unsent ${orderId}: ${emailResult.error || 'Unknown error'}`;
            result.errorDetails.push(errorMsg);
            console.error(`❌ Failed to send invoice for order ${orderId}: ${emailResult.error}`);
          }

          if (config.rateLimitMs > 0) {
            await new Promise(resolve => setTimeout(resolve, config.rateLimitMs));
          }

        } catch (error: any) {
          result.errors++;
          const orderId = invoice.orderId || invoice.order_id;
          const errorMsg = `Unsent ${orderId}: ${error.message}`;
          result.errorDetails.push(errorMsg);
          console.error(`❌ Error sending unsent invoice ${orderId}:`, error);
        }
      }

    } catch (error: any) {
      result.errors++;
      result.errorDetails.push(`Unsent service error: ${error.message}`);
      console.error('❌ Error in unsent invoice processing:', error);
    }

    result.processingTimeMs = Date.now() - startTime;
    return result;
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