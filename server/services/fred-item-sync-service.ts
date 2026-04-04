import { storage } from '../storage';
import { FredApiClient } from './fred-api-client';
import { FredSyncSettings, FredItem } from '@shared/schema';

export class FredItemSyncService {
  private apiClient: FredApiClient | null = null;
  private isRunning = false;
  private lastSyncTime: Date | null = null;

  constructor() {}

  logInit(): void {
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
      // - forceFullSync: start from 1900-01-01 and paginate via lastUpdatedDate cursor
      // - default: 1-day delta (single call, no pagination)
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

      // Process items in batches to avoid memory issues
      const batchSize = 100;
      let processedCount = 0;
      let skippedNullId = 0;
      // Track unique itemIds to detect duplicates across pages/batches
      const seenItemIds = new Set<number>();
      let collapsedDuplicates = 0;

      if (isFullSync) {
        // Full sync: paginate using lastUpdatedDate cursor until empty response
        let cursor = '1900-01-01T00:00:00Z';
        let pageNum = 0;

        console.log(`📦 [Items] Starting full sync with lastUpdatedDate cursor pagination`);

        while (true) {
          pageNum++;
          console.log(`📦 [Items] Full sync page ${pageNum} — cursor: ${cursor}`);

          const response = await this.apiClient.getItemsAsync(
            { lastUpdated: cursor },
            { maxPollTime: 600000 },
            async (responseId) => {
              await storage.updateFredSyncStatus('items', { pendingResponseId: responseId });
              console.log(`💾 Persisted Fred items responseId (page ${pageNum}): ${responseId}`);
            }
          );

          if (!response.data || !Array.isArray(response.data)) {
            throw new Error(`Invalid response from Fred API on full sync page ${pageNum}`);
          }

          const pageItems = response.data;
          console.log(`📦 [Items] Page ${pageNum}: received ${pageItems.length} items (cursor was ${cursor})`);

          if (pageItems.length === 0) {
            console.log(`📦 [Items] Empty page — full sync pagination complete after ${pageNum} page(s)`);
            break;
          }

          if (pageItems.length === 5000) {
            console.warn(`⚠️ [Items] Page ${pageNum} returned exactly 5,000 items — may not be the last page`);
          }

          if (pageNum === 1 && pageItems.length > 0) {
            // Diagnostic logging on first page only
            const nullSOH = pageItems.filter((i: any) =>
              (i.Inventory?.SOHQuantity ?? i.SOHQuantity ?? i.stockOnHand ?? i.stock) == null
            ).length;
            const nullRetailPrice = pageItems.filter((i: any) => (i.Prices?.RetailPrice ?? i.RetailPrice ?? i.price) == null).length;
            const nullBarcode = pageItems.filter((i: any) => !i.Barcodes?.length && !i.barcode).length;
            if (nullSOH || nullRetailPrice || nullBarcode) {
              console.log(`⚠️ [Items] ${nullSOH}/${pageItems.length} missing SOHQuantity; ${nullRetailPrice}/${pageItems.length} missing RetailPrice; ${nullBarcode}/${pageItems.length} missing barcode`);
            }
            const activeStatusSample = pageItems.slice(0, 10).map((i: any) => ({
              itemId: i.itemId || i.ItemId,
              inActive: i.inActive,
              Status: i.Status,
              isActive_resolved: i.Status ? i.Status === 'Active' : !i.inActive,
            }));
            console.log(`🔍 [Items] Active-status raw fields (first 10): ${JSON.stringify(activeStatusSample)}`);
            const allInactive = activeStatusSample.every((i: any) => !i.isActive_resolved);
            if (allInactive && activeStatusSample.length > 0) {
              console.warn(`⚠️ [Items] ALL sampled items resolve to isActive=false. This may be a genuine Fred data state or a field-name mismatch.`);
            }
            const sample = pageItems.slice(0, 3).map((i: any) => ({
              ItemId: i.itemId || i.ItemId,
              Description: i.name || i.Description,
              SOHQuantity: i.Inventory?.SOHQuantity ?? i.SOHQuantity ?? i.stock,
              RetailPrice: i.Prices?.RetailPrice ?? i.RetailPrice ?? i.price,
              barcode: i.Barcodes?.[0]?.Barcode ?? i.barcode ?? null
            }));
            console.log(`📋 [Items] Sample: ${JSON.stringify(sample)}`);
          }

          let items = pageItems;
          if (limit && limit > 0 && (processedCount + items.length) > limit) {
            const remaining = limit - processedCount;
            console.log(`🔒 Limiting page to first ${remaining} items (limit=${limit})`);
            items = items.slice(0, remaining);
          }

          // Process this page's items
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

            const validItems = transformedItems.filter((item) => item.itemId != null);
            skippedNullId += transformedItems.length - validItems.length;

            const uniqueItems = validItems.filter((item) => {
              const id = item.itemId as number;
              if (seenItemIds.has(id)) { collapsedDuplicates++; return false; }
              seenItemIds.add(id);
              return true;
            });

            if (uniqueItems.length > 0) {
              await storage.upsertFredItems(uniqueItems);
            }

            if (uniqueItems.length > 0) {
              const resolved = await storage.reconcileFredItemSeeds(uniqueItems.map(it => ({
                itemId: it.itemId as number,
                hqId: it.hqId ?? null,
                barcode: it.barcode ?? null,
              })));
              if (resolved > 0) console.log(`🌱 [Seeds] Resolved ${resolved} seeds in this batch`);
            }

            const upsertedItemIds = new Set(uniqueItems.map((u) => u.itemId as number));
            for (let j = 0; j < batch.length; j++) {
              const rawItem = batch[j];
              const transformed = transformedItems[j];
              if (!transformed.itemId) continue;
              if (!upsertedItemIds.has(transformed.itemId as number)) continue;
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
            console.log(`✅ [Items] Page ${pageNum} batch ${Math.ceil((i + batchSize) / batchSize)}: total upserted=${processedCount} (skipped null=${skippedNullId} dupes=${collapsedDuplicates})`);
          }

          // Advance cursor to lastUpdatedDate from this response
          if (response.lastUpdatedDate) {
            if (response.lastUpdatedDate === cursor) {
              console.warn(`⚠️ [Items] lastUpdatedDate did not advance (${cursor}) on page ${pageNum} — stopping to prevent infinite loop`);
              break;
            }
            cursor = response.lastUpdatedDate;
          } else {
            console.warn(`⚠️ [Items] No lastUpdatedDate in response on page ${pageNum} — stopping pagination`);
            break;
          }

          // If limit reached, stop
          if (limit && limit > 0 && processedCount >= limit) {
            console.log(`🔒 [Items] Limit of ${limit} reached — stopping pagination`);
            break;
          }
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
        console.log(`✅ [Items] Full sync complete: pages=${pageNum} upserted=${processedCount} skipped_null=${skippedNullId} collapsed_dupes=${collapsedDuplicates} — ${duration}ms`);

        return { success: true, itemsProcessed: processedCount };

      } else {
        // Delta sync (24h window or explicit override): single call, no pagination
        console.log(`📦 Fetching Fred items modified in last 24h (delta)`);

        const response = await this.apiClient.getItemsAsync(
          { lastUpdated },
          { maxPollTime: 300000 },
          async (responseId) => {
            await storage.updateFredSyncStatus('items', { pendingResponseId: responseId });
            console.log(`💾 Persisted Fred items responseId: ${responseId}`);
          }
        );

        if (!response.data || !Array.isArray(response.data)) {
          throw new Error('Invalid response from Fred API');
        }

        let items = response.data;
        const receivedCount = items.length;
        console.log(`📦 [Items] Received ${receivedCount} items from Fred API (delta)`);

        if (items.length > 0) {
          const nullSOH = items.filter((i: any) =>
            (i.Inventory?.SOHQuantity ?? i.SOHQuantity ?? i.stockOnHand ?? i.stock) == null
          ).length;
          const nullRetailPrice = items.filter((i: any) => (i.Prices?.RetailPrice ?? i.RetailPrice ?? i.price) == null).length;
          const nullBarcode = items.filter((i: any) => !i.Barcodes?.length && !i.barcode).length;
          if (nullSOH || nullRetailPrice || nullBarcode) {
            console.log(`⚠️ [Items] ${nullSOH}/${items.length} missing SOHQuantity; ${nullRetailPrice}/${items.length} missing RetailPrice; ${nullBarcode}/${items.length} missing barcode`);
          }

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

          const validItems = transformedItems.filter((item) => item.itemId != null);
          skippedNullId += transformedItems.length - validItems.length;

          const uniqueItems = validItems.filter((item) => {
            const id = item.itemId as number;
            if (seenItemIds.has(id)) { collapsedDuplicates++; return false; }
            seenItemIds.add(id);
            return true;
          });

          if (uniqueItems.length > 0) {
            await storage.upsertFredItems(uniqueItems);
          }

          if (uniqueItems.length > 0) {
            const resolved = await storage.reconcileFredItemSeeds(uniqueItems.map(it => ({
              itemId: it.itemId as number,
              hqId: it.hqId ?? null,
              barcode: it.barcode ?? null,
            })));
            if (resolved > 0) console.log(`🌱 [Seeds] Resolved ${resolved} seeds in this batch`);
          }

          const upsertedItemIds = new Set(uniqueItems.map((u) => u.itemId as number));
          for (let j = 0; j < batch.length; j++) {
            const rawItem = batch[j];
            const transformed = transformedItems[j];
            if (!transformed.itemId) continue;
            if (!upsertedItemIds.has(transformed.itemId as number)) continue;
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
        console.log(`✅ [Items] Delta sync complete: received=${receivedCount} upserted=${processedCount} skipped_null=${skippedNullId} collapsed_dupes=${collapsedDuplicates} — ${duration}ms`);

        return { success: true, itemsProcessed: processedCount };
      } // end else (delta)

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
   * Resume a seed-driven sync that was interrupted by a server restart.
   * Called at startup when fred_sync_status.items has a pending_response_id or current_cursor set.
   *
   * Strategy:
   * 1. If pending_response_id is set, attempt to poll for that response.
   *    - On success: process the page, then continue the cursor loop from the next cursor.
   *    - On failure (expired/timeout): fall through to step 2.
   * 2. If current_cursor is set (or step 1 failed), restart the cursor loop from current_cursor.
   *    - This avoids re-processing already-completed pages.
   * 3. If neither is set, this method is a no-op (no resume needed).
   */
  async resumeFromSavedState(): Promise<void> {
    await this.initialize();
    if (!this.apiClient) return;

    if (this.isRunning) {
      console.log('⚠️ [SeedSync/Resume] Fred item sync already running, skipping resumeFromSavedState');
      return;
    }

    const syncStatus = await storage.getFredSyncStatus('items');
    if (!syncStatus) return;

    // Only resume if the sync was actively in progress when the server restarted
    if (syncStatus.syncStatus !== 'syncing') return;

    const responseId = syncStatus.pendingResponseId;
    const savedCursor: string | null = syncStatus.currentCursor ?? null;

    // Nothing to resume — this sync wasn't a seed-sync or is already done
    if (!responseId && !savedCursor) return;

    console.log(`🔄 [SeedSync/Resume] Detected interrupted seed sync — responseId=${responseId ?? 'none'}, cursor=${savedCursor ?? 'none'}`);

    this.isRunning = true;
    const startTime = Date.now();

    await storage.updateFredSyncStatus('items', { syncStatus: 'syncing' });

    try {
      const MAX_CALLS = 10;
      const batchSize = 100;
      const seenItemIds = new Set<number>();
      let totalProcessed = 0;
      let callsMade = 0;
      let stats = await storage.getFredItemSeedStats();

      // Determine starting cursor: use saved cursor or fall back to epoch
      let cursor: string = savedCursor || '1900-01-01T00:00:00Z';

      // Step 1: If there's a pending responseId, try to resume polling it
      if (responseId) {
        console.log(`🔄 [SeedSync/Resume] Attempting to resume polling for responseId: ${responseId}`);
        try {
          const response = await this.apiClient.pollForResponseById(
            responseId,
            '/fred-office/items-async',
            { maxPollTime: 600000 }
          );

          if (response.data && Array.isArray(response.data) && response.data.length > 0) {
            const pageItems = response.data;
            console.log(`📦 [SeedSync/Resume] Resumed page: received ${pageItems.length} items`);

            for (let i = 0; i < pageItems.length; i += batchSize) {
              const batch = pageItems.slice(i, i + batchSize);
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

                const upsertedItemIds = new Set(uniqueItems.map((u: any) => u.itemId as number));
                for (let j = 0; j < batch.length; j++) {
                  const rawItem = batch[j];
                  const transformed = transformedItems[j];
                  if (!transformed.itemId || !upsertedItemIds.has(transformed.itemId)) continue;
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

                const resolved = await storage.reconcileFredItemSeeds(uniqueItems.map((i: any) => ({
                  itemId: i.itemId as number,
                  hqId: i.hqId ?? null,
                  barcode: i.barcode ?? null,
                })));
                if (resolved > 0) {
                  console.log(`🌱 [SeedSync/Resume] Resolved ${resolved} seeds from resumed page`);
                }
              }
              totalProcessed += uniqueItems.length;
            }

            // Advance cursor from the resumed page
            if (response.lastUpdatedDate && response.lastUpdatedDate !== cursor) {
              const nextCursor = response.lastUpdatedDate;
              await storage.updateFredSyncStatus('items', { pendingResponseId: null, currentCursor: nextCursor });
              cursor = nextCursor;
            } else {
              await storage.updateFredSyncStatus('items', { pendingResponseId: null });
            }

            stats = await storage.getFredItemSeedStats();
            console.log(`🌱 [SeedSync/Resume] After resumed page: ${stats.resolved} resolved, ${stats.unresolved} unresolved`);

            if (stats.unresolved === 0) {
              console.log(`✅ [SeedSync/Resume] All seeds resolved after resumed page`);
              await storage.updateFredSyncStatus('items', {
                syncStatus: 'success',
                lastSuccessfulSync: new Date(),
                recordCount: totalProcessed,
                syncDuration: Date.now() - startTime,
                lastError: null,
                pendingResponseId: null,
                currentCursor: null
              });
              return;
            }
          } else {
            // Empty page — clear responseId and continue cursor loop
            await storage.updateFredSyncStatus('items', { pendingResponseId: null });
            console.log(`📦 [SeedSync/Resume] Resumed page was empty — continuing cursor loop`);
          }
        } catch (pollError) {
          const pollMsg = pollError instanceof Error ? pollError.message : String(pollError);
          console.warn(`⚠️ [SeedSync/Resume] Polling failed (responseId may have expired): ${pollMsg}`);
          // Clear the stale responseId and fall through to cursor-based restart
          await storage.updateFredSyncStatus('items', { pendingResponseId: null });
          console.log(`🔄 [SeedSync/Resume] Falling back to cursor restart from: ${cursor}`);
        }
      }

      // Step 2: Continue cursor loop from current cursor (either resumed from above or from savedCursor)
      console.log(`🔄 [SeedSync/Resume] Continuing cursor loop from: ${cursor}`);

      // Track whether the loop exited cleanly (pagination complete / all seeds resolved)
      // or abruptly (invalid response, stuck cursor, no lastUpdatedDate, max calls hit).
      let loopExitedCleanly = false;
      let loopStopReason = '';

      while (callsMade < MAX_CALLS) {
        callsMade++;
        console.log(`🌱 [SeedSync/Resume] Call ${callsMade}/${MAX_CALLS} — cursor: ${cursor}`);

        // Persist cursor before the async call
        await storage.updateFredSyncStatus('items', { currentCursor: cursor });

        const response = await this.apiClient.getItemsAsync(
          { lastUpdated: cursor },
          { maxPollTime: 600000 },
          async (newResponseId) => {
            await storage.updateFredSyncStatus('items', { pendingResponseId: newResponseId });
            console.log(`💾 [SeedSync/Resume] Persisted responseId for call ${callsMade}: ${newResponseId}`);
          }
        );

        if (!response.data || !Array.isArray(response.data)) {
          loopStopReason = `invalid response on call ${callsMade}`;
          console.warn(`⚠️ [SeedSync/Resume] ${loopStopReason}, stopping`);
          await storage.updateFredSyncStatus('items', { pendingResponseId: null });
          break;
        }

        const pageItems = response.data;
        console.log(`📦 [SeedSync/Resume] Call ${callsMade}: received ${pageItems.length} items`);

        if (pageItems.length === 0) {
          console.log(`📦 [SeedSync/Resume] Empty response — pagination complete`);
          await storage.updateFredSyncStatus('items', { pendingResponseId: null });
          loopExitedCleanly = true;
          break;
        }

        // Advance cursor immediately after confirming data — before item processing
        // so a server restart during upsert resumes from the NEXT page, not this one.
        let cursorAdvancedThisPage = false;
        {
          let nextCursor: string | null = null;
          if (response.lastUpdatedDate && response.lastUpdatedDate !== cursor) {
            nextCursor = response.lastUpdatedDate;
          } else if (response.lastUpdatedDate === cursor) {
            console.warn(`⚠️ [SeedSync/Resume] lastUpdatedDate did not advance (${cursor}) — will stop after this page`);
          } else {
            // Fallback: derive next cursor from the max modifiedDate in the batch
            const maxDate = pageItems.reduce((max: string | null, item: any) => {
              const d = item.modifiedDate || item.ModifiedDateTime;
              if (!d) return max;
              return max === null || d > max ? d : max;
            }, null as string | null);
            if (maxDate) {
              nextCursor = maxDate;
              console.log(`🔄 [SeedSync/Resume] No lastUpdatedDate — derived next cursor from batch max: ${nextCursor}`);
            } else {
              console.warn(`⚠️ [SeedSync/Resume] No lastUpdatedDate and no modifiedDate in batch — cannot advance cursor`);
            }
          }
          if (nextCursor) {
            await storage.updateFredSyncStatus('items', { pendingResponseId: null, currentCursor: nextCursor });
            cursor = nextCursor;
            cursorAdvancedThisPage = true;
            console.log(`🔄 [SeedSync/Resume] Cursor advanced to ${cursor} before item processing`);
          }
        }

        let batchProcessed = 0;

        for (let i = 0; i < pageItems.length; i += batchSize) {
          const batch = pageItems.slice(i, i + batchSize);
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

            const upsertedItemIds = new Set(uniqueItems.map((u: any) => u.itemId as number));
            for (let j = 0; j < batch.length; j++) {
              const rawItem = batch[j];
              const transformed = transformedItems[j];
              if (!transformed.itemId || !upsertedItemIds.has(transformed.itemId)) continue;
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

            const resolved = await storage.reconcileFredItemSeeds(uniqueItems.map((i: any) => ({
              itemId: i.itemId as number,
              hqId: i.hqId ?? null,
              barcode: i.barcode ?? null,
            })));
            if (resolved > 0) {
              console.log(`🌱 [SeedSync/Resume] Resolved ${resolved} seeds on call ${callsMade}`);
            }
          }
          batchProcessed += uniqueItems.length;
        }

        totalProcessed += batchProcessed;
        stats = await storage.getFredItemSeedStats();
        console.log(`🌱 [SeedSync/Resume] After call ${callsMade}: ${stats.resolved} resolved, ${stats.unresolved} unresolved`);

        if (stats.unresolved === 0) {
          console.log(`✅ [SeedSync/Resume] All seeds resolved`);
          await storage.updateFredSyncStatus('items', { pendingResponseId: null });
          loopExitedCleanly = true;
          break;
        }

        // Cursor was already advanced before item processing above.
        // If cursor could not advance, stop to prevent an infinite loop.
        if (!cursorAdvancedThisPage) {
          loopStopReason = response.lastUpdatedDate === cursor
            ? `lastUpdatedDate did not advance (${cursor})`
            : 'no lastUpdatedDate and no modifiedDate in batch';
          console.warn(`⚠️ [SeedSync/Resume] ${loopStopReason} — stopping`);
          break;
        }
      }

      if (callsMade >= MAX_CALLS && !loopExitedCleanly) {
        loopStopReason = `reached max calls (${MAX_CALLS})`;
        console.warn(`⚠️ [SeedSync/Resume] ${loopStopReason}`);
      }

      const duration = Date.now() - startTime;
      if (loopExitedCleanly) {
        await storage.updateFredSyncStatus('items', {
          syncStatus: 'success',
          lastSuccessfulSync: new Date(),
          recordCount: totalProcessed,
          syncDuration: duration,
          lastError: null,
          pendingResponseId: null,
          currentCursor: null
        });
        console.log(`✅ [SeedSync/Resume] Completed successfully: processed=${totalProcessed} in ${duration}ms`);
      } else {
        const reason = loopStopReason || 'unknown stop condition';
        await storage.updateFredSyncStatus('items', {
          syncStatus: 'failed',
          lastFailedSync: new Date(),
          lastError: `Resume stopped early: ${reason}`,
          syncDuration: duration,
          pendingResponseId: null,
          currentCursor: null
        });
        console.warn(`⚠️ [SeedSync/Resume] Stopped without completing: ${reason} — processed=${totalProcessed} in ${duration}ms`);
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error('[SeedSync/Resume] ERROR:', error instanceof Error ? error.stack : error);
      await storage.updateFredSyncStatus('items', {
        syncStatus: 'failed',
        lastFailedSync: new Date(),
        lastError: errorMessage,
        pendingResponseId: null,
        currentCursor: null
      });
    } finally {
      this.isRunning = false;
    }
  }

  /**
   * Seed-driven full catalogue sync.
   * Uses the lastUpdatedDate cursor pattern: starts at '1900-01-01T00:00:00Z', pages through
   * all items in batches of up to 5,000, reconciling seeds after each batch.
   * Stops when the response is empty, all seeds are resolved, or MAX_CALLS is reached.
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

      // lastUpdatedDate cursor loop: start from epoch, page through all items
      let cursor = '1900-01-01T00:00:00Z';
      let stats = await storage.getFredItemSeedStats();
      seedsResolved = stats.resolved;
      const batchSize = 100;
      const seenItemIds = new Set<number>();

      console.log(`🌱 [SeedSync] Starting cursor pagination (${stats.unresolved} seeds unresolved)`);

      while (callsMade < MAX_CALLS) {
        callsMade++;
        console.log(`🌱 [SeedSync] Call ${callsMade}/${MAX_CALLS} — cursor: ${cursor}`);

        // Persist cursor before the async call so a restart can resume from here
        await storage.updateFredSyncStatus('items', { currentCursor: cursor });

        const response = await this.apiClient.getItemsAsync(
          { lastUpdated: cursor },
          { maxPollTime: 600000 },
          async (responseId) => {
            await storage.updateFredSyncStatus('items', { pendingResponseId: responseId });
            console.log(`💾 [SeedSync] Persisted responseId for call ${callsMade}: ${responseId}`);
          }
        );

        if (!response.data || !Array.isArray(response.data)) {
          console.warn(`⚠️ [SeedSync] Invalid response on call ${callsMade}, stopping`);
          break;
        }

        const pageItems = response.data;
        console.log(`📦 [SeedSync] Call ${callsMade}: received ${pageItems.length} items`);

        if (pageItems.length === 0) {
          console.log(`📦 [SeedSync] Empty response — pagination complete after ${callsMade} call(s)`);
          await storage.updateFredSyncStatus('items', { pendingResponseId: null });
          break;
        }

        if (pageItems.length === 5000) {
          console.warn(`⚠️ [SeedSync] Call ${callsMade} returned exactly 5,000 items — may not be the last page`);
        }

        // Advance cursor immediately after confirming data — before item processing
        // so a server restart during upsert resumes from the NEXT page, not this one.
        let cursorAdvancedThisPage = false;
        {
          let nextCursor: string | null = null;
          if (response.lastUpdatedDate && response.lastUpdatedDate !== cursor) {
            nextCursor = response.lastUpdatedDate;
          } else if (response.lastUpdatedDate === cursor) {
            console.warn(`⚠️ [SeedSync] lastUpdatedDate did not advance (${cursor}) — will stop after this page`);
          } else {
            // Fallback: derive next cursor from the max modifiedDate in the batch
            const maxDate = pageItems.reduce((max: string | null, item: any) => {
              const d = item.modifiedDate || item.ModifiedDateTime;
              if (!d) return max;
              return max === null || d > max ? d : max;
            }, null as string | null);
            if (maxDate) {
              nextCursor = maxDate;
              console.log(`🔄 [SeedSync] No lastUpdatedDate — derived next cursor from batch max: ${nextCursor}`);
            } else {
              console.warn(`⚠️ [SeedSync] No lastUpdatedDate and no modifiedDate in batch — cannot advance cursor`);
            }
          }
          if (nextCursor) {
            await storage.updateFredSyncStatus('items', { pendingResponseId: null, currentCursor: nextCursor });
            cursor = nextCursor;
            cursorAdvancedThisPage = true;
            console.log(`🔄 [SeedSync] Cursor advanced to ${cursor} before item processing`);
          }
        }

        let batchProcessed = 0;

        for (let i = 0; i < pageItems.length; i += batchSize) {
          const batch = pageItems.slice(i, i + batchSize);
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

            const upsertedItemIds = new Set(uniqueItems.map((u: any) => u.itemId as number));
            for (let j = 0; j < batch.length; j++) {
              const rawItem = batch[j];
              const transformed = transformedItems[j];
              if (!transformed.itemId || !upsertedItemIds.has(transformed.itemId)) continue;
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

            const resolved = await storage.reconcileFredItemSeeds(uniqueItems.map((i: any) => ({
              itemId: i.itemId as number,
              hqId: i.hqId ?? null,
              barcode: i.barcode ?? null,
            })));
            if (resolved > 0) {
              console.log(`🌱 [SeedSync] Resolved ${resolved} seeds on call ${callsMade}`);
            }
          }

          batchProcessed += uniqueItems.length;
        }

        totalProcessed += batchProcessed;

        // Re-check seed stats
        stats = await storage.getFredItemSeedStats();
        seedsResolved = stats.resolved;
        console.log(`🌱 [SeedSync] After call ${callsMade}: ${stats.resolved} resolved, ${stats.unresolved} unresolved — page items=${pageItems.length}`);

        if (stats.unresolved === 0) {
          console.log(`✅ [SeedSync] All seeds resolved after ${callsMade} call(s)`);
          await storage.updateFredSyncStatus('items', { pendingResponseId: null });
          break;
        }

        // Cursor was already advanced before item processing above.
        // If cursor could not advance, stop to prevent an infinite loop.
        if (!cursorAdvancedThisPage) {
          const reason = response.lastUpdatedDate === cursor
            ? `lastUpdatedDate did not advance (${cursor})`
            : 'no lastUpdatedDate and no modifiedDate in batch';
          console.warn(`⚠️ [SeedSync] ${reason} on call ${callsMade} — stopping to prevent infinite loop`);
          await storage.updateFredSyncStatus('items', { pendingResponseId: null });
          break;
        }
      }

      if (callsMade >= MAX_CALLS && stats.unresolved > 0) {
        console.warn(`⚠️ [SeedSync] Reached max calls (${MAX_CALLS}) — ${stats.unresolved} seeds still unresolved`);
      } else if (stats.unresolved > 0) {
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
        pendingResponseId: null,
        currentCursor: null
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
        syncDuration: Date.now() - startTime,
        pendingResponseId: null,
        currentCursor: null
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