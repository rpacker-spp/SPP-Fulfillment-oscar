import { storage } from '../storage';
import { FredApiClient } from './fred-api-client';
import { Order, FredOrderSyncLog, FredManualReviewQueue } from '@shared/schema';

interface OrderLineItem {
  sku: string;
  productName: string;
  quantity: number;
  price: number;
  tax: number;
}

export class FredOrderSyncService {
  private apiClient: FredApiClient | null = null;
  private isRunning = false;
  private processingQueue: string[] = [];

  constructor() {
    console.log('🛒 Fred Order Sync Service initialized');
  }

  async initialize(): Promise<void> {
    const settings = await storage.getFredSyncSettings();
    // fromSettings checks both env vars and database, so we just need settings object
    if (settings) {
      this.apiClient = FredApiClient.fromSettings(settings);
    }
  }

  /**
   * Generate Fred POS payload for an order (for preview/testing)
   */
  async generateFredPayload(orderId: string, testMode: boolean = false): Promise<{
    success: boolean;
    payload?: any;
    unmappedSkus?: string[];
    error?: string;
  }> {
    try {
      // Get the order from database
      const order = await storage.getOrderByBigCommerceId(orderId);
      if (!order) {
        throw new Error(`Order ${orderId} not found in database`);
      }

      // Transform order items and check for SKU mappings
      const { transformedLines, unmappedSkus } = testMode 
        ? await this.transformOrderItemsTestMode(order.items)
        : await this.transformOrderItems(order.items);

      // Add shipping as a line item with SKU "webshipping" - Always 10% GST
      const shippingCostIncTax = parseFloat(order.shippingCostIncTax?.toString() || '0');
      
      if (shippingCostIncTax > 0) {
        // Shipping always has 10% GST (1/11 of inclusive price)
        const shippingGST = shippingCostIncTax / 11;
        const shippingExTax = shippingCostIncTax - shippingGST;
        
        transformedLines.push({
          barcode: 'webshipping',
          qty: 1,
          price: shippingExTax,
          tax: shippingGST
        });
      }

      // If there are unmapped SKUs and not in test mode, return them
      if (unmappedSkus.length > 0 && !testMode) {
        return {
          success: false,
          unmappedSkus,
          error: 'Order has unmapped SKUs',
          payload: {
            referenceNumber: `BC-${orderId}`,
            comment: `BigCommerce Order #${orderId}`,
            lines: transformedLines,
            tenders: []
          }
        };
      }

      // Calculate totals
      const subtotal = transformedLines.reduce((sum, line) => sum + (line.price * line.qty), 0);
      const totalTax = transformedLines.reduce((sum, line) => sum + line.tax, 0);
      const total = subtotal + totalTax;

      // Prepare the POS sale data
      const saleData = {
        referenceNumber: `BC-${orderId}`,
        comment: `BigCommerce Order #${orderId}`,
        lines: transformedLines,
        tenders: [{
          tender: 'ECOM',
          value: total
        }]
      };

      return {
        success: true,
        payload: saleData
      };

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      return {
        success: false,
        error: errorMessage
      };
    }
  }

  /**
   * Process a BigCommerce order and sync to Fred POS
   */
  async syncOrder(orderId: string, dryRun = false): Promise<{
    success: boolean;
    fredTransactionNumber?: string;
    unmappedSkus?: string[];
    error?: string;
  }> {
    try {
      await this.initialize();
      if (!this.apiClient) {
        throw new Error('Fred API client not initialized - missing API key');
      }

      // Get the order from database
      const order = await storage.getOrderByBigCommerceId(orderId);
      if (!order) {
        throw new Error(`Order ${orderId} not found in database`);
      }

      // Check if we've already synced this order
      const existingSync = await storage.getFredOrderSyncLogByOrderId(orderId);
      if (existingSync?.syncStatus === 'success') {
        console.log(`✅ Order ${orderId} already synced to Fred`);
        return {
          success: true,
          fredTransactionNumber: existingSync.fredTransactionNumber || undefined
        };
      }

      // Transform order items and check for SKU mappings
      const { transformedLines, unmappedSkus } = await this.transformOrderItems(order.items);

      // Add shipping as a line item with SKU "webshipping" - Always 10% GST
      const shippingCostIncTax = parseFloat(order.shippingCostIncTax?.toString() || '0');
      
      if (shippingCostIncTax > 0) {
        // Shipping always has 10% GST (1/11 of inclusive price)
        const shippingGST = shippingCostIncTax / 11;
        const shippingExTax = shippingCostIncTax - shippingGST;
        
        transformedLines.push({
          barcode: 'webshipping',
          qty: 1,
          price: shippingExTax,
          tax: shippingGST
        });
      }

      // If there are unmapped SKUs, queue for manual review
      if (unmappedSkus.length > 0) {
        await this.queueForManualReview(order, unmappedSkus);
        
        // Log the sync attempt
        await storage.createFredOrderSyncLog({
          bigcommerceOrderId: orderId,
          syncStatus: 'manual_review',
          unmappedSkus,
          errorMessage: `Order requires manual SKU mapping for: ${unmappedSkus.join(', ')}`
        });

        return {
          success: false,
          unmappedSkus,
          error: 'Order requires manual SKU mapping'
        };
      }

      // Calculate totals (including shipping)
      const subtotal = transformedLines.reduce((sum, line) => sum + (line.price * line.qty), 0);
      const totalTax = transformedLines.reduce((sum, line) => sum + line.tax, 0);
      const total = subtotal + totalTax;

      // Prepare the POS sale data
      const saleData = {
        referenceNumber: `BC-${orderId}`,
        comment: `BigCommerce Order #${orderId}`,
        lines: transformedLines,
        tenders: [{
          tender: 'ECOM', // E-commerce tender type
          value: total
        }]
      };

      // Log the request payload
      const syncLog = await storage.createFredOrderSyncLog({
        bigcommerceOrderId: orderId,
        syncStatus: 'pending',
        requestPayload: saleData as Record<string, any>,
        dryRun,
        environment: await this.getEnvironment()
      });

      // If dry run, don't actually send to Fred
      if (dryRun) {
        console.log('🧪 Dry run mode - not sending to Fred:', saleData);
        
        await storage.updateFredOrderSyncLog(syncLog.id, {
          syncStatus: 'skipped',
          errorMessage: 'Dry run mode',
          syncedAt: new Date()
        });

        return {
          success: true,
          fredTransactionNumber: 'DRY_RUN'
        };
      }

      // Send to Fred API
      console.log(`📤 Sending order ${orderId} to Fred POS...`);
      const response = await this.apiClient.createPosSale(saleData);

      // Process response
      if (Array.isArray(response)) {
        // Check if all lines were successful
        const errors = response.filter(line => line.status === 'Error');
        if (errors.length > 0) {
          const errorMessages = errors.map(e => e.message).join(', ');
          throw new Error(`Fred POS errors: ${errorMessages}`);
        }

        // Get transaction number from successful response
        const transactionNumber = response[0]?.transactionNumber;

        // Update sync log with success
        await storage.updateFredOrderSyncLog(syncLog.id, {
          syncStatus: 'success',
          fredTransactionNumber: transactionNumber,
          responsePayload: response as Record<string, any>,
          syncedAt: new Date()
        });

        console.log(`✅ Order ${orderId} synced to Fred: Transaction ${transactionNumber}`);

        return {
          success: true,
          fredTransactionNumber: transactionNumber
        };
      } else {
        throw new Error('Unexpected response format from Fred API');
      }

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error(`❌ Failed to sync order ${orderId}:`, errorMessage);

      // Log the error
      await storage.createFredOrderSyncLog({
        bigcommerceOrderId: orderId,
        syncStatus: 'failed',
        errorMessage,
        syncAttempts: 1
      });

      return {
        success: false,
        error: errorMessage
      };
    }
  }

  /**
   * Transform BigCommerce order items to Fred POS format
   */
  private async transformOrderItems(items: any[]): Promise<{
    transformedLines: Array<{
      hqId?: number;
      barcode?: string;
      qty: number;
      price: number;
      tax: number;
      scriptNumber?: number;
    }>;
    unmappedSkus: string[];
  }> {
    const transformedLines = [];
    const unmappedSkus: string[] = [];

    for (const item of items) {
      const sku = item.sku;
      
      // Look up SKU mapping
      const mapping = await storage.getFredSkuMapping(sku);
      
      if (!mapping || !mapping.fredItemId) {
        unmappedSkus.push(sku);
        continue;
      }

      // Get Fred item details
      const fredItem = await storage.getFredItemById(mapping.fredItemId);
      if (!fredItem) {
        unmappedSkus.push(sku);
        continue;
      }

      // Calculate tax (assuming GST-inclusive pricing)
      const priceIncTax = parseFloat(item.price_inc_tax || item.base_price || 0);
      const priceExTax = parseFloat(item.price_ex_tax || priceIncTax / 1.1); // Assume 10% GST
      const taxAmount = priceIncTax - priceExTax;

      transformedLines.push({
        hqId: fredItem.hqId || undefined,
        barcode: mapping.fredBarcode || fredItem.barcode || undefined,
        qty: item.quantity,
        price: priceExTax,
        tax: taxAmount,
        scriptNumber: fredItem.scriptNumber || undefined
      });
    }

    return { transformedLines, unmappedSkus };
  }

  /**
   * Transform order items in TEST MODE - creates mock Fred items for all SKUs
   */
  private async transformOrderItemsTestMode(items: any[]): Promise<{
    transformedLines: Array<{
      hqId?: number;
      barcode?: string;
      qty: number;
      price: number;
      tax: number;
      scriptNumber?: number;
    }>;
    unmappedSkus: string[];
  }> {
    const transformedLines = [];
    const unmappedSkus: string[] = [];

    for (const item of items) {
      const sku = item.sku;
      
      // Try to get actual mapping first
      const mapping = await storage.getFredSkuMapping(sku);
      const fredItem = mapping?.fredItemId ? await storage.getFredItemById(mapping.fredItemId) : null;
      
      // Calculate tax from BigCommerce data
      const totalIncTax = parseFloat(item.total_inc_tax || 0);
      const totalExTax = parseFloat(item.total_ex_tax || 0);
      const itemTax = totalIncTax - totalExTax;
      const priceExTax = totalExTax / item.quantity;
      const taxPerUnit = itemTax / item.quantity;

      if (!mapping || !fredItem) {
        // Track unmapped SKU
        unmappedSkus.push(sku);
        
        // Create mock Fred item for testing
        transformedLines.push({
          barcode: sku, // Use BigCommerce SKU as barcode in test mode
          qty: item.quantity,
          price: priceExTax,
          tax: taxPerUnit
        });
      } else {
        // Use actual mapped item
        transformedLines.push({
          hqId: fredItem.hqId || undefined,
          barcode: mapping.fredBarcode || fredItem.barcode || sku,
          qty: item.quantity,
          price: priceExTax,
          tax: taxPerUnit,
          scriptNumber: fredItem.scriptNumber || undefined
        });
      }
    }

    return { transformedLines, unmappedSkus };
  }

  /**
   * Queue an order for manual review due to unmapped SKUs
   */
  private async queueForManualReview(order: Order, unmappedSkus: string[]): Promise<void> {
    const unmappedItems = order.items
      .filter(item => unmappedSkus.includes(item.sku))
      .map(item => ({
        sku: item.sku,
        productName: item.name,
        quantity: item.quantity,
        price: parseFloat(item.price_inc_tax || item.base_price || '0')
      }));

    await storage.createFredManualReviewItem({
      bigcommerceOrderId: order.bigcommerceOrderId,
      orderDate: order.dateCreated || order.createdAt,
      orderStatus: order.orderStatus || 'Unknown',
      customerName: order.customerName,
      orderTotal: order.totalIncTax || order.orderTotal?.toString(),
      reviewStatus: 'pending',
      reviewReason: 'unmapped_sku',
      unmappedSkus: unmappedItems,
      priority: unmappedItems.length // More unmapped items = higher priority
    });

    console.log(`📋 Order ${order.bigcommerceOrderId} queued for manual review (${unmappedSkus.length} unmapped SKUs)`);
  }

  /**
   * Process orders by status (Shipped or Complete)
   */
  async processOrdersByStatus(statuses: string[] = ['Shipped', 'Complete']): Promise<{
    processed: number;
    failed: number;
    skipped: number;
  }> {
    const results = {
      processed: 0,
      failed: 0,
      skipped: 0
    };

    // Get orders with the specified statuses
    const orders = await storage.getAllOrders();
    const eligibleOrders = orders.filter((order: any) => 
      statuses.includes(order.orderStatus || '')
    );

    console.log(`📦 Found ${eligibleOrders.length} orders to process`);

    for (const order of eligibleOrders) {
      // Check if within allowed time window
      if (!this.isWithinAllowedTime()) {
        console.log(`⏰ Outside allowed sync hours, stopping...`);
        break;
      }

      const result = await this.syncOrder(order.bigcommerceOrderId);
      
      if (result.success) {
        results.processed++;
      } else if (result.unmappedSkus) {
        results.skipped++;
      } else {
        results.failed++;
      }

      // Small delay between orders
      await this.sleep(500);
    }

    return results;
  }

  /**
   * Check if current time is within allowed sync hours
   */
  private async isWithinAllowedTime(): Promise<boolean> {
    const settings = await storage.getFredSyncSettings();
    if (!settings || !settings.autoSyncEnabled) {
      return true; // Manual sync, no time restrictions
    }

    const now = new Date();
    const currentHour = now.getHours();
    const startHour = settings.autoSyncStartHour || 20; // 8pm
    const endHour = settings.autoSyncEndHour || 7; // 7am

    // Handle overnight window (e.g., 8pm to 7am)
    if (startHour > endHour) {
      return currentHour >= startHour || currentHour < endHour;
    } else {
      return currentHour >= startHour && currentHour < endHour;
    }
  }

  /**
   * Retry failed sync attempts
   */
  async retryFailedSyncs(limit = 10): Promise<number> {
    const failedLogs = await storage.getFredOrderSyncErrors(limit);
    let retryCount = 0;

    for (const log of failedLogs) {
      if (log.syncAttempts && log.syncAttempts >= 3) {
        console.log(`⏭️ Skipping order ${log.bigcommerceOrderId} - max retries reached`);
        continue;
      }

      console.log(`🔄 Retrying order ${log.bigcommerceOrderId}...`);
      const result = await this.syncOrder(log.bigcommerceOrderId);
      
      if (result.success) {
        retryCount++;
      } else {
        // Increment retry count
        await storage.updateFredOrderSyncLog(log.id, {
          syncAttempts: (log.syncAttempts || 0) + 1,
          lastAttemptAt: new Date()
        });
      }

      await this.sleep(500);
    }

    return retryCount;
  }

  /**
   * Get the current environment
   */
  private async getEnvironment(): Promise<string> {
    const settings = await storage.getFredSyncSettings();
    return settings?.environment || 'dev';
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  async isReady(): Promise<boolean> {
    const settings = await storage.getFredSyncSettings();
    return !!(settings?.fredApiKey && settings?.orderSyncEnabled);
  }
}

// Create and export singleton instance
export const fredOrderSyncService = new FredOrderSyncService();