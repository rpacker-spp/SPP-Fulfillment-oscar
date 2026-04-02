import { storage } from '../storage';
import { FredApiClient } from './fred-api-client';
import { FredSyncSettings, FredItem } from '@shared/schema';

export class FredItemSyncService {
  private apiClient: FredApiClient | null = null;
  private isRunning = false;
  private lastSyncTime: Date | null = null;

  constructor() {
    console.log('🏪 Fred Item Sync Service initialized (v2)');
  }

  /**
   * Initialize the service with settings
   */
  async initialize(): Promise<void> {
    const settings = await storage.getFredSyncSettings();
    if (settings) {
      this.apiClient = FredApiClient.fromSettings(settings);
    }
  }

  /**
   * Perform a full or incremental sync of Fred items
   */
  async syncItems(forceFullSync = false, limit?: number, lastUpdatedOverride?: string): Promise<{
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
      
      // Determine lastUpdated filter:
      // - lastUpdatedOverride: explicit window (used by expanding lookback passes)
      // - forceFullSync: no filter (pull everything)
      // - default: 1-day delta
      let lastUpdated: string | undefined;
      if (lastUpdatedOverride !== undefined) {
        lastUpdated = lastUpdatedOverride;
      } else if (!forceFullSync) {
        const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
        lastUpdated = oneDayAgo.toISOString();
      }

      // Update sync status to "syncing"
      await storage.updateFredSyncStatus('items', {
        syncStatus: 'syncing',
        lastSyncedAt: new Date()
      });

      const isFullSync = !lastUpdated;
      console.log(`📦 Fetching Fred items${lastUpdated ? ` modified in last 24h (delta)` : ' (full sync)'}`);

      // Fetch items from Fred API (use longer timeout for full syncs)
      // Persist the responseId before polling so we can resume after a restart
      const response = await this.apiClient.getItemsAsync(
        { lastUpdated },
        isFullSync ? { maxPollTime: 600000 } : { maxPollTime: 300000 },
        async (responseId) => {
          await storage.updateFredSyncStatus('items', { pendingResponseId: responseId });
          console.log(`💾 Persisted Fred items responseId: ${responseId}`);
        }
      );

      if (!response.data || !Array.isArray(response.data)) {
        throw new Error('Invalid response from Fred API');
      }

      let items = response.data;
      const syncLabel = isFullSync ? 'full sync' : '24h delta';
      const receivedCount = items.length;
      console.log(`📦 [Items] Received ${receivedCount} items from Fred API (${syncLabel})`);

      // Warn if API appears to have capped the response at exactly 5,000 on a full sync
      if (isFullSync && receivedCount === 5000) {
        console.warn(`⚠️ [Items] Received exactly 5,000 items on a full sync — the Fred API may be capping results. If LIVE has more items, a server-side page limit may apply.`);
      }

      if (items.length > 0) {
        // Field gap warnings — check nested (QAT), flat PascalCase, and flat camelCase (LIVE)
        const nullSOH = items.filter((i: any) =>
          (i.Inventory?.SOHQuantity ?? i.SOHQuantity ?? i.stockOnHand ?? i.stock) == null
        ).length;
        const nullRetailPrice = items.filter((i: any) => (i.Prices?.RetailPrice ?? i.RetailPrice ?? i.price) == null).length;
        const nullBarcode = items.filter((i: any) => !i.Barcodes?.length && !i.barcode).length;
        if (nullSOH || nullRetailPrice || nullBarcode) {
          console.log(`⚠️ [Items] ${nullSOH}/${items.length} missing SOHQuantity; ${nullRetailPrice}/${items.length} missing RetailPrice; ${nullBarcode}/${items.length} missing barcode`);
        }

        // Log raw active-status fields for the first 10 items to diagnose is_active issues
        const activeStatusSample = items.slice(0, 10).map((i: any) => ({
          itemId: i.itemId || i.ItemId,
          inActive: i.inActive,
          Status: i.Status,
          isActive_resolved: i.Status ? i.Status === 'Active' : !i.inActive,
        }));
        console.log(`🔍 [Items] Active-status raw fields (first 10): ${JSON.stringify(activeStatusSample)}`);
        const allInactive = activeStatusSample.every((i: any) => !i.isActive_resolved);
        if (allInactive && activeStatusSample.length > 0) {
          console.warn(`⚠️ [Items] ALL sampled items resolve to isActive=false. inActive values: [${activeStatusSample.map((i: any) => i.inActive).join(', ')}]. Status values: [${activeStatusSample.map((i: any) => i.Status ?? 'undefined').join(', ')}]. This may be a genuine Fred data state (all items marked inactive) or a field-name mismatch.`);
        }

        // Sample first 3
        const sample = items.slice(0, 3).map((i: any) => ({
          ItemId: i.itemId || i.ItemId,
          Description: i.name || i.Description,
          SOHQuantity: i.Inventory?.SOHQuantity ?? i.SOHQuantity ?? i.stock,
          RetailPrice: i.Prices?.RetailPrice ?? i.RetailPrice ?? i.price,
          barcode: i.Barcodes?.[0]?.Barcode ?? i.barcode ?? null
        }));
        console.log(`📋 [Items] Sample: ${JSON.stringify(sample)}`);
      }

      if (limit && limit > 0 && items.length > limit) {
        console.log(`🔒 Limiting sync to first ${limit} items (out of ${items.length})`);
        items = items.slice(0, limit);
      }

      // Process items in batches to avoid memory issues
      const batchSize = 100;
      let processedCount = 0;
      let skippedNullId = 0;
      // Track unique itemIds to detect duplicates across batches
      const seenItemIds = new Set<number>();
      let collapsedDuplicates = 0;

      for (let i = 0; i < items.length; i += batchSize) {
        const batch = items.slice(i, i + batchSize);
        
        // Transform Fred API items to our database format
        // Fred API uses nested PascalCase (e.g. item.Inventory.SOHQuantity, item.Prices.RetailPrice)
        // with flat camelCase as fallback for older API format
        const transformedItems: Partial<FredItem>[] = batch.map((item: any) => {
          const primaryVendor = item.Vendors?.find((v: any) => v.IsPrimaryVendor) || item.Vendors?.[0];
          return {
            itemId: item.itemId || item.ItemId,
            hqId: item.appCatHqId ?? (item.APPCatItemId ? parseInt(item.APPCatItemId) : undefined),
            code: item.code || item.ItemId,
            barcode: item.Barcodes?.[0]?.Barcode ?? item.barcode,
            sku: item.code || item.ItemId,
            itemName: item.name || item.Description,
            description: item.name || item.Description,
            categoryId: item.categoryId,
            departmentId: item.departmentId,
            supplierId: item.primarySupplierId,

            retailPrice: (item.Prices?.RetailPrice ?? item.RetailPrice ?? item.price)?.toString(),
            retailPriceExGst: (item.Prices?.RetailPriceExGST ?? item.RetailPriceExGST)?.toString(),
            recommendedRetailPrice: (item.Prices?.RecommendedRetailPrice ?? item.RecommendedRetailPrice ?? item.rrp)?.toString(),
            costPrice: (item.Prices?.Cost ?? item.CostPrice ?? item.cost)?.toString(),
            averageCost: (item.Prices?.AverageCost ?? item.AverageCostPrice)?.toString(),
            rrp: (item.Prices?.RecommendedRetailPrice ?? item.RecommendedRetailPrice ?? item.rrp)?.toString(),
            salePrice: item.salePrice?.toString(),
            taxType: item.taxType,

            uom: item.UOM,
            packSize: item.PackSize?.toString(),
            brand: item.Extension?.Brand,
            primaryVendorId: primaryVendor?.Id,
            primaryVendorName: primaryVendor?.Name,
            primaryVendorCode: primaryVendor?.Code,
            // primaryVendorExternalId intentionally omitted — sourced exclusively via supplier-items sync

            stockOnHand: (item.Inventory?.SOHQuantity ?? item.SOHQuantity ?? item.stock)?.toString() || "0",
            minimumStock: item.reorderPoint?.toString(),
            maximumStock: item.restockLevel?.toString(),
            quantityCommitted: item.quantityCommitted?.toString(),
            quantityOnOrder: item.quantityOnOrder?.toString(),

            isActive: item.Status ? item.Status === 'Active' : !item.inActive,
            doNotOrder: item.doNotOrder || false,
            managedProduct: item.managedProduct || false,
            isScript: false,
            scriptNumber: null,

            lastReceived: item.lastReceived && item.lastReceived !== "1800-01-01T00:00:00" ? new Date(item.lastReceived) : undefined,
            fredCreatedDate: (item.createdDate || item.CreatedDateTime) ? new Date(item.createdDate || item.CreatedDateTime) : undefined,
            fredModifiedDate: (item.modifiedDate || item.ModifiedDateTime) ? new Date(item.modifiedDate || item.ModifiedDateTime) : undefined,
            syncedAt: new Date()
          };
        });

        // Filter items with null itemId and count them as skipped
        const validItems = transformedItems.filter((item) => item.itemId != null);
        skippedNullId += transformedItems.length - validItems.length;

        // Detect duplicate itemIds (across all batches).
        // Policy: first-seen-wins — the first occurrence in the API response is kept.
        // Fred typically returns each itemId once per sync; duplicates are rare data anomalies.
        const uniqueItems = validItems.filter((item) => {
          const id = item.itemId as number;
          if (seenItemIds.has(id)) {
            collapsedDuplicates++;
            return false;
          }
          seenItemIds.add(id);
          return true;
        });

        // Upsert items to database (only valid, unique items)
        if (uniqueItems.length > 0) {
          await storage.upsertFredItems(uniqueItems);
        }

        // Seed reconciliation: match newly synced items back to unresolved fred_item_seeds
        if (uniqueItems.length > 0) {
          const resolved = await storage.reconcileFredItemSeeds(uniqueItems.map(i => ({
            itemId: i.itemId as number,
            hqId: i.hqId ?? null,
            barcode: i.barcode ?? null,
          })));
          if (resolved > 0) {
            console.log(`🌱 [Seeds] Resolved ${resolved} seeds in this batch`);
          }
        }

        // Build a set of itemIds that were upserted in this batch (for barcode processing)
        const upsertedItemIds = new Set(uniqueItems.map((u) => u.itemId as number));

        // Persist all barcodes for each item into fred_item_barcodes
        // Supports both nested Barcodes array (new API) and flat barcode string (old API)
        for (let j = 0; j < batch.length; j++) {
          const rawItem = batch[j];
          const transformed = transformedItems[j];
          if (!transformed.itemId) continue;
          if (!upsertedItemIds.has(transformed.itemId as number)) continue; // skip duplicates/nulls
          let barcodes: Array<{ barcode: string; barcodeSetupId?: number; isActive: boolean; isPrimary: boolean }> = [];
          if (rawItem.Barcodes && Array.isArray(rawItem.Barcodes)) {
            barcodes = rawItem.Barcodes
              .filter((b: any) => b.Barcode)
              .map((b: any, idx: number) => ({
                barcode: b.Barcode as string,
                barcodeSetupId: b.BarcodeSetupId,
                isActive: b.Active !== 'N',
                isPrimary: idx === 0
              }));
          } else if (rawItem.barcode) {
            barcodes = [{ barcode: rawItem.barcode as string, isActive: true, isPrimary: true }];
          }
          if (barcodes.length > 0) {
            await storage.upsertFredItemBarcodes(transformed.itemId as number, barcodes);
          }
        }

        processedCount += uniqueItems.length;

        console.log(`✅ [Items] Batch ${Math.ceil((i + batchSize) / batchSize)}: upserted ${processedCount}/${items.length} (skipped null=${skippedNullId} dupes=${collapsedDuplicates})`);
      }

      // Update sync status — clear the pending responseId on success
      const duration = Date.now() - startTime;
      await storage.updateFredSyncStatus('items', {
        syncStatus: 'success',
        lastSuccessfulSync: new Date(),
        recordCount: processedCount,
        syncDuration: duration,
        lastError: null,
        pendingResponseId: null
      });

      this.lastSyncTime = new Date();
      console.log(`✅ [Items] Sync complete: received=${receivedCount} upserted=${processedCount} skipped_null=${skippedNullId} collapsed_dupes=${collapsedDuplicates} — ${duration}ms`);

      return { 
        success: true, 
        itemsProcessed: processedCount 
      };

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error('[Items] ERROR:', error instanceof Error ? error.stack : error);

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

  /**
   * Resume polling for a pending responseId after an app restart.
   * Called at startup if fred_sync_status.items has a pending_response_id.
   */
  async resumePendingSync(): Promise<void> {
    await this.initialize();
    if (!this.apiClient) return;

    const syncStatus = await storage.getFredSyncStatus('items');
    const responseId = syncStatus?.pendingResponseId;
    if (!responseId) return;

    if (this.isRunning) {
      console.log('⚠️ Fred item sync already running, skipping resume');
      return;
    }

    console.log(`🔄 Resuming Fred item sync for responseId: ${responseId}`);
    this.isRunning = true;
    const startTime = Date.now();

    // Set status to 'syncing' immediately so the UI doesn't flash "failed" while we poll
    await storage.updateFredSyncStatus('items', { syncStatus: 'syncing' });

    try {
      const response = await this.apiClient.pollForResponseById(
        responseId,
        '/fred-office/items-async',
        { maxPollTime: 600000 }
      );

      if (!response.data || !Array.isArray(response.data)) {
        throw new Error('Invalid response from Fred API on resume');
      }

      const items = response.data;
      console.log(`📊 [Resume] Received ${items.length} items from Fred`);

      const batchSize = 100;
      let processedCount = 0;

      for (let i = 0; i < items.length; i += batchSize) {
        const batch = items.slice(i, i + batchSize);
        const transformedItems: Partial<FredItem>[] = batch.map((item: any) => {
          const primaryVendor = item.Vendors?.find((v: any) => v.IsPrimaryVendor) || item.Vendors?.[0];
          return {
            itemId: item.itemId || item.ItemId,
            hqId: item.appCatHqId ?? (item.APPCatItemId ? parseInt(item.APPCatItemId) : undefined),
            code: item.code || item.ItemId,
            barcode: item.Barcodes?.[0]?.Barcode ?? item.barcode,
            sku: item.code || item.ItemId,
            itemName: item.name || item.Description,
            description: item.name || item.Description,
            categoryId: item.categoryId,
            departmentId: item.departmentId,
            supplierId: item.primarySupplierId,
            retailPrice: (item.Prices?.RetailPrice ?? item.RetailPrice ?? item.price)?.toString(),
            retailPriceExGst: (item.Prices?.RetailPriceExGST ?? item.RetailPriceExGST)?.toString(),
            recommendedRetailPrice: (item.Prices?.RecommendedRetailPrice ?? item.RecommendedRetailPrice ?? item.rrp)?.toString(),
            costPrice: (item.Prices?.Cost ?? item.CostPrice ?? item.cost)?.toString(),
            averageCost: (item.Prices?.AverageCost ?? item.AverageCostPrice)?.toString(),
            rrp: (item.Prices?.RecommendedRetailPrice ?? item.RecommendedRetailPrice ?? item.rrp)?.toString(),
            salePrice: item.salePrice?.toString(),
            taxType: item.taxType,
            uom: item.UOM,
            packSize: item.PackSize?.toString(),
            brand: item.Extension?.Brand,
            primaryVendorId: primaryVendor?.Id,
            primaryVendorName: primaryVendor?.Name,
            primaryVendorCode: primaryVendor?.Code,
            // primaryVendorExternalId intentionally omitted — sourced exclusively via supplier-items sync
            stockOnHand: (item.Inventory?.SOHQuantity ?? item.SOHQuantity ?? item.stock)?.toString() || "0",
            minimumStock: item.reorderPoint?.toString(),
            maximumStock: item.restockLevel?.toString(),
            quantityCommitted: item.quantityCommitted?.toString(),
            quantityOnOrder: item.quantityOnOrder?.toString(),
            isActive: item.Status ? item.Status === 'Active' : !item.inActive,
            doNotOrder: item.doNotOrder || false,
            managedProduct: item.managedProduct || false,
            isScript: false,
            scriptNumber: null,
            lastReceived: item.lastReceived && item.lastReceived !== "1800-01-01T00:00:00" ? new Date(item.lastReceived) : undefined,
            fredCreatedDate: (item.createdDate || item.CreatedDateTime) ? new Date(item.createdDate || item.CreatedDateTime) : undefined,
            fredModifiedDate: (item.modifiedDate || item.ModifiedDateTime) ? new Date(item.modifiedDate || item.ModifiedDateTime) : undefined,
            syncedAt: new Date()
          };
        });

        await storage.upsertFredItems(transformedItems);

        for (let j = 0; j < batch.length; j++) {
          const rawItem = batch[j];
          const transformed = transformedItems[j];
          if (!transformed.itemId) continue;
          let barcodes: Array<{ barcode: string; barcodeSetupId?: number; isActive: boolean; isPrimary: boolean }> = [];
          if (rawItem.Barcodes && Array.isArray(rawItem.Barcodes)) {
            barcodes = rawItem.Barcodes
              .filter((b: any) => b.Barcode)
              .map((b: any, idx: number) => ({
                barcode: b.Barcode as string,
                barcodeSetupId: b.BarcodeSetupId,
                isActive: b.Active !== 'N',
                isPrimary: idx === 0
              }));
          } else if (rawItem.barcode) {
            barcodes = [{ barcode: rawItem.barcode as string, isActive: true, isPrimary: true }];
          }
          if (barcodes.length > 0) {
            await storage.upsertFredItemBarcodes(transformed.itemId as number, barcodes);
          }
        }

        // Reconcile seeds after each batch (same as normal syncItems)
        const seedItems = transformedItems
          .filter(i => i.itemId != null)
          .map(i => ({ itemId: i.itemId as number, hqId: i.hqId ?? null, barcode: i.barcode ?? null }));
        if (seedItems.length > 0) {
          try {
            const resolved = await storage.reconcileFredItemSeeds(seedItems);
            if (resolved > 0) console.log(`🌱 [Resume] Reconciled ${resolved} seed(s) in this batch`);
          } catch (e) {
            console.warn('[Resume] Seed reconciliation error:', e instanceof Error ? e.message : String(e));
          }
        }

        processedCount += batch.length;
        console.log(`✅ [Resume] Processed ${processedCount}/${items.length} items`);
      }

      const duration = Date.now() - startTime;
      await storage.updateFredSyncStatus('items', {
        syncStatus: 'success',
        lastSuccessfulSync: new Date(),
        recordCount: processedCount,
        syncDuration: duration,
        lastError: null,
        pendingResponseId: null
      });

      this.lastSyncTime = new Date();
      console.log(`✅ [Resume] Fred item sync completed: ${processedCount} items in ${duration}ms`);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error('[Items/Resume] ERROR:', error instanceof Error ? error.stack : error);
      this.isRunning = false;
      // ResponseId may have expired — transition directly to syncing state and start fresh
      // (avoid "failed" flash when recovery is automatic)
      console.log('🔄 [Resume] Starting fresh full sync after failed resume...');
      await storage.updateFredSyncStatus('items', {
        syncStatus: 'syncing',
        lastError: errorMessage,
        pendingResponseId: null
      });
      await this.syncItems(true);
      return;
    } finally {
      this.isRunning = false;
    }
  }

  /**
   * Seed-driven full catalogue sync.
   * 1. Runs an initial full sync call (no date filter).
   * 2. Reconciles seeds against the results.
   * 3. Queries which seeds are still unresolved and what quarterly date windows their fredModifiedDate falls into.
   * 4. Calls getItemsAsync({ lastUpdated: windowStart }) for each distinct window that has unresolved seeds.
   * 5. Reconciles after each call.
   * 6. Stops when all seeds are resolved or MAX_CALLS is reached.
   */
  async syncItemsFromSeeds(): Promise<{
    success: boolean;
    totalProcessed: number;
    callsMade: number;
    seedsResolved: number;
    seedsRemaining: number;
    error?: string;
  }> {
    if (this.isRunning) {
      return { success: false, totalProcessed: 0, callsMade: 0, seedsResolved: 0, seedsRemaining: 0, error: 'Sync already in progress' };
    }

    const MAX_CALLS = 10;
    const startTime = Date.now();
    let totalProcessed = 0;
    let callsMade = 0;
    let seedsResolved = 0;

    this.isRunning = true;

    try {
      await this.initialize();
      if (!this.apiClient) {
        throw new Error('Fred API client not initialized - missing API key');
      }

      await storage.updateFredSyncStatus('items', { syncStatus: 'syncing', lastSyncedAt: new Date() });

      // --- Step 1: initial full sync call ---
      // Temporarily release isRunning so syncItems() can acquire it
      this.isRunning = false;
      console.log(`🌱 [SeedSync] Starting initial full sync call (call 1/${MAX_CALLS})`);
      const initialResult = await this.syncItems(true);
      // Re-acquire after syncItems releases it in its finally block
      this.isRunning = true;
      callsMade++;
      totalProcessed += initialResult.itemsProcessed;
      if (!initialResult.success) {
        throw new Error(initialResult.error || 'Initial full sync failed');
      }

      // --- Step 2: check remaining unresolved seeds ---
      let stats = await storage.getFredItemSeedStats();
      seedsResolved = stats.resolved;
      console.log(`🌱 [SeedSync] After initial call: ${stats.resolved} resolved, ${stats.unresolved} unresolved`);

      // --- Steps 3-6: targeted window calls ---
      // Snapshot all unresolved windows upfront and iterate through them in order.
      // After each call we re-check whether seeds remain unresolved before moving on.
      const pendingWindows = await storage.getUnresolvedSeedDateWindows();
      if (pendingWindows.length === 0 && stats.unresolved > 0) {
        console.log(`🌱 [SeedSync] No date windows found for remaining unresolved seeds (may have null fredModifiedDate)`);
      }
      let windowIdx = 0;
      while (stats.unresolved > 0 && callsMade < MAX_CALLS && windowIdx < pendingWindows.length) {
        const win = pendingWindows[windowIdx];
        windowIdx++;
        // Normalize windowStart to ISO8601 (date_trunc returns a timestamp string like "2024-01-01 00:00:00")
        const windowStartIso = new Date(win.windowStart).toISOString();
        callsMade++;
        console.log(`🌱 [SeedSync] Call ${callsMade}/${MAX_CALLS}: fetching items modified since ${windowStartIso} (${win.count} seeds in this window)`);

        const response = await this.apiClient.getItemsAsync(
          { lastUpdated: windowStartIso },
          { maxPollTime: 600000 }
        );

        if (!response.data || !Array.isArray(response.data)) {
          console.warn(`⚠️ [SeedSync] Invalid response for window ${windowStartIso}, skipping`);
          break;
        }

        const items = response.data;
        console.log(`📦 [SeedSync] Received ${items.length} items for window starting ${windowStartIso}`);

        // Process items (same transform/upsert logic as syncItems)
        const batchSize = 100;
        const seenItemIds = new Set<number>();
        let batchProcessed = 0;

        for (let i = 0; i < items.length; i += batchSize) {
          const batch = items.slice(i, i + batchSize);
          const transformedItems: any[] = batch.map((item: any) => {
            const primaryVendor = item.Vendors?.find((v: any) => v.IsPrimaryVendor) || item.Vendors?.[0];
            return {
              itemId: item.itemId || item.ItemId,
              hqId: item.appCatHqId ?? (item.APPCatItemId ? parseInt(item.APPCatItemId) : undefined),
              code: item.code || item.ItemId,
              barcode: item.Barcodes?.[0]?.Barcode ?? item.barcode,
              sku: item.code || item.ItemId,
              itemName: item.name || item.Description,
              description: item.name || item.Description,
              categoryId: item.categoryId,
              departmentId: item.departmentId,
              supplierId: item.primarySupplierId,
              retailPrice: (item.Prices?.RetailPrice ?? item.RetailPrice ?? item.price)?.toString(),
              retailPriceExGst: (item.Prices?.RetailPriceExGST ?? item.RetailPriceExGST)?.toString(),
              recommendedRetailPrice: (item.Prices?.RecommendedRetailPrice ?? item.RecommendedRetailPrice ?? item.rrp)?.toString(),
              costPrice: (item.Prices?.Cost ?? item.CostPrice ?? item.cost)?.toString(),
              averageCost: (item.Prices?.AverageCost ?? item.AverageCostPrice)?.toString(),
              rrp: (item.Prices?.RecommendedRetailPrice ?? item.RecommendedRetailPrice ?? item.rrp)?.toString(),
              salePrice: item.salePrice?.toString(),
              taxType: item.taxType,
              uom: item.UOM,
              packSize: item.PackSize?.toString(),
              brand: item.Extension?.Brand,
              primaryVendorId: primaryVendor?.Id,
              primaryVendorName: primaryVendor?.Name,
              primaryVendorCode: primaryVendor?.Code,
              stockOnHand: (item.Inventory?.SOHQuantity ?? item.SOHQuantity ?? item.stock)?.toString() || "0",
              minimumStock: item.reorderPoint?.toString(),
              maximumStock: item.restockLevel?.toString(),
              quantityCommitted: item.quantityCommitted?.toString(),
              quantityOnOrder: item.quantityOnOrder?.toString(),
              isActive: item.Status ? item.Status === 'Active' : !item.inActive,
              doNotOrder: item.doNotOrder || false,
              managedProduct: item.managedProduct || false,
              isScript: false,
              scriptNumber: null,
              lastReceived: item.lastReceived && item.lastReceived !== "1800-01-01T00:00:00" ? new Date(item.lastReceived) : undefined,
              fredCreatedDate: (item.createdDate || item.CreatedDateTime) ? new Date(item.createdDate || item.CreatedDateTime) : undefined,
              fredModifiedDate: (item.modifiedDate || item.ModifiedDateTime) ? new Date(item.modifiedDate || item.ModifiedDateTime) : undefined,
              syncedAt: new Date()
            };
          });

          const validItems = transformedItems.filter(item => item.itemId != null);
          const uniqueItems = validItems.filter(item => {
            if (seenItemIds.has(item.itemId)) return false;
            seenItemIds.add(item.itemId);
            return true;
          });

          if (uniqueItems.length > 0) {
            await storage.upsertFredItems(uniqueItems);

            // Upsert barcodes
            for (let j = 0; j < batch.length; j++) {
              const rawItem = batch[j];
              const transformed = transformedItems[j];
              if (!transformed.itemId || !seenItemIds.has(transformed.itemId)) continue;
              let barcodes: Array<{ barcode: string; barcodeSetupId?: number; isActive: boolean; isPrimary: boolean }> = [];
              if (rawItem.Barcodes && Array.isArray(rawItem.Barcodes)) {
                barcodes = rawItem.Barcodes
                  .filter((b: any) => b.Barcode)
                  .map((b: any, idx: number) => ({
                    barcode: b.Barcode as string,
                    barcodeSetupId: b.BarcodeSetupId,
                    isActive: b.Active !== 'N',
                    isPrimary: idx === 0
                  }));
              } else if (rawItem.barcode) {
                barcodes = [{ barcode: rawItem.barcode as string, isActive: true, isPrimary: true }];
              }
              if (barcodes.length > 0) {
                await storage.upsertFredItemBarcodes(transformed.itemId, barcodes);
              }
            }

            // Reconcile seeds
            const resolved = await storage.reconcileFredItemSeeds(uniqueItems.map((i: any) => ({
              itemId: i.itemId as number,
              hqId: i.hqId ?? null,
              barcode: i.barcode ?? null,
            })));
            if (resolved > 0) {
              console.log(`🌱 [SeedSync] Resolved ${resolved} seeds from window ${windowStartIso}`);
            }
          }

          batchProcessed += uniqueItems.length;
        }

        totalProcessed += batchProcessed;

        // Re-check stats after this window
        stats = await storage.getFredItemSeedStats();
        seedsResolved = stats.resolved;
        console.log(`🌱 [SeedSync] After call ${callsMade}: ${stats.resolved} resolved, ${stats.unresolved} unresolved`);
      }

      if (stats.unresolved === 0) {
        console.log(`✅ [SeedSync] All seeds resolved after ${callsMade} API calls`);
      } else {
        console.log(`⚠️ [SeedSync] Stopped after ${callsMade} calls — ${stats.unresolved} seeds still unresolved`);
      }

      // Write a final aggregate status update so the UI reflects the full run totals
      const duration = Date.now() - startTime;
      await storage.updateFredSyncStatus('items', {
        syncStatus: 'success',
        lastSuccessfulSync: new Date(),
        recordCount: totalProcessed,
        syncDuration: duration,
        lastError: null,
        pendingResponseId: null
      });

      return {
        success: true,
        totalProcessed,
        callsMade,
        seedsResolved,
        seedsRemaining: stats.unresolved,
      };

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error('[SeedSync] ERROR:', error instanceof Error ? error.stack : error);
      await storage.updateFredSyncStatus('items', {
        syncStatus: 'failed',
        lastFailedSync: new Date(),
        lastError: errorMessage,
        syncDuration: Date.now() - startTime
      });
      return {
        success: false,
        totalProcessed,
        callsMade,
        seedsResolved,
        seedsRemaining: -1,
        error: errorMessage,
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

      const response = await this.apiClient.getItemsAsync({}, { maxPollTime: 600000 });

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
          itemId: item.itemId || item.ItemId,
          retailPrice: (item.Prices?.RetailPrice ?? item.RetailPrice ?? item.price)?.toString(),
          retailPriceExGst: (item.Prices?.RetailPriceExGST ?? item.RetailPriceExGST)?.toString(),
          recommendedRetailPrice: (item.Prices?.RecommendedRetailPrice ?? item.RecommendedRetailPrice ?? item.rrp)?.toString(),
          costPrice: (item.Prices?.Cost ?? item.CostPrice ?? item.cost)?.toString(),
          averageCost: (item.Prices?.AverageCost ?? item.AverageCostPrice)?.toString(),
          rrp: (item.Prices?.RecommendedRetailPrice ?? item.RecommendedRetailPrice ?? item.rrp)?.toString(),
          salePrice: item.salePrice?.toString(),
          stockOnHand: (item.Inventory?.SOHQuantity ?? item.SOHQuantity ?? item.stock)?.toString(),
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
      console.error('[Items/PriceSync] ERROR:', error instanceof Error ? error.stack : error);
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