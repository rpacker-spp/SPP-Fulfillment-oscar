import { storage } from '../storage';
import { FredApiClient } from './fred-api-client';
import { fredMatchingService } from './fred-matching-service';
import type { FredStockLevel, FredItem } from '@shared/schema';

export class FredStockSyncService {
  private apiClient: FredApiClient | null = null;
  private isRunning = false;

  constructor() {}

  logInit(): void {
    console.log('📦 Fred Stock Sync Service initialized');
  }

  async initialize(): Promise<void> {
    const settings = await storage.getFredSyncSettings();
    if (settings) {
      this.apiClient = FredApiClient.fromSettings(settings);
    }
  }

  async syncStockLevels(forceFullSync = false): Promise<{
    success: boolean;
    stockUpdatesProcessed: number;
    error?: string;
  }> {
    if (this.isRunning) {
      return { 
        success: false, 
        stockUpdatesProcessed: 0, 
        error: 'Sync already in progress' 
      };
    }

    this.isRunning = true;
    const startTime = Date.now();

    try {
      await this.initialize();
      if (!this.apiClient) {
        throw new Error('Fred API client not initialized - missing API key');
      }

      const syncStatus = await storage.getFredSyncStatus('stock');
      
      let lastUpdated: string | undefined;
      if (!forceFullSync && syncStatus?.lastSuccessfulSync) {
        lastUpdated = FredApiClient.formatDate(syncStatus.lastSuccessfulSync);
      }

      await storage.updateFredSyncStatus('stock', {
        syncStatus: 'syncing',
        lastSyncedAt: new Date()
      });

      console.log(`📊 Fetching Fred stock levels${lastUpdated ? ` updated since ${lastUpdated}` : ' (full sync)'}`);

      const response = await this.apiClient.getStockByHqIdAsync({
        lastUpdated
      });

      if (!response.data || !Array.isArray(response.data)) {
        throw new Error('Invalid response from Fred API');
      }

      const stockLevels = response.data;
      console.log(`📦 Received ${stockLevels.length} stock updates from Fred`);

      // Process stock levels in batches
      const batchSize = 100;
      let processedCount = 0;
      const transformedStockLevels: Partial<FredStockLevel>[] = [];
      const itemUpdates: Partial<FredItem>[] = [];
      
      for (let i = 0; i < stockLevels.length; i += batchSize) {
        const batch = stockLevels.slice(i, i + batchSize);
        
        for (const stockData of batch) {
          // Resolve via matching service — try hqId first (legacy camelCase format),
          // then fall back to ItemId/itemId lookup (PascalCase format)
          let item = stockData.appCatHqId
            ? await fredMatchingService.resolveByHqId(stockData.appCatHqId)
            : undefined;

          if (!item) {
            const fredItemId = stockData.ItemId || String(stockData.itemId || '');
            if (fredItemId) {
              item = await storage.getFredItemBySku(fredItemId);
            }
          }

          if (item) {
            // Get the previous stock level
            const previousLevel = item.stockOnHand ? parseFloat(item.stockOnHand) : 0;
            const newLevel = stockData.Inventory?.SOHQuantity ?? stockData.SOHQuantity ?? stockData.stock ?? 0;
            
            transformedStockLevels.push({
              itemId: item.itemId,
              hqId: stockData.appCatHqId,
              barcode: item.barcode,
              stockOnHand: newLevel.toString(),
              availableStock: newLevel.toString(),
              previousLevel: previousLevel.toString(),
              changeAmount: (newLevel - previousLevel).toString(),
              changeReason: lastUpdated ? 'Incremental sync' : 'Full sync',
              fredModifiedDate: (stockData.modifiedDate || stockData.ModifiedDateTime) ? new Date(stockData.modifiedDate || stockData.ModifiedDateTime) : undefined,
              syncedAt: new Date()
            });
            
            // Queue item update
            itemUpdates.push({
              itemId: item.itemId,
              stockOnHand: newLevel.toString(),
              availableStock: newLevel.toString()
            });
          } else {
            console.warn(`⚠️ Stock update for unknown item HQ ID: ${stockData.appCatHqId}`);
          }
        }
        
        processedCount += batch.length;
        console.log(`✅ Processed ${processedCount}/${stockLevels.length} stock updates`);
      }
      
      // Batch update all stock levels and items at once
      if (transformedStockLevels.length > 0) {
        console.log(`💾 Saving ${transformedStockLevels.length} stock levels...`);
        await storage.upsertFredStockLevels(transformedStockLevels);
        
        console.log(`💾 Updating ${itemUpdates.length} item stock levels...`);
        await storage.upsertFredItems(itemUpdates);
      }

      const duration = Date.now() - startTime;
      await storage.updateFredSyncStatus('stock', {
        syncStatus: 'success',
        lastSuccessfulSync: new Date(),
        recordCount: processedCount,
        syncDuration: duration,
        lastError: null
      });

      console.log(`✅ Fred stock sync completed: ${processedCount} updates in ${duration}ms`);

      const settings = await storage.getFredSyncSettings();
      const lowStockThreshold = settings?.lowStockThreshold ?? 10;
      const lowStockItems = await storage.getFredLowStockItems(lowStockThreshold);
      if (lowStockItems.length > 0) {
        console.log(`⚠️ ${lowStockItems.length} items are low on stock (below ${lowStockThreshold})`);
      }

      return { 
        success: true, 
        stockUpdatesProcessed: processedCount 
      };

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error('❌ Fred stock sync failed:', errorMessage);

      await storage.updateFredSyncStatus('stock', {
        syncStatus: 'failed',
        lastFailedSync: new Date(),
        lastError: errorMessage,
        syncDuration: Date.now() - startTime
      });

      return { 
        success: false, 
        stockUpdatesProcessed: 0, 
        error: errorMessage 
      };
    } finally {
      this.isRunning = false;
    }
  }

  async getLowStockItems(threshold: number): Promise<any[]> {
    return storage.getFredLowStockItems(threshold);
  }

  async isReady(): Promise<boolean> {
    const settings = await storage.getFredSyncSettings();
    return !!(settings?.fredApiKey && settings?.stockSyncEnabled);
  }
}

export const fredStockSyncService = new FredStockSyncService();