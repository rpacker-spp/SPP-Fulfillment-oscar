import { storage } from '../storage';
import { FredApiClient } from './fred-api-client';
import { FredSyncSettings, FredItem } from '@shared/schema';

export class FredItemSyncService {
  private apiClient: FredApiClient | null = null;
  private isRunning = false;
  private lastSyncTime: Date | null = null;

  constructor() {
    console.log('🏪 Fred Item Sync Service initialized');
  }

  /**
   * Initialize the service with settings
   */
  async initialize(): Promise<void> {
    const settings = await storage.getFredSyncSettings();
    if (settings && settings.fredApiKey) {
      this.apiClient = FredApiClient.fromSettings(settings);
    }
  }

  /**
   * Perform a full or incremental sync of Fred items
   */
  async syncItems(forceFullSync = false): Promise<{
    success: boolean;
    itemsProcessed: number;
    error?: string;
  }> {
    if (this.isRunning) {
      return { 
        success: false, 
        itemsProcessed: 0, 
        error: 'Sync already in progress' 
      };
    }

    this.isRunning = true;
    const startTime = Date.now();

    try {
      // Ensure we have an API client
      await this.initialize();
      if (!this.apiClient) {
        throw new Error('Fred API client not initialized - missing API key');
      }

      // Get the last sync status
      const syncStatus = await storage.getFredSyncStatus('items');
      
      // Determine if we should do incremental or full sync
      let lastUpdated: string | undefined;
      if (!forceFullSync && syncStatus?.lastSuccessfulSync) {
        lastUpdated = FredApiClient.formatDate(syncStatus.lastSuccessfulSync);
      }

      // Update sync status to "syncing"
      await storage.updateFredSyncStatus('items', {
        syncStatus: 'syncing',
        lastSyncedAt: new Date()
      });

      console.log(`📦 Fetching Fred items${lastUpdated ? ` updated since ${lastUpdated}` : ' (full sync)'}`);

      // Fetch items from Fred API
      const response = await this.apiClient.getItemsAsync({
        lastUpdated
      });

      if (!response.data || !Array.isArray(response.data)) {
        throw new Error('Invalid response from Fred API');
      }

      const items = response.data;
      console.log(`📊 Received ${items.length} items from Fred`);

      // Process items in batches to avoid memory issues
      const batchSize = 100;
      let processedCount = 0;

      for (let i = 0; i < items.length; i += batchSize) {
        const batch = items.slice(i, i + batchSize);
        
        // Transform Fred API items to our database format
        const transformedItems: Partial<FredItem>[] = batch.map(item => ({
          itemId: item.itemId,
          hqId: item.appCatHqId || item.hqId,
          barcode: item.barcode || item.barcodes?.[0], // Handle multiple barcodes
          sku: item.sku || item.reorderNumber,
          itemName: item.itemName || item.description,
          description: item.description,
          categoryId: item.categoryId,
          departmentId: item.departmentId,
          supplierId: item.primarySupplierId || item.supplierId,
          
          // Pricing
          retailPrice: item.retailPrice?.toString(),
          costPrice: item.costPrice?.toString(),
          taxAmount: item.taxAmount?.toString(),
          
          // Stock (will be updated by stock sync service)
          stockOnHand: item.stock?.toString() || "0",
          minimumStock: item.minimumStock?.toString(),
          maximumStock: item.maximumStock?.toString(),
          
          // Status
          isActive: item.isActive !== false,
          isScript: item.isScript || false,
          scriptNumber: item.scriptNumber,
          
          // Metadata
          fredModifiedDate: item.modifiedDate ? new Date(item.modifiedDate) : undefined,
          syncedAt: new Date()
        }));

        // Upsert items to database
        await storage.upsertFredItems(transformedItems);
        processedCount += batch.length;
        
        console.log(`✅ Processed ${processedCount}/${items.length} items`);
      }

      // Update sync status
      const duration = Date.now() - startTime;
      await storage.updateFredSyncStatus('items', {
        syncStatus: 'success',
        lastSuccessfulSync: new Date(),
        recordCount: processedCount,
        syncDuration: duration,
        lastError: null
      });

      this.lastSyncTime = new Date();
      console.log(`✅ Fred item sync completed: ${processedCount} items in ${duration}ms`);

      return { 
        success: true, 
        itemsProcessed: processedCount 
      };

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error('❌ Fred item sync failed:', errorMessage);

      // Update sync status with error
      await storage.updateFredSyncStatus('items', {
        syncStatus: 'failed',
        lastFailedSync: new Date(),
        lastError: errorMessage,
        syncDuration: Date.now() - startTime
      });

      return { 
        success: false, 
        itemsProcessed: 0, 
        error: errorMessage 
      };
    } finally {
      this.isRunning = false;
    }
  }

  async syncPricesOnly(): Promise<{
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

      console.log('💰 Fetching Fred items for price-only sync...');

      const response = await this.apiClient.getItemsAsync({});

      if (!response.data || !Array.isArray(response.data)) {
        throw new Error('Invalid response from Fred API');
      }

      const items = response.data;
      console.log(`💰 Received ${items.length} items for price update`);

      const batchSize = 100;
      let processedCount = 0;

      for (let i = 0; i < items.length; i += batchSize) {
        const batch = items.slice(i, i + batchSize);
        const priceUpdates: Partial<FredItem>[] = batch.map((item: any) => ({
          itemId: item.itemId,
          retailPrice: item.retailPrice?.toString(),
          costPrice: item.costPrice?.toString(),
          taxAmount: item.taxAmount?.toString(),
          syncedAt: new Date()
        }));

        await storage.upsertFredItems(priceUpdates);
        processedCount += batch.length;
        console.log(`💰 Updated prices for ${processedCount}/${items.length} items`);
      }

      const duration = Date.now() - startTime;
      console.log(`✅ Fred price-only sync completed: ${processedCount} items in ${duration}ms`);

      return { success: true, itemsProcessed: processedCount };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error('❌ Fred price sync failed:', errorMessage);
      return { success: false, itemsProcessed: 0, error: errorMessage };
    } finally {
      this.isRunning = false;
    }
  }

  /**
   * Get sync statistics
   */
  async getSyncStats(): Promise<{
    totalItems: number;
    lastSync: Date | null;
    isRunning: boolean;
  }> {
    const itemCount = await storage.countFredItems();
    const syncStatus = await storage.getFredSyncStatus('items');

    return {
      totalItems: itemCount,
      lastSync: syncStatus?.lastSuccessfulSync || null,
      isRunning: this.isRunning
    };
  }

  /**
   * Search for items by SKU or barcode
   */
  async searchItems(query: string): Promise<FredItem[]> {
    // First check if it's a barcode
    const byBarcode = await storage.getFredItemByBarcode(query);
    if (byBarcode) {
      return [byBarcode];
    }

    // Then check if it's a SKU
    const bySku = await storage.getFredItemBySku(query);
    if (bySku) {
      return [bySku];
    }

    // Otherwise do a general search
    return storage.searchFredItems(query, 10);
  }

  /**
   * Check if service is ready to sync
   */
  async isReady(): Promise<boolean> {
    const settings = await storage.getFredSyncSettings();
    return !!(settings?.fredApiKey && settings?.itemSyncEnabled);
  }
}

// Create and export singleton instance
export const fredItemSyncService = new FredItemSyncService();