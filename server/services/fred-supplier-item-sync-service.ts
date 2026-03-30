import { storage } from '../storage';
import { FredApiClient } from './fred-api-client';
import type { FredItem } from '@shared/schema';

/**
 * FredSupplierItemSyncService
 *
 * Calls the "Get Supplier Items" async endpoint (/fred-office/supplierItems-async)
 * to extract reorder codes (ExternalItemId) per supplier and upsert them into
 * the matching fred_items row as primaryVendorExternalId.
 *
 * This keeps reorder numbers sourced from the dedicated supplier-items endpoint
 * rather than relying on the Vendors[].ExternalItemId field within the item payload.
 *
 * Runs on the same once-daily schedule as the full item sync.
 */
export class FredSupplierItemSyncService {
  private apiClient: FredApiClient | null = null;
  private isRunning = false;

  constructor() {
    console.log('🔖 Fred Supplier Item Sync Service initialized');
  }

  async initialize(): Promise<void> {
    const settings = await storage.getFredSyncSettings();
    if (settings) {
      this.apiClient = FredApiClient.fromSettings(settings);
    }
  }

  /**
   * Sync supplier reorder codes via the supplierItems-async endpoint.
   * Uses a 1-day modifiedDateTime delta when run on the daily schedule.
   */
  async syncSupplierItems(forceFullSync = false): Promise<{
    success: boolean;
    itemsProcessed: number;
    error?: string;
  }> {
    if (this.isRunning) {
      return { success: false, itemsProcessed: 0, error: 'Sync already in progress' };
    }

    this.isRunning = true;
    const startTime = Date.now();

    try {
      await this.initialize();
      if (!this.apiClient) {
        throw new Error('Fred API client not initialized - missing API key');
      }

      // 1-day delta filter
      let lastUpdated: string | undefined;
      if (!forceFullSync) {
        const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
        lastUpdated = oneDayAgo.toISOString();
      }

      await storage.updateFredSyncStatus('supplierItems', {
        syncStatus: 'syncing',
        lastSyncedAt: new Date()
      });

      console.log(`🔖 Fetching Fred supplier items${lastUpdated ? ` modified since ${lastUpdated}` : ' (full sync)'}`);

      const response = await this.apiClient.getSupplierItemsAsync({ lastUpdated });

      if (!response.data || !Array.isArray(response.data)) {
        throw new Error('Invalid response from Fred supplierItems-async API');
      }

      const records = response.data;
      const withReorderNumber = records.filter((r: any) => {
        const supplierItems: any[] = r.supplierItems || r.SupplierItems || [];
        const primary = supplierItems.find((si: any) => si.isPrimarySupplier || si.IsPrimarySupplier) || supplierItems[0];
        return !!(primary?.reorderNumber || primary?.ReorderNumber);
      }).length;
      const nullReorderNumber = records.length - withReorderNumber;
      console.log(`🔖 [SupplierItems] ${records.length} records received; ${withReorderNumber} have reorderNumber, ${nullReorderNumber} are null`);

      if (records.length > 0) {
        const sample = records.slice(0, 3).map((r: any) => {
          const supplierItems: any[] = r.supplierItems || r.SupplierItems || [];
          const primary = supplierItems.find((si: any) => si.isPrimarySupplier || si.IsPrimarySupplier) || supplierItems[0];
          return {
            itemId: r.itemId || r.ItemId,
            reorderNumber: primary?.reorderNumber || primary?.ReorderNumber,
            supplierName: primary?.supplierName || primary?.SupplierName
          };
        });
        console.log(`📋 [SupplierItems] Sample mappings: ${JSON.stringify(sample)}`);
      }

      // Response: data[] → each record has itemId + supplierItems[] with reorderNumber fields.
      // We pick the primary supplier's reorderNumber for each item.
      const batchSize = 100;
      let processedCount = 0;

      for (let i = 0; i < records.length; i += batchSize) {
        const batch = records.slice(i, i + batchSize);

        const itemUpdates: Partial<FredItem>[] = batch
          .filter((record: any) => record.itemId || record.ItemId)
          .map((record: any) => {
            const itemId = record.itemId || record.ItemId;
            // Find the primary supplier's reorder number
            const supplierItems: any[] = record.supplierItems || record.SupplierItems || [];
            const primarySupplier = supplierItems.find((si: any) => si.isPrimarySupplier || si.IsPrimarySupplier)
              || supplierItems[0];
            const reorderNumber = primarySupplier?.reorderNumber || primarySupplier?.ReorderNumber || undefined;
            return {
              itemId,
              primaryVendorExternalId: reorderNumber,
              syncedAt: new Date()
            };
          });

        if (itemUpdates.length > 0) {
          await storage.upsertFredItems(itemUpdates);
        }

        processedCount += batch.length;
        console.log(`✅ [SupplierItems] Upserted ${processedCount}/${records.length} records`);
      }

      const duration = Date.now() - startTime;
      await storage.updateFredSyncStatus('supplierItems', {
        syncStatus: 'success',
        lastSuccessfulSync: new Date(),
        recordCount: processedCount,
        syncDuration: duration,
        lastError: null
      });

      console.log(`✅ [SupplierItems] Updated ${processedCount} fred_items with reorder codes — ${duration}ms`);
      return { success: true, itemsProcessed: processedCount };

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error('[SupplierItems] ERROR:', error instanceof Error ? error.stack : error);

      await storage.updateFredSyncStatus('supplierItems', {
        syncStatus: 'failed',
        lastFailedSync: new Date(),
        lastError: errorMessage,
        syncDuration: Date.now() - startTime
      });

      return { success: false, itemsProcessed: 0, error: errorMessage };
    } finally {
      this.isRunning = false;
    }
  }

  async isReady(): Promise<boolean> {
    const settings = await storage.getFredSyncSettings();
    return !!(settings?.fredApiKey && settings?.itemSyncEnabled);
  }
}

export const fredSupplierItemSyncService = new FredSupplierItemSyncService();
