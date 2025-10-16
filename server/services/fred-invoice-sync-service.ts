import { storage } from '../storage';
import { FredApiClient } from './fred-api-client';
import { FredInvoiceReceived, FredPurchaseOrder } from '@shared/schema';

export class FredInvoiceSyncService {
  private apiClient: FredApiClient | null = null;
  private isRunning = false;

  constructor() {
    console.log('📄 Fred Invoice Sync Service initialized');
  }

  async initialize(): Promise<void> {
    const settings = await storage.getFredSyncSettings();
    if (settings && settings.fredApiKey) {
      this.apiClient = FredApiClient.fromSettings(settings);
    }
  }

  async syncInvoicesReceived(forceFullSync = false): Promise<{
    success: boolean;
    invoicesProcessed: number;
    purchaseOrdersProcessed: number;
    error?: string;
  }> {
    if (this.isRunning) {
      return { 
        success: false, 
        invoicesProcessed: 0,
        purchaseOrdersProcessed: 0,
        error: 'Sync already in progress' 
      };
    }

    this.isRunning = true;
    const startTime = Date.now();
    let invoicesProcessed = 0;
    let purchaseOrdersProcessed = 0;

    try {
      await this.initialize();
      if (!this.apiClient) {
        throw new Error('Fred API client not initialized - missing API key');
      }

      const syncStatus = await storage.getFredSyncStatus('invoices');
      
      let lastUpdated: string | undefined;
      if (!forceFullSync && syncStatus?.lastSuccessfulSync) {
        lastUpdated = FredApiClient.formatDate(syncStatus.lastSuccessfulSync);
      }

      await storage.updateFredSyncStatus('invoices', {
        syncStatus: 'syncing',
        lastSyncedAt: new Date()
      });

      // Sync invoices received
      console.log(`📄 Fetching Fred invoices${lastUpdated ? ` updated since ${lastUpdated}` : ' (full sync)'}`);

      // For invoices, we need to specify a date range
      const settings = await storage.getFredSyncSettings();
      const toDate = new Date();
      
      // Use syncFromDate from settings if provided, otherwise use last sync or 30 days ago
      let fromDate: Date;
      if (settings?.syncFromDate) {
        fromDate = new Date(settings.syncFromDate);
        console.log(`📅 Using sync from date from settings: ${settings.syncFromDate}`);
      } else if (lastUpdated) {
        fromDate = new Date(lastUpdated);
      } else {
        fromDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000); // 30 days ago for full sync
      }

      const invoiceResponse = await this.apiClient.getInvoicesReceivedAsync({
        fromDate: FredApiClient.formatDate(fromDate),
        toDate: FredApiClient.formatDate(toDate),
        lastUpdated
      });

      if (invoiceResponse.data && Array.isArray(invoiceResponse.data)) {
        const invoices = invoiceResponse.data;
        console.log(`📊 Received ${invoices.length} invoices from Fred`);

        // Transform and upsert invoices
        const transformedInvoices: Partial<FredInvoiceReceived>[] = invoices.map(invoice => ({
          invoiceId: invoice.invoiceId || invoice.id,
          purchaseOrderId: invoice.purchaseOrderId,
          supplierId: invoice.supplierId,
          supplierName: invoice.supplierName,
          invoiceNumber: invoice.invoiceNumber,
          invoiceDate: invoice.invoiceDate ? new Date(invoice.invoiceDate) : undefined,
          receivedDate: invoice.receivedDate ? new Date(invoice.receivedDate) : undefined,
          
          // Financial details
          totalAmount: invoice.totalAmount?.toString(),
          totalTax: invoice.totalTax?.toString(),
          totalExTax: invoice.totalExTax?.toString(),
          discountAmount: invoice.discountAmount?.toString(),
          
          // Line items
          lineItems: invoice.lineItems || invoice.lines,
          
          status: invoice.status,
          notes: invoice.notes || invoice.remarks,
          
          fredModifiedDate: invoice.modifiedDate ? new Date(invoice.modifiedDate) : undefined,
          syncedAt: new Date()
        }));

        await storage.upsertFredInvoicesReceived(transformedInvoices);
        invoicesProcessed = invoices.length;
      }

      // Also sync purchase orders
      console.log(`📋 Fetching Fred purchase orders`);
      
      const poResponse = await this.apiClient.getPurchaseOrdersAsync({
        lastUpdated
      });

      if (poResponse.data && Array.isArray(poResponse.data)) {
        const purchaseOrders = poResponse.data;
        console.log(`📊 Received ${purchaseOrders.length} purchase orders from Fred`);

        const transformedPOs: Partial<FredPurchaseOrder>[] = purchaseOrders.map(po => ({
          purchaseOrderId: po.purchaseOrderId,
          purchaseOrderNumber: po.purchaseOrderNumber,
          supplierId: po.supplierId,
          
          // Dates
          createdDate: po.createdDate ? new Date(po.createdDate) : undefined,
          modifiedDate: po.modifiedDate ? new Date(po.modifiedDate) : undefined,
          sentDate: po.sentDate ? new Date(po.sentDate) : undefined,
          completedDate: po.completedDate ? new Date(po.completedDate) : undefined,
          cancelledDate: po.cancelledDate ? new Date(po.cancelledDate) : undefined,
          
          // Status
          purchaseOrderStatus: po.purchaseOrderStatus,
          purchaseOrderType: po.purchaseOrderType,
          isCancelled: po.isCancelled || false,
          
          // Financial
          completedValue: po.completedValue?.toString(),
          
          returnApprovalNumber: po.returnApprovalNumber,
          gatewayId: po.gatewayId,
          
          syncedAt: new Date()
        }));

        await storage.upsertFredPurchaseOrders(transformedPOs);
        purchaseOrdersProcessed = purchaseOrders.length;
      }

      const duration = Date.now() - startTime;
      await storage.updateFredSyncStatus('invoices', {
        syncStatus: 'success',
        lastSuccessfulSync: new Date(),
        recordCount: invoicesProcessed + purchaseOrdersProcessed,
        syncDuration: duration,
        lastError: null
      });

      console.log(`✅ Fred invoice sync completed: ${invoicesProcessed} invoices, ${purchaseOrdersProcessed} POs in ${duration}ms`);

      return { 
        success: true, 
        invoicesProcessed,
        purchaseOrdersProcessed 
      };

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error('❌ Fred invoice sync failed:', errorMessage);

      await storage.updateFredSyncStatus('invoices', {
        syncStatus: 'failed',
        lastFailedSync: new Date(),
        lastError: errorMessage,
        syncDuration: Date.now() - startTime
      });

      return { 
        success: false, 
        invoicesProcessed: 0,
        purchaseOrdersProcessed: 0,
        error: errorMessage 
      };
    } finally {
      this.isRunning = false;
    }
  }

  async getRecentInvoices(days: number = 7): Promise<FredInvoiceReceived[]> {
    const endDate = new Date();
    const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    return storage.getFredInvoicesByDateRange(startDate, endDate);
  }

  async isReady(): Promise<boolean> {
    const settings = await storage.getFredSyncSettings();
    return !!(settings?.fredApiKey && settings?.invoiceSyncEnabled);
  }
}

export const fredInvoiceSyncService = new FredInvoiceSyncService();