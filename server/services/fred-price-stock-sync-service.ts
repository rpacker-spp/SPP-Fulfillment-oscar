import { storage } from '../storage';
import { FredApiClient } from './fred-api-client';
import type { FredItem } from '@shared/schema';

/**
 * FredPriceStockSyncService
 *
 * Uses the lightweight REST endpoint GET /v1.2/Products/ProductInventoryPricing
 * with a 1-day modifiedDateTime delta filter. No async polling required.
 *
 * This replaces the heavy items-async path for frequent SOH + price updates.
 * The flat response model (ProductInventoryPricing) contains:
 *   ItemId, Description, SOHQuantity, RetailPrice, RetailPriceExGST,
 *   CostPrice, AverageCostPrice, SOHModifiedDateTimeUTC
 */
export class FredPriceStockSyncService {
  private apiClient: FredApiClient | null = null;
  private isRunning = false;

  constructor() {
    console.log('💹 Fred Price/Stock Sync Service initialized');
  }

  async initialize(): Promise<void> {
    const settings = await storage.getFredSyncSettings();
    if (settings) {
      this.apiClient = FredApiClient.fromSettings(settings);
    }
  }

  /**
   * Sync price and stock using the lightweight ProductInventoryPricing endpoint.
   * Always uses a 1-day modifiedDateTime delta — no full-catalogue pull.
   */
  async syncPriceAndStock(): Promise<{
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

      // Build 1-day delta filter (ISO 8601 UTC — param name per OpenAPI spec)
      const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const sohModifiedDateTimeUTC = oneDayAgo.toISOString();

      await storage.updateFredSyncStatus('priceStock', {
        syncStatus: 'syncing',
        lastSyncedAt: new Date()
      });

      console.log(`💹 Fetching ProductInventoryPricing delta since ${sohModifiedDateTimeUTC}`);

      const records = await this.apiClient.getProductInventoryPricing({ sohModifiedDateTimeUTC });

      console.log(`📦 [PriceStock] Received ${records.length} records (24h delta)`);

      if (records.length > 0) {
        const nullSOH = records.filter((r: any) => r.SOHQuantity == null).length;
        const nullRetailPrice = records.filter((r: any) => r.RetailPrice == null).length;
        if (nullSOH || nullRetailPrice) {
          console.log(`⚠️ [PriceStock] Field gaps: ${nullSOH}/${records.length} missing SOHQuantity, ${nullRetailPrice}/${records.length} missing RetailPrice`);
        }
        const sample = records.slice(0, 3).map((r: any) => ({
          ItemId: r.ItemId,
          Description: r.Description,
          SOHQuantity: r.SOHQuantity,
          RetailPrice: r.RetailPrice
        }));
        console.log(`📋 [PriceStock] Sample: ${JSON.stringify(sample)}`);
      }

      if (records.length === 0) {
        const duration = Date.now() - startTime;
        await storage.updateFredSyncStatus('priceStock', {
          syncStatus: 'success',
          lastSuccessfulSync: new Date(),
          recordCount: 0,
          syncDuration: duration,
          lastError: null
        });
        return { success: true, itemsProcessed: 0 };
      }

      // Process in batches
      const batchSize = 100;
      let processedCount = 0;

      for (let i = 0; i < records.length; i += batchSize) {
        const batch = records.slice(i, i + batchSize);

        const itemUpdates: Partial<FredItem>[] = batch.map((record: any) => ({
          itemId: record.ItemId,
          stockOnHand: record.SOHQuantity?.toString() ?? undefined,
          availableStock: record.SOHQuantity?.toString() ?? undefined,
          retailPrice: record.RetailPrice?.toString() ?? undefined,
          retailPriceExGst: record.RetailPriceExGST?.toString() ?? undefined,
          costPrice: record.CostPrice?.toString() ?? undefined,
          averageCost: record.AverageCostPrice?.toString() ?? undefined,
          syncedAt: new Date()
        }));

        await storage.upsertFredItems(itemUpdates);
        processedCount += batch.length;
        console.log(`✅ [PriceStock] Upserted ${processedCount}/${records.length} items`);
      }

      const duration = Date.now() - startTime;
      await storage.updateFredSyncStatus('priceStock', {
        syncStatus: 'success',
        lastSuccessfulSync: new Date(),
        recordCount: processedCount,
        syncDuration: duration,
        lastError: null
      });

      console.log(`✅ [PriceStock] Upserted ${processedCount} items, skipped 0, failed 0 — ${duration}ms`);
      return { success: true, itemsProcessed: processedCount };

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error('[PriceStock] ERROR:', error instanceof Error ? error.stack : error);

      await storage.updateFredSyncStatus('priceStock', {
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
    return !!(settings?.fredApiKey && settings?.stockSyncEnabled);
  }
}

export const fredPriceStockSyncService = new FredPriceStockSyncService();
