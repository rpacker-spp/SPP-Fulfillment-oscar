import { storage } from '../storage';
import { FredApiClient } from './fred-api-client';
import { fredMatchingService } from './fred-matching-service';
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

  private isInternationalOrder(order: Order): boolean {
    const country = (order.billingCountry || order.shippingCountry || '').trim();
    const australiaVariants = ['australia', 'au'];
    return country.length > 0 && !australiaVariants.includes(country.toLowerCase());
  }

  private async shouldRemoveTaxForOrder(order: Order): Promise<boolean> {
    if (!this.isInternationalOrder(order)) return false;
    const settings = await storage.getFredSyncSettings();
    return settings?.internationalTaxFree === true;
  }

  private applyZeroTax(lines: Array<{ hqId?: number; barcode?: string; qty: number; price: number; tax: number; scriptNumber?: number }>): void {
    for (const line of lines) {
      line.tax = 0;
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

      const shippingCostIncTax = parseFloat(order.shippingCostIncTax?.toString() || '0');
      
      if (shippingCostIncTax > 0) {
        const shippingGST = Math.round((shippingCostIncTax / 11) * 10000) / 10000;
        transformedLines.push({
          barcode: 'webshipping',
          qty: 1,
          price: Math.round(shippingCostIncTax * 100) / 100,
          tax: shippingGST
        });
      }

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

      if (await this.shouldRemoveTaxForOrder(order)) {
        console.log(`🌍 International order ${orderId} (${order.billingCountry || order.shippingCountry}) - removing tax from all lines`);
        this.applyZeroTax(transformedLines);
      }

      // Calculate totals
      const total = Math.round(transformedLines.reduce((sum, line) => sum + (line.price * line.qty), 0) * 100) / 100;

      const previewSettings = await storage.getFredSyncSettings();
      const previewTenderCode = previewSettings?.tenderCode || 'eCOM';

      const saleData = {
        referenceNumber: `BC-${orderId}`,
        comment: `BigCommerce Order #${orderId}`,
        lines: transformedLines,
        tenders: [{
          tender: previewTenderCode,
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

      // Block orders below the minimum order ID threshold
      const syncSettings = await storage.getFredSyncSettings();
      const minOrderId = syncSettings?.minOrderId ?? null;
      if (minOrderId !== null && parseInt(orderId, 10) < minOrderId) {
        console.log(`🚫 Order ${orderId} is below minimum order ID ${minOrderId} — blocked from syncing to Fred`);
        return {
          success: false,
          error: `Order #${orderId} is below the minimum order ID (${minOrderId}) configured in Fred settings and will not be pushed to Fred`
        };
      }

      // Block orders that haven't shipped yet
      if (order.orderStatus === 'Awaiting Fulfillment') {
        return {
          success: false,
          error: `Order #${orderId} is "Awaiting Fulfillment" and has not shipped yet`
        };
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

      const { transformedLines, unmappedSkus } = await this.transformOrderItems(order.items);

      const shippingCostIncTax = parseFloat(order.shippingCostIncTax?.toString() || '0');
      
      if (shippingCostIncTax > 0) {
        const shippingGST = Math.round((shippingCostIncTax / 11) * 10000) / 10000;
        transformedLines.push({
          barcode: 'webshipping',
          qty: 1,
          price: Math.round(shippingCostIncTax * 100) / 100,
          tax: shippingGST
        });
      }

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

      if (await this.shouldRemoveTaxForOrder(order)) {
        console.log(`🌍 International order ${orderId} (${order.billingCountry || order.shippingCountry}) - removing tax from all lines`);
        this.applyZeroTax(transformedLines);
      }

      const total = Math.round(transformedLines.reduce((sum, line) => sum + (line.price * line.qty), 0) * 100) / 100;

      const tenderCode = syncSettings?.tenderCode || 'eCOM';

      const saleData = {
        referenceNumber: `BC-${orderId}`,
        comment: `BigCommerce Order #${orderId}`,
        lines: transformedLines,
        tenders: [{
          tender: tenderCode,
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

      // Send to Fred API — log full request payload (no PII beyond order ID)
      console.log(`📤 [OrderSync] Sending order #${orderId} to Fred — payload: ${JSON.stringify(saleData)}`);
      const { statusCode: fredStatusCode, data: fredResponseBody } = await this.apiClient.createPosSale(saleData);
      console.log(`📥 [OrderSync] Fred response for #${orderId}: HTTP ${fredStatusCode} — ${JSON.stringify(fredResponseBody)}`);

      const response = fredResponseBody;

      if (Array.isArray(response) && response.length > 0) {
        const normalised = response.map((line: any) => ({
          status: String(line.Status ?? line.status ?? ''),
          message: line.Message || line.message || '',
          transactionNumber: line.TransactionNumber ?? line.transactionNumber ?? null,
          hqId: line.HqId ?? line.hqId ?? null,
          barcode: line.Barcode ?? line.barcode ?? null,
        }));

        const firstLine = normalised[0];
        const isSuccess = firstLine.status === '1' && firstLine.transactionNumber != null;

        if (!isSuccess) {
          const errorMessages = normalised.map(l => l.message || `Status ${l.status}`).join(', ');

          await storage.updateFredOrderSyncLog(syncLog.id, {
            syncStatus: 'failed',
            responsePayload: response as Record<string, any>,
            errorMessage: errorMessages
          });

          return {
            success: false,
            error: errorMessages
          };
        }

        const transactionNumber = String(firstLine.transactionNumber);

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
      console.error(`[OrderSync] ERROR syncing order ${orderId}:`, error instanceof Error ? error.stack : error);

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
    const SHIPPING_SKUS = ['shipping'];

    for (const item of items) {
      const sku = item.sku;

      // Auto-map shipping SKUs to the webshipping barcode
      if (SHIPPING_SKUS.includes(sku?.toLowerCase())) {
        const totalIncTax = parseFloat(item.total_inc_tax || 0);
        if (totalIncTax === 0) {
          console.log(`⏭️ [OrderSync] Skipping zero-price shipping line item (SKU: ${sku}) — already covered by order-level shipping cost`);
          continue;
        }
        const totalExTax  = parseFloat(item.total_ex_tax  || 0);
        const itemTax     = totalIncTax - totalExTax;
        const priceIncTax = Math.round((totalIncTax / item.quantity) * 100) / 100;
        const taxPerUnit  = Math.round((itemTax     / item.quantity) * 10000) / 10000;
        console.log(`🔗 [OrderSync] Auto-mapped shipping SKU "${sku}" → webshipping (price: ${priceIncTax})`);
        transformedLines.push({
          barcode: 'webshipping',
          qty:     item.quantity,
          price:   priceIncTax,
          tax:     taxPerUnit,
        });
        continue;
      }

      // Fetch BC product to get variant-level barcodes for matching
      const bcProduct = await storage.getProductBySku(sku);
      const bcUpc  = bcProduct?.upc  ?? null;
      const bcGtin = bcProduct?.gtin ?? null;

      // Resolve via priority-chain matching service
      const match = await fredMatchingService.resolveOrderItem(sku, bcUpc, bcGtin);

      if (!match) {
        unmappedSkus.push(sku);
        continue;
      }

      const { fredItem, hqId, barcode, matchMethod } = match;

      if (!barcode && !hqId) {
        unmappedSkus.push(sku);
        continue;
      }

      console.log(`🔗 [OrderSync] Resolved ${sku} → Fred ${fredItem.itemId} via ${matchMethod}`);

      const totalIncTax = parseFloat(item.total_inc_tax || 0);
      const totalExTax  = parseFloat(item.total_ex_tax  || 0);
      const itemTax     = totalIncTax - totalExTax;
      const priceIncTax = Math.round((totalIncTax / item.quantity) * 100) / 100;
      const taxPerUnit  = Math.round((itemTax     / item.quantity) * 10000) / 10000;

      transformedLines.push({
        hqId:         hqId    || undefined,
        barcode:      barcode || undefined,
        qty:          item.quantity,
        price:        priceIncTax,
        tax:          taxPerUnit,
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

      const totalIncTax = parseFloat(item.total_inc_tax || 0);
      const totalExTax  = parseFloat(item.total_ex_tax  || 0);
      const itemTax     = totalIncTax - totalExTax;
      const priceIncTax = Math.round((totalIncTax / item.quantity) * 100) / 100;
      const taxPerUnit  = Math.round((itemTax     / item.quantity) * 10000) / 10000;

      // Try matching via the full chain (same as production)
      const bcProduct = await storage.getProductBySku(sku);
      const match = await fredMatchingService.resolveOrderItem(
        sku,
        bcProduct?.upc ?? null,
        bcProduct?.gtin ?? null
      );

      if (!match) {
        unmappedSkus.push(sku);
        transformedLines.push({ barcode: sku, qty: item.quantity, price: priceIncTax, tax: taxPerUnit });
      } else {
        const { fredItem, hqId, barcode, matchMethod } = match;
        console.log(`🔗 [OrderSync/Test] Resolved ${sku} → Fred ${fredItem.itemId} via ${matchMethod}`);
        transformedLines.push({
          hqId:         hqId    || undefined,
          barcode:      barcode || sku,
          qty:          item.quantity,
          price:        priceIncTax,
          tax:          taxPerUnit,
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

    const existing = await storage.getFredManualReviewByOrderId(order.bigcommerceOrderId);
    if (existing) {
      await storage.updateFredManualReviewItem(existing.id, {
        reviewStatus: 'pending',
        reviewReason: 'unmapped_sku',
        unmappedSkus: unmappedItems,
        priority: unmappedItems.length,
        orderStatus: order.orderStatus || 'Unknown',
        orderTotal: order.totalIncTax || order.orderTotal?.toString(),
      });
      console.log(`📋 Order ${order.bigcommerceOrderId} updated in manual review queue (${unmappedSkus.length} unmapped SKUs)`);
    } else {
      await storage.createFredManualReviewItem({
        bigcommerceOrderId: order.bigcommerceOrderId,
        orderDate: order.dateCreated || order.createdAt,
        orderStatus: order.orderStatus || 'Unknown',
        customerName: order.customerName,
        orderTotal: order.totalIncTax || order.orderTotal?.toString(),
        reviewStatus: 'pending',
        reviewReason: 'unmapped_sku',
        unmappedSkus: unmappedItems,
        priority: unmappedItems.length
      });
      console.log(`📋 Order ${order.bigcommerceOrderId} queued for manual review (${unmappedSkus.length} unmapped SKUs)`);
    }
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
   * Reverse a previously synced Fred POS sale for an order
   */
  async reverseOrder(orderId: string): Promise<{
    success: boolean;
    error?: string;
  }> {
    try {
      await this.initialize();
      if (!this.apiClient) {
        throw new Error('Fred API client not initialized - missing API key');
      }

      const successSync = await storage.getFredSuccessSyncLogByOrderId(orderId);
      if (!successSync) {
        throw new Error(`No successful sync record found for order #${orderId}`);
      }

      const referenceNumber = `BC-${orderId}`;
      const fredTransactionNumber = successSync.fredTransactionNumber || undefined;
      const transactionNumber = fredTransactionNumber ? parseInt(fredTransactionNumber, 10) : NaN;

      if (isNaN(transactionNumber)) {
        throw new Error(`Order #${orderId} has no valid Fred transaction number to reverse`);
      }

      console.log(`🔄 Reversing Fred POS sale for order ${orderId} (ref: ${referenceNumber}, txn: ${transactionNumber})...`);

      const response = await this.apiClient.reversePosSale({
        transactionNumber,
        referenceNumber,
        comment: `Reversal of BigCommerce Order #${orderId}`
      });

      console.log(`✅ Fred POS sale reversed for order ${orderId}:`, JSON.stringify(response));

      await storage.createFredOrderSyncLog({
        bigcommerceOrderId: orderId,
        syncStatus: 'reversed',
        fredTransactionNumber,
        requestPayload: { referenceNumber, comment: `Reversal of BigCommerce Order #${orderId}` } as Record<string, any>,
        responsePayload: response as Record<string, any>,
        syncedAt: new Date(),
        environment: await this.getEnvironment()
      });

      return { success: true };

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error(`[OrderSync/Reverse] ERROR for order ${orderId}:`, error instanceof Error ? error.stack : error);

      const successSync = await storage.getFredSuccessSyncLogByOrderId(orderId).catch(() => null);
      const failedTxnNum = successSync?.fredTransactionNumber
        ? parseInt(successSync.fredTransactionNumber, 10)
        : undefined;
      await storage.createFredOrderSyncLog({
        bigcommerceOrderId: orderId,
        syncStatus: 'reversal_failed',
        fredTransactionNumber: successSync?.fredTransactionNumber || undefined,
        requestPayload: {
          transactionNumber: isNaN(failedTxnNum!) ? undefined : failedTxnNum,
          referenceNumber: `BC-${orderId}`,
          comment: `Reversal of BigCommerce Order #${orderId}`
        } as Record<string, any>,
        errorMessage: `Reversal failed: ${errorMessage}`,
        syncedAt: new Date()
      });

      return { success: false, error: errorMessage };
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