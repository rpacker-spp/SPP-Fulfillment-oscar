import { storage } from '../storage';
import { FredApiClient } from './fred-api-client';
import type { FredItem } from '@shared/schema';

/**
 * FredPriceStockSyncService
 *
 * Uses the LIVE async endpoint POST /fred-office/items/get-price-stock-async
 * with polling on GET /fred-office/items/get-price-stock-response.
 *
 * For delta syncs a lastUpdated date is passed in the POST body.
 * Full syncs omit it (forceFullSync=true).
 *
 * The response shape is confirmed at runtime by logging the first-item field keys.
 * Known candidate fields (may vary by LIVE version):
 *   itemId / ItemId, stockOnHand / SOHQuantity / stock,
 *   retailPrice / RetailPrice, retailPriceExGST / RetailPriceExGST,
 *   costPrice / CostPrice, averageCostPrice / AverageCostPrice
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
   * Sync price and stock using the LIVE get-price-stock-async endpoint.
   * Pass forceFullSync=true to omit the date filter and fetch ALL items.
   */
  async syncPriceAndStock(forceFullSync = false): Promise<{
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

      await storage.updateFredSyncStatus('priceStock', {
        syncStatus: 'syncing',
        lastSyncedAt: new Date()
      });

      let lastUpdated: string | undefined;
      if (forceFullSync) {
        console.log(`💹 [PriceStock] Initiating get-price-stock-async FULL sync (no date filter)`);
      } else {
        const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
        lastUpdated = oneDayAgo.toISOString();
        console.log(`💹 [PriceStock] Initiating get-price-stock-async delta since ${lastUpdated}`);
      }

      const response = await this.apiClient.getPriceStockAsync(
        lastUpdated ? { lastUpdated } : undefined,
        forceFullSync ? { maxPollTime: 600000 } : { maxPollTime: 300000 }
      );

      // Normalise: response may use { data: [...] } or be an array directly
      const records: any[] = Array.isArray(response)
        ? response
        : Array.isArray(response.data)
          ? response.data
          : [];

      console.log(`💹 [PriceStock] ${records.length} items received (${forceFullSync ? 'full sync' : 'delta: last 24h'})`);

      if (records.length > 0) {
        // Helper: resolve a field from multiple casing/naming variants
        const sohOf = (r: any) =>
          r.stockOnHand ?? r.SOHQuantity ?? r.stock ?? r.soh ?? null;
        const priceOf = (r: any) =>
          r.retailPrice ?? r.RetailPrice ?? null;

        const nullSOH = records.filter((r: any) => sohOf(r) == null).length;
        const nullRetailPrice = records.filter((r: any) => priceOf(r) == null).length;
        if (nullSOH || nullRetailPrice) {
          console.log(`⚠️ [PriceStock] ${nullSOH} items had null SOH; ${nullRetailPrice} had null RetailPrice`);
        }
        const sample = records.slice(0, 3).map((r: any) => ({
          itemId: r.itemId ?? r.ItemId,
          description: r.name ?? r.Description,
          soh: sohOf(r),
          retailPrice: priceOf(r)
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

      // Process in batches; track records skipped due to missing itemId
      const batchSize = 100;
      let processedCount = 0;
      let skippedCount = 0;

      for (let i = 0; i < records.length; i += batchSize) {
        const batch = records.slice(i, i + batchSize);

        const validBatch = batch.filter((record: any) =>
          (record.itemId ?? record.ItemId) != null
        );
        skippedCount += batch.length - validBatch.length;

        const itemUpdates: Partial<FredItem>[] = validBatch.map((record: any) => {
          // Support both camelCase (LIVE flat format) and PascalCase (legacy format)
          const itemId = record.itemId ?? record.ItemId;
          const soh = record.stockOnHand ?? record.SOHQuantity ?? record.stock ?? record.soh;
          const retailPrice = record.retailPrice ?? record.RetailPrice;
          const retailPriceExGst = record.retailPriceExGST ?? record.RetailPriceExGST;
          const costPrice = record.costPrice ?? record.CostPrice;
          const averageCost = record.averageCostPrice ?? record.AverageCostPrice;

          // Promotion / sale price — check common field name variants returned by LIVE.
          // promotionPrice / PromotionPrice: explicit promo price field
          // salePrice / SalePrice: generic sale price
          // promotions[0].price / Promotions[0].Price: array of promotion objects
          const promotions: any[] = record.promotions ?? record.Promotions ?? [];
          const promoPrice =
            record.promotionPrice ?? record.PromotionPrice ??
            record.salePrice ?? record.SalePrice ??
            (promotions.length > 0
              ? (promotions[0].price ?? promotions[0].Price ?? null)
              : null);

          return {
            itemId,
            stockOnHand: soh?.toString() ?? undefined,
            availableStock: soh?.toString() ?? undefined,
            retailPrice: retailPrice?.toString() ?? undefined,
            retailPriceExGst: retailPriceExGst?.toString() ?? undefined,
            costPrice: costPrice?.toString() ?? undefined,
            averageCost: averageCost?.toString() ?? undefined,
            // Map promotion price to salePrice column (null clears any existing promo)
            salePrice: promoPrice != null ? promoPrice.toString() : undefined,
            syncedAt: new Date()
          };
        });

        if (itemUpdates.length > 0) {
          await storage.upsertFredItems(itemUpdates);
        }
        processedCount += validBatch.length;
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

      console.log(`✅ [PriceStock] Updated ${processedCount}, skipped ${skippedCount} (no itemId) — ${duration}ms`);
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
