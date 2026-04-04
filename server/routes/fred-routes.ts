import { Router, type Request, type Response } from 'express';
import getRawBody from 'raw-body';
import { requirePermission } from '../routes';
import { storage } from '../storage';
import { fredSyncScheduler } from '../services/fred-sync-scheduler';
import { fredItemSyncService } from '../services/fred-item-sync-service';
import { fredSupplierSyncService } from '../services/fred-supplier-sync-service';
import { fredStockSyncService } from '../services/fred-stock-sync-service';
import { fredInvoiceSyncService } from '../services/fred-invoice-sync-service';
import { fredOrderSyncService } from '../services/fred-order-sync-service';
import { fredCategorySyncService } from '../services/fred-category-sync-service';
import { fredPriceStockSyncService } from '../services/fred-price-stock-sync-service';
import { fredMatchingService } from '../services/fred-matching-service';
import { FredApiClient, FredApiError } from '../services/fred-api-client';
import type { FredItem } from '@shared/schema';
import { getOrder as getBcOrder } from '../services/bigcommerceOrders';

/**
 * Extract CSV text from a multipart/form-data or JSON request body.
 * For multipart: reads the raw body and extracts the file field named 'file' or 'csv'.
 * For JSON: reads csvContent field (plain text or base64-encoded).
 */
async function extractCsvText(req: Request): Promise<string | null> {
  const contentType = req.headers['content-type'] || '';
  if (contentType.includes('multipart/form-data')) {
    const boundary = contentType.split('boundary=')[1]?.trim();
    if (!boundary) return null;
    const rawBuf = await getRawBody(req, { limit: '20mb' });
    const raw = rawBuf.toString('binary');
    const parts = raw.split(`--${boundary}`);
    for (const part of parts) {
      if (part.startsWith('--') || part.trim() === '') continue;
      const [headerSection, ...bodyParts] = part.split('\r\n\r\n');
      if (!headerSection) continue;
      const isFilePart = /content-disposition.*name="(file|csv)"/i.test(headerSection);
      if (isFilePart && bodyParts.length > 0) {
        const body = bodyParts.join('\r\n\r\n');
        return Buffer.from(body.replace(/\r\n--$/, '').replace(/\r\n$/, ''), 'binary').toString('utf-8');
      }
    }
    return null;
  }
  // JSON body fallback: accepts plain text or base64
  const { csvContent } = req.body || {};
  if (!csvContent) return null;
  if (csvContent.includes('base64,')) {
    return Buffer.from(csvContent.split('base64,')[1], 'base64').toString('utf-8');
  }
  if (/^[A-Za-z0-9+/]+=*$/.test(csvContent.replace(/\s/g, '')) && csvContent.length > 100) {
    try {
      const decoded = Buffer.from(csvContent, 'base64').toString('utf-8');
      if (decoded.includes(',') || decoded.includes('\n')) return decoded;
    } catch { /* not base64, use as-is */ }
  }
  return csvContent as string;
}

const router = Router();

// Internal test endpoint for order preview/sync (localhost only, temporary)
router.post('/admin/fred/test-order/:orderId', async (req, res) => {
  const forwarded = req.headers['x-forwarded-for'];
  const ip = req.ip || req.socket.remoteAddress;
  if (forwarded || (ip !== '127.0.0.1' && ip !== '::1' && ip !== '::ffff:127.0.0.1')) {
    return res.status(403).json({ error: 'Localhost only' });
  }
  try {
    const { orderId } = req.params;
    const { send = false } = req.body || {};
    
    const payload = await fredOrderSyncService.generateFredPayload(orderId, false);
    
    if (!send) {
      return res.json({ mode: 'preview', ...payload });
    }
    
    if (!payload.success) {
      return res.json({ mode: 'blocked', ...payload });
    }
    
    const dryRun = req.body?.dryRun === true;
    const syncResult = await fredOrderSyncService.syncOrder(orderId, dryRun);
    return res.json({ mode: dryRun ? 'dry_run' : 'sent', ...syncResult });
  } catch (error) {
    console.error('Error in test order endpoint:', error);
    res.status(500).json({ error: String(error) });
  }
});

// Internal test endpoint for item sync (localhost only, temporary)
router.post('/admin/fred/sync/test-items', async (req, res) => {
  const forwarded = req.headers['x-forwarded-for'];
  const ip = req.ip || req.socket.remoteAddress;
  if (forwarded || (ip !== '127.0.0.1' && ip !== '::1' && ip !== '::ffff:127.0.0.1')) {
    return res.status(403).json({ error: 'Localhost only' });
  }
  const limit = req.body?.limit ? parseInt(req.body.limit, 10) : undefined;
  console.log(`🧪 Test item sync triggered with limit: ${limit} (background)`);
  // Fire and forget — respond immediately so the connection doesn't block
  res.json({ success: true, message: 'Full Fred item sync started in background' });
  fredItemSyncService.syncItems(true, limit).then(result => {
    console.log(`🧪 Test item sync completed:`, JSON.stringify(result));
  }).catch(err => {
    console.error(`🧪 Test item sync failed:`, err.message);
  });
});

// Internal test endpoint to fetch a single item by itemId from Fred API (localhost only, temporary)
router.get('/admin/fred/test-item/:itemId', async (req, res) => {
  const forwarded = req.headers['x-forwarded-for'];
  const ip = req.ip || req.socket.remoteAddress;
  if (forwarded || (ip !== '127.0.0.1' && ip !== '::1' && ip !== '::ffff:127.0.0.1')) {
    return res.status(403).json({ error: 'Localhost only' });
  }
  try {
    const itemId = parseInt(req.params.itemId, 10);
    const settings = await storage.getFredSyncSettings();
    if (!settings) return res.status(500).json({ error: 'No Fred settings' });
    const client = FredApiClient.fromSettings(settings);
    if (!client) return res.status(500).json({ error: 'Fred API client not initialized' });
    console.log(`🧪 Fetching single Fred item by itemId: ${itemId}`);
    const response = await client.getItemsAsync({ itemId });
    res.json(response);
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unknown error';
    res.status(500).json({ error: msg });
  }
});

// POST /api/admin/fred/sync-item — refresh a single item from Fred by barcode, SKU, or itemId
// Accessible to all admin users with manage_integrations permission.
router.post('/admin/fred/sync-item', requirePermission('admin:manage_integrations'), async (req, res) => {
  const startTime = Date.now();
  try {
    const { barcode, sku, itemId: itemIdRaw } = req.body || {};

    if (!barcode && !sku && itemIdRaw == null) {
      return res.status(400).json({ error: 'Provide at least one of: barcode, sku, or itemId' });
    }

    // Resolve Fred itemId from local DB if not provided directly
    let resolvedItemId: number | undefined = itemIdRaw != null ? parseInt(String(itemIdRaw), 10) : undefined;

    if (!resolvedItemId && barcode) {
      const existing = await storage.getFredItemByAnyBarcode(String(barcode));
      if (existing) resolvedItemId = existing.itemId ?? undefined;
    }

    if (!resolvedItemId && sku) {
      const existing = await storage.getFredItemBySku(String(sku));
      if (existing) resolvedItemId = existing.itemId ?? undefined;
    }

    if (!resolvedItemId) {
      return res.status(404).json({ error: 'Item not found in local database. Run a full sync first, or provide a valid itemId.' });
    }

    const settings = await storage.getFredSyncSettings();
    if (!settings) return res.status(500).json({ error: 'No Fred settings found' });

    const client = FredApiClient.fromSettings(settings);
    if (!client) return res.status(500).json({ error: 'Fred API client not initialized — check credentials' });

    console.log(`🔄 [SingleItemSync] Fetching itemId=${resolvedItemId} from Fred...`);
    const response = await client.getItemsAsync({ itemId: resolvedItemId }, { maxPollTime: 120000 });

    if (!response.data || !Array.isArray(response.data) || response.data.length === 0) {
      return res.status(404).json({ error: `Item ${resolvedItemId} not found in Fred API response` });
    }

    const rawItem = response.data[0];
    const primaryVendor = rawItem.Vendors?.find((v: any) => v.IsPrimaryVendor) || rawItem.Vendors?.[0];

    const transformed: Partial<FredItem> = {
      itemId: rawItem.itemId || rawItem.ItemId,
      hqId: rawItem.appCatHqId ?? (rawItem.APPCatItemId ? parseInt(rawItem.APPCatItemId) : undefined),
      code: rawItem.code || rawItem.ItemId,
      barcode: rawItem.Barcodes?.[0]?.Barcode ?? rawItem.barcode,
      sku: rawItem.code || rawItem.ItemId,
      itemName: rawItem.name || rawItem.Description,
      description: rawItem.name || rawItem.Description,
      categoryId: rawItem.categoryId,
      departmentId: rawItem.departmentId,
      supplierId: rawItem.primarySupplierId,
      retailPrice: (rawItem.Prices?.RetailPrice ?? rawItem.RetailPrice ?? rawItem.price)?.toString(),
      retailPriceExGst: (rawItem.Prices?.RetailPriceExGST ?? rawItem.RetailPriceExGST)?.toString(),
      recommendedRetailPrice: (rawItem.Prices?.RecommendedRetailPrice ?? rawItem.RecommendedRetailPrice ?? rawItem.rrp)?.toString(),
      costPrice: (rawItem.Prices?.Cost ?? rawItem.CostPrice ?? rawItem.cost)?.toString(),
      averageCost: (rawItem.Prices?.AverageCost ?? rawItem.AverageCostPrice)?.toString(),
      rrp: (rawItem.Prices?.RecommendedRetailPrice ?? rawItem.RecommendedRetailPrice ?? rawItem.rrp)?.toString(),
      salePrice: rawItem.salePrice?.toString(),
      taxType: rawItem.taxType,
      uom: rawItem.UOM,
      packSize: rawItem.PackSize?.toString(),
      brand: rawItem.Extension?.Brand,
      primaryVendorId: primaryVendor?.Id,
      primaryVendorName: primaryVendor?.Name,
      primaryVendorCode: primaryVendor?.Code,
      stockOnHand: (rawItem.Inventory?.SOHQuantity ?? rawItem.SOHQuantity ?? rawItem.stock)?.toString() || '0',
      minimumStock: rawItem.reorderPoint?.toString(),
      maximumStock: rawItem.restockLevel?.toString(),
      quantityCommitted: rawItem.quantityCommitted?.toString(),
      quantityOnOrder: rawItem.quantityOnOrder?.toString(),
      isActive: rawItem.Status ? rawItem.Status === 'Active' : !rawItem.inActive,
      doNotOrder: rawItem.doNotOrder || false,
      managedProduct: rawItem.managedProduct || false,
      isScript: false,
      scriptNumber: null,
      lastReceived: rawItem.lastReceived && rawItem.lastReceived !== '1800-01-01T00:00:00' ? new Date(rawItem.lastReceived) : undefined,
      fredCreatedDate: (rawItem.createdDate || rawItem.CreatedDateTime) ? new Date(rawItem.createdDate || rawItem.CreatedDateTime) : undefined,
      fredModifiedDate: (rawItem.modifiedDate || rawItem.ModifiedDateTime) ? new Date(rawItem.modifiedDate || rawItem.ModifiedDateTime) : undefined,
      syncedAt: new Date()
    };

    if (!transformed.itemId) {
      return res.status(500).json({ error: 'Fred returned an item with no itemId' });
    }

    await storage.upsertFredItems([transformed]);

    // Upsert barcodes
    let barcodes: Array<{ barcode: string; barcodeSetupId?: string; isActive: boolean; isPrimary: boolean }> = [];
    if (rawItem.Barcodes && Array.isArray(rawItem.Barcodes)) {
      barcodes = rawItem.Barcodes
        .filter((b: any) => b.Barcode)
        .map((b: any, idx: number) => ({
          barcode: b.Barcode as string,
          barcodeSetupId: b.BarcodeSetupId != null ? String(b.BarcodeSetupId) : undefined,
          isActive: b.Active !== 'N',
          isPrimary: idx === 0
        }));
    } else if (rawItem.barcode) {
      barcodes = [{ barcode: rawItem.barcode as string, isActive: true, isPrimary: true }];
    }
    if (barcodes.length > 0) {
      await storage.upsertFredItemBarcodes(transformed.itemId as number, barcodes);
    }

    const refreshed = await storage.getFredItemById(transformed.itemId as number);
    const durationMs = Date.now() - startTime;

    console.log(`✅ [SingleItemSync] itemId=${resolvedItemId} refreshed in ${durationMs}ms`);
    return res.json({ success: true, item: refreshed, durationMs });

  } catch (error) {
    const isFredError = error instanceof FredApiError;
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error('[SingleItemSync] ERROR:', error instanceof Error ? error.stack : error);
    return res.status(500).json({
      success: false,
      error: errorMessage,
      fredErrorBody: isFredError ? error.fredErrorBody : null,
      durationMs: Date.now() - startTime
    });
  }
});

// ─── Synchronous Test Endpoints (blocking, return full results immediately) ───
// All endpoints require admin:manage_integrations permission.
// Results include timing, field statistics, and sample data for immediate inspection.
// Environment is determined by fred_sync_settings.environment (dev → _DEV keys, prod → _LIVE keys).

// POST /admin/fred/run-test/items — test item sync with configurable limit
// Fetches from Fred, slices to N, upserts those items to DB, returns per-run fieldStats + samples.
// Single API call: stats are computed on the fetched slice, not from DB, so they reflect this run.
router.post('/admin/fred/run-test/items', requirePermission('admin:manage_integrations'), async (req, res) => {
  const startTime = Date.now();
  try {
    const rawLimit = req.body?.limit ?? 50;
    const limit = Math.min(Math.max(1, parseInt(String(rawLimit), 10) || 50), 500);
    const forceFullSync = req.body?.forceFullSync !== false; // default true for testing
    const envOverride = req.body?.environment as 'dev' | 'prod' | undefined;

    console.log(`🧪 [Test/Items] Starting blocking item test: limit=${limit} forceFullSync=${forceFullSync} env=${envOverride || 'from-settings'}`);

    const settings = await storage.getFredSyncSettings();
    if (!settings) return res.status(500).json({ error: 'No Fred settings found' });

    // Allow per-request environment override so live can be tested without changing global setting
    const effectiveSettings = envOverride ? { ...settings, environment: envOverride } : settings;
    const client = FredApiClient.fromSettings(effectiveSettings);
    if (!client) return res.status(500).json({ error: 'Fred API client not initialized — check credentials in Replit Secrets' });

    let lastUpdated: string | undefined;
    if (!forceFullSync) {
      const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
      lastUpdated = oneDayAgo.toISOString();
    }

    // Single fetch from Fred — full page, then cap at limit before upsert
    const response = await client.getItemsAsync({ lastUpdated }, { maxPollTime: 300000 });

    if (!response.data || !Array.isArray(response.data)) {
      return res.status(500).json({ error: 'Invalid response from Fred API', success: false });
    }

    const allItems = response.data;
    const items = allItems.slice(0, limit);

    // Compute per-run field stats on the actual fetched slice
    const fieldStats = {
      total: items.length,
      nullSOH: items.filter((i: any) => (i.Inventory?.SOHQuantity ?? i.SOHQuantity) == null).length,
      nullRetailPrice: items.filter((i: any) => (i.Prices?.RetailPrice ?? i.RetailPrice) == null).length,
      nullBarcode: items.filter((i: any) => !i.Barcodes?.length && !i.barcode).length
    };

    // Log raw active-status fields for the first 10 items so we can diagnose is_active issues
    const activeStatusSample = items.slice(0, 10).map((i: any) => ({
      itemId: i.itemId || i.ItemId,
      inActive: i.inActive,
      Status: i.Status,
      active: i.active,
      isActive_resolved: i.Status ? i.Status === 'Active' : !i.inActive,
    }));
    console.log(`🔍 [Test/Items] Active-status raw fields (first 10): ${JSON.stringify(activeStatusSample)}`);

    // Check if all resolved isActive values are false — warn if so
    const allInactive = activeStatusSample.every((i: any) => !i.isActive_resolved);
    if (allInactive && activeStatusSample.length > 0) {
      console.warn(`⚠️ [Test/Items] ALL sampled items resolved to isActive=false. inActive field values: ${activeStatusSample.map((i: any) => i.inActive).join(', ')}. Status field values: ${activeStatusSample.map((i: any) => i.Status ?? 'undefined').join(', ')}`);
    }

    const sampleItems = items.slice(0, 5).map((i: any) => ({
      ItemId: i.itemId || i.ItemId,
      Description: i.name || i.Description,
      SOHQuantity: i.Inventory?.SOHQuantity ?? i.SOHQuantity ?? i.stock,
      RetailPrice: i.Prices?.RetailPrice ?? i.RetailPrice ?? i.price,
      barcode: i.Barcodes?.[0]?.Barcode ?? i.barcode ?? null,
      inActive: i.inActive,
      Status: i.Status,
      isActive_resolved: i.Status ? i.Status === 'Active' : !i.inActive,
    }));

    // Transform and upsert the limited slice to the DB (same shape as fredItemSyncService)
    const transformedItems: Partial<FredItem>[] = items.map((item: any) => {
      const primaryVendor = item.Vendors?.find((v: any) => v.IsPrimaryVendor) || item.Vendors?.[0];
      return {
        itemId: item.itemId || item.ItemId,
        hqId: item.appCatHqId ?? (item.APPCatItemId ? parseInt(item.APPCatItemId) : undefined),
        code: item.code || item.ItemId,
        barcode: item.Barcodes?.[0]?.Barcode ?? item.barcode,
        sku: item.code || item.ItemId,
        itemName: item.name || item.Description,
        description: item.name || item.Description,
        retailPrice: (item.Prices?.RetailPrice ?? item.RetailPrice ?? item.price)?.toString(),
        retailPriceExGst: (item.Prices?.RetailPriceExGST ?? item.RetailPriceExGST)?.toString(),
        recommendedRetailPrice: (item.Prices?.RecommendedRetailPrice ?? item.rrp)?.toString(),
        costPrice: (item.Prices?.Cost ?? item.cost)?.toString(),
        uom: item.UOM,
        brand: item.Extension?.Brand,
        primaryVendorId: primaryVendor?.Id,
        primaryVendorName: primaryVendor?.Name,
        primaryVendorCode: primaryVendor?.Code,
        stockOnHand: (item.Inventory?.SOHQuantity ?? item.SOHQuantity ?? item.stock)?.toString() || '0',
        isActive: item.Status ? item.Status === 'Active' : !item.inActive,
        syncedAt: new Date()
      };
    }).filter((i: Partial<FredItem>) => i.itemId != null);

    if (transformedItems.length > 0) {
      await storage.upsertFredItems(transformedItems);
    }

    const durationMs = Date.now() - startTime;
    console.log(`✅ [Test/Items] Completed: ${transformedItems.length}/${allItems.length} items upserted in ${durationMs}ms`);

    return res.json({
      success: true,
      environment: effectiveSettings.environment,
      itemsProcessed: transformedItems.length,
      totalAvailable: allItems.length,
      durationMs,
      fieldStats,
      sampleItems
    });
  } catch (error) {
    const isFredError = error instanceof FredApiError;
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error('[Test/Items] ERROR:', error instanceof Error ? error.stack : error);
    return res.status(500).json({
      success: false,
      error: errorMessage,
      fredErrorBody: isFredError ? error.fredErrorBody : null,
      durationMs: Date.now() - startTime
    });
  }
});

// POST /admin/fred/run-test/supplier-items — test supplier items sync with configurable limit
// Single Fred API call: fetches supplier items, slices to N, upserts reorder codes to DB, returns sample mappings.
router.post('/admin/fred/run-test/supplier-items', requirePermission('admin:manage_integrations'), async (req, res) => {
  const startTime = Date.now();
  try {
    const rawLimit = req.body?.limit ?? 50;
    const limit = Math.min(Math.max(1, parseInt(String(rawLimit), 10) || 50), 500);
    const forceFullSync = req.body?.forceFullSync !== false;
    const envOverride = req.body?.environment as 'dev' | 'prod' | undefined;

    console.log(`🧪 [Test/SupplierItems] Starting blocking supplier items test: limit=${limit} forceFullSync=${forceFullSync} env=${envOverride || 'from-settings'}`);

    const settings = await storage.getFredSyncSettings();
    if (!settings) return res.status(500).json({ error: 'No Fred settings found' });

    // Allow per-request environment override so live can be tested without changing global setting
    const effectiveSettings = envOverride ? { ...settings, environment: envOverride } : settings;
    const client = FredApiClient.fromSettings(effectiveSettings);
    if (!client) return res.status(500).json({ error: 'Fred API client not initialized — check credentials in Replit Secrets' });

    let lastUpdated: string | undefined;
    if (!forceFullSync) {
      const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
      lastUpdated = oneDayAgo.toISOString();
    }

    // Single fetch from Fred
    const response = await client.getSupplierItemsAsync({ lastUpdated });

    if (!response.data || !Array.isArray(response.data)) {
      return res.status(500).json({ error: 'Invalid response from Fred supplierItems-async API' });
    }

    const allRecords = response.data;
    // Slice to limit — only these N records will be processed and stored
    const records = allRecords.slice(0, limit);

    const sampleMappings = records.slice(0, 5).map((r: any) => {
      const supplierItems: any[] = r.supplierItems || r.SupplierItems || [];
      const primary = supplierItems.find((si: any) => si.isPrimarySupplier || si.IsPrimarySupplier) || supplierItems[0];
      return {
        itemId: r.itemId || r.ItemId,
        reorderNumber: primary?.reorderNumber || primary?.ReorderNumber,
        supplierName: primary?.supplierName || primary?.SupplierName
      };
    });

    // Upsert reorder codes for the limited slice to the DB
    const itemUpdates: Partial<FredItem>[] = records
      .filter((record: any) => record.itemId || record.ItemId)
      .map((record: any) => {
        const itemId = record.itemId || record.ItemId;
        const supplierItems: any[] = record.supplierItems || record.SupplierItems || [];
        const primarySupplier = supplierItems.find((si: any) => si.isPrimarySupplier || si.IsPrimarySupplier) || supplierItems[0];
        const reorderNumber = primarySupplier?.reorderNumber || primarySupplier?.ReorderNumber || undefined;
        return { itemId, primaryVendorExternalId: reorderNumber, syncedAt: new Date() };
      });

    if (itemUpdates.length > 0) {
      await storage.upsertFredItems(itemUpdates);
    }

    const durationMs = Date.now() - startTime;
    console.log(`✅ [Test/SupplierItems] Completed: ${records.length} reorder codes upserted in ${durationMs}ms`);

    return res.json({
      success: true,
      environment: effectiveSettings.environment,
      itemsProcessed: records.length,
      totalAvailable: allRecords.length,
      durationMs,
      sampleMappings
    });
  } catch (error) {
    const isFredError = error instanceof FredApiError;
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error('[Test/SupplierItems] ERROR:', error instanceof Error ? error.stack : error);
    return res.status(500).json({
      success: false,
      error: errorMessage,
      fredErrorBody: isFredError ? error.fredErrorBody : null,
      durationMs: Date.now() - startTime
    });
  }
});

// POST /admin/fred/run-test/order/:orderId — sync one order to Fred (blocking)
router.post('/admin/fred/run-test/order/:orderId', requirePermission('admin:manage_integrations'), async (req, res) => {
  const startTime = Date.now();
  const { orderId } = req.params;
  try {
    console.log(`🧪 [Test/Order] Syncing order ${orderId} to Fred (blocking)`);

    const payloadResult = await fredOrderSyncService.generateFredPayload(orderId, false);
    const requestPayload = payloadResult.payload || null;

    if (!payloadResult.success) {
      return res.json({
        success: false,
        orderId,
        requestPayload,
        fredResponse: null,
        durationMs: Date.now() - startTime,
        error: payloadResult.error || 'Failed to generate payload'
      });
    }

    const syncResult = await fredOrderSyncService.syncOrder(orderId, false);
    const durationMs = Date.now() - startTime;

    // Retrieve the sync log to get the stored fred response
    const syncLog = await storage.getFredOrderSyncLogByOrderId(orderId).catch(() => null);
    const fredResponse = (syncLog as any)?.responsePayload || null;

    console.log(`✅ [Test/Order] Order ${orderId} sync result: ${JSON.stringify(syncResult)} in ${durationMs}ms`);

    return res.json({
      success: syncResult.success,
      orderId,
      requestPayload,
      fredResponse,
      durationMs,
      error: syncResult.success ? null : (syncResult.error || null)
    });
  } catch (error) {
    const isFredError = error instanceof FredApiError;
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`[Test/Order] ERROR for order ${orderId}:`, error instanceof Error ? error.stack : error);
    return res.status(500).json({ success: false, orderId, requestPayload: null, fredResponse: null, fredErrorBody: isFredError ? error.fredErrorBody : null, durationMs: Date.now() - startTime, error: errorMessage });
  }
});

// POST /admin/fred/run-test/possale/:orderId — test POSSALE endpoint (read-only, no sync log written)
router.post('/admin/fred/run-test/possale/:orderId', requirePermission('admin:manage_integrations'), async (req, res) => {
  const startTime = Date.now();
  const { orderId } = req.params;
  try {
    console.log(`🧪 [Test/POSSALE] Testing POSSALE endpoint for order ${orderId}`);

    const payloadResult = await fredOrderSyncService.generateFredPayload(orderId, false);
    const requestPayload = payloadResult.payload || null;

    if (!payloadResult.success) {
      return res.json({
        success: false,
        orderId,
        requestPayload,
        httpStatus: null,
        fredResponse: null,
        durationMs: Date.now() - startTime,
        error: payloadResult.error || 'Failed to generate payload'
      });
    }

    // Initialize apiClient from settings
    const settings = await storage.getFredSyncSettings();
    if (!settings) {
      return res.status(500).json({ success: false, orderId, requestPayload: null, httpStatus: null, fredResponse: null, durationMs: Date.now() - startTime, error: 'Fred settings not configured' });
    }
    const apiClient = FredApiClient.fromSettings(settings);

    // Call the POSSALE endpoint directly — no sync log written, no order state modified
    const { statusCode, data: fredResponse } = await apiClient.createPosSale(requestPayload);
    const durationMs = Date.now() - startTime;

    console.log(`✅ [Test/POSSALE] Order ${orderId}: HTTP ${statusCode} in ${durationMs}ms`);

    return res.json({
      success: statusCode >= 200 && statusCode < 300,
      orderId,
      requestPayload,
      httpStatus: statusCode,
      fredResponse,
      durationMs,
      error: null
    });
  } catch (error) {
    const isFredError = error instanceof FredApiError;
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`[Test/POSSALE] ERROR for order ${orderId}:`, error instanceof Error ? error.stack : error);
    return res.status(500).json({
      success: false,
      orderId,
      requestPayload: null,
      httpStatus: isFredError ? (error as FredApiError).statusCode : null,
      fredResponse: isFredError ? (error as FredApiError).fredErrorBody : null,
      durationMs: Date.now() - startTime,
      error: errorMessage
    });
  }
});

// POST /admin/fred/run-test/reverse-order/:orderId — reverse one order in Fred (blocking)
router.post('/admin/fred/run-test/reverse-order/:orderId', requirePermission('admin:manage_integrations'), async (req, res) => {
  const startTime = Date.now();
  const { orderId } = req.params;
  try {
    console.log(`🧪 [Test/ReverseOrder] Reversing order ${orderId} in Fred (blocking)`);
    const result = await fredOrderSyncService.reverseOrder(orderId);
    const durationMs = Date.now() - startTime;

    // Retrieve stored reversal log for response payload — query by orderId for deterministic lookup
    const reversalLog = await storage.getFredOrderSyncLogByOrderId(orderId).catch(() => null);
    const fredResponse = (reversalLog?.syncStatus === 'reversed' ? reversalLog?.responsePayload : null) || null;
    const requestPayload = (reversalLog?.syncStatus === 'reversed' ? reversalLog?.requestPayload : null) || null;

    console.log(`✅ [Test/ReverseOrder] Order ${orderId} reversal result: ${JSON.stringify(result)} in ${durationMs}ms`);

    return res.json({
      success: result.success,
      orderId,
      requestPayload,
      fredResponse,
      durationMs,
      error: result.success ? null : (result.error || null)
    });
  } catch (error) {
    const isFredError = error instanceof FredApiError;
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`[Test/ReverseOrder] ERROR for order ${orderId}:`, error instanceof Error ? error.stack : error);
    return res.status(500).json({ success: false, orderId, requestPayload: null, fredResponse: null, fredErrorBody: isFredError ? error.fredErrorBody : null, durationMs: Date.now() - startTime, error: errorMessage });
  }
});

// ─── End Synchronous Test Endpoints ──────────────────────────────────────────

// Get Fred settings
router.get('/admin/fred/settings', requirePermission('admin:manage_integrations'), async (req, res) => {
  try {
    const settings = await storage.getFredSyncSettings();
    if (!settings) {
      // Create default settings if none exist
      const defaultSettings = await storage.updateFredSyncSettings({
        environment: 'dev',
        enabled: false,
        autoSyncEnabled: false,
        autoSyncStartHour: 20,
        autoSyncEndHour: 7,
        batchSize: 10,
        syncIntervalMinutes: 60,
        itemSyncEnabled: true,
        stockSyncEnabled: true,
        supplierSyncEnabled: true,
        invoiceSyncEnabled: true,
        categorySyncEnabled: true,
        orderSyncEnabled: false,
        syncOrderStatuses: ['Shipped', 'Complete'],
        dryRunMode: false
      });
      const envDef = (defaultSettings.environment || 'dev') as 'dev' | 'prod';
      const suffixDef = envDef === 'prod' ? '_LIVE' : '_DEV';
      const apiKeyConfigured = !!(
        process.env[`FRED_API_KEY${suffixDef}`] ||
        process.env[`FRED_SUBSCRIPTION_KEY${suffixDef}`] ||
        process.env.FRED_API_KEY ||
        process.env.FRED_SUBSCRIPTION_KEY
      );
      const client = FredApiClient.fromSettings(defaultSettings);
      return res.json({
        ...defaultSettings,
        usingSecrets: !!(process.env[`FRED_API_KEY${suffixDef}`] || process.env[`FRED_SUBSCRIPTION_KEY${suffixDef}`] || process.env.FRED_API_KEY || process.env.FRED_SUBSCRIPTION_KEY),
        apiKeyConfigured,
        fredApiKey: apiKeyConfigured ? '***STORED_IN_SECRETS***' : null,
        resolvedApiUrl: client ? client.getResolvedApiUrl() : null
      });
    }
    
    // Return settings with security info — never expose the raw key
    const envGet = (settings.environment || 'dev') as 'dev' | 'prod';
    const suffixGet = envGet === 'prod' ? '_LIVE' : '_DEV';
    const apiKeyConfigured = !!(
      process.env[`FRED_API_KEY${suffixGet}`] ||
      process.env[`FRED_SUBSCRIPTION_KEY${suffixGet}`] ||
      process.env.FRED_API_KEY ||
      process.env.FRED_SUBSCRIPTION_KEY
    );
    const client = FredApiClient.fromSettings(settings);
    res.json({
      ...settings,
      usingSecrets: !!(process.env[`FRED_API_KEY${suffixGet}`] || process.env[`FRED_SUBSCRIPTION_KEY${suffixGet}`] || process.env.FRED_API_KEY || process.env.FRED_SUBSCRIPTION_KEY),
      apiKeyConfigured,
      fredApiKey: apiKeyConfigured ? '***STORED_IN_SECRETS***' : null,
      resolvedApiUrl: client ? client.getResolvedApiUrl() : null
    });
  } catch (error) {
    console.error('Error fetching Fred settings:', error);
    res.status(500).json({ error: 'Failed to fetch Fred settings' });
  }
});

// Update Fred settings
router.put('/admin/fred/settings', requirePermission('admin:manage_integrations'), async (req, res) => {
  try {
    // If using environment variables (secrets), clear database API key for security
    const settingsToUpdate = { ...req.body };
    
    // Remove auto-generated fields that shouldn't be updated
    delete settingsToUpdate.id;
    delete settingsToUpdate.createdAt;
    delete settingsToUpdate.updatedAt;
    delete settingsToUpdate.usingSecrets; // Frontend-only flag
    
    if (process.env.FRED_API_KEY) {
      console.log('🔐 Fred settings: API key stored in Replit Secrets, clearing from database');
      delete settingsToUpdate.fredApiKey; // Don't store in DB when using secrets
    }
    
    // Convert date string to Date object if provided (handle empty string as null)
    if (settingsToUpdate.syncFromDate !== undefined) {
      if (settingsToUpdate.syncFromDate === '' || settingsToUpdate.syncFromDate === null) {
        settingsToUpdate.syncFromDate = null;
      } else if (typeof settingsToUpdate.syncFromDate === 'string') {
        settingsToUpdate.syncFromDate = new Date(settingsToUpdate.syncFromDate);
      }
    }

    // Convert minOrderId string to integer (handle empty string as null)
    if (settingsToUpdate.minOrderId !== undefined) {
      if (settingsToUpdate.minOrderId === '' || settingsToUpdate.minOrderId === null) {
        settingsToUpdate.minOrderId = null;
      } else {
        const parsed = parseInt(String(settingsToUpdate.minOrderId), 10);
        settingsToUpdate.minOrderId = isNaN(parsed) ? null : parsed;
      }
    }
    
    const updatedSettings = await storage.updateFredSyncSettings(settingsToUpdate);
    
    // Update scheduler if settings changed
    await fredSyncScheduler.updateSettings();
    
    // Return settings with security info — never expose the raw key
    const envPut = (updatedSettings.environment || 'dev') as 'dev' | 'prod';
    const suffixPut = envPut === 'prod' ? '_LIVE' : '_DEV';
    const apiKeyConfigured = !!(
      process.env[`FRED_API_KEY${suffixPut}`] ||
      process.env[`FRED_SUBSCRIPTION_KEY${suffixPut}`] ||
      process.env.FRED_API_KEY ||
      process.env.FRED_SUBSCRIPTION_KEY
    );
    const updatedClient = FredApiClient.fromSettings(updatedSettings);
    res.json({
      ...updatedSettings,
      usingSecrets: !!(process.env[`FRED_API_KEY${suffixPut}`] || process.env[`FRED_SUBSCRIPTION_KEY${suffixPut}`] || process.env.FRED_API_KEY || process.env.FRED_SUBSCRIPTION_KEY),
      apiKeyConfigured,
      fredApiKey: apiKeyConfigured ? '***STORED_IN_SECRETS***' : null,
      resolvedApiUrl: updatedClient ? updatedClient.getResolvedApiUrl() : null
    });
  } catch (error) {
    console.error('Error updating Fred settings:', error);
    res.status(500).json({ error: 'Failed to update Fred settings' });
  }
});

// Get sync status for all data types
router.get('/admin/fred/sync-status', requirePermission('admin:manage_integrations'), async (req, res) => {
  try {
    const statuses = await storage.getAllFredSyncStatus();
    res.json(statuses);
  } catch (error) {
    console.error('Error fetching sync status:', error);
    res.status(500).json({ error: 'Failed to fetch sync status' });
  }
});

// Manual sync trigger
router.post('/admin/fred/sync/manual', requirePermission('admin:manage_integrations'), async (req, res) => {
  const { dataType, limit, forceFullSync } = req.body;
  const itemLimit = limit ? parseInt(limit, 10) : undefined;
  const fullSync = forceFullSync === true;

  // stock and price are legacy aliases for priceStock (now served via ProductInventoryPricing endpoint)
  const validTypes = ['items', 'stock', 'suppliers', 'supplierItems', 'invoices', 'categories', 'priceStock', 'price', 'all'];
  const dataTypeLower = dataType?.toLowerCase();
  if (!dataType || !validTypes.some(t => t.toLowerCase() === dataTypeLower)) {
    return res.status(400).json({ error: `Unknown sync type: ${dataType}` });
  }

  // Respond immediately — sync runs in background to avoid HTTP timeouts
  res.json({ success: true, message: `${dataType} sync started in background${fullSync ? ' (full sync)' : ''}` });

  setImmediate(async () => {
    try {
      switch (dataTypeLower) {
        case 'items':
          await fredItemSyncService.syncItemsFromSeeds();
          break;
        case 'stock':
        case 'price':
        case 'pricestock':
          // All price/stock requests go through the lightweight ProductInventoryPricing endpoint
          // forceFullSync=true omits the date filter to fetch ALL items' SOH (needed after a catalogue reset)
          await fredPriceStockSyncService.syncPriceAndStock(fullSync);
          break;
        case 'supplieritems':
          await fredSyncScheduler.runManualSync('supplierItems');
          break;
        case 'suppliers':
          await fredSupplierSyncService.syncSuppliers(true);
          break;
        case 'invoices':
          await fredInvoiceSyncService.syncInvoicesReceived(true);
          break;
        case 'categories':
          await fredCategorySyncService.syncCategoriesAndDepartments(true);
          break;
        case 'all':
          await fredSyncScheduler.runFullSync();
          break;
      }
    } catch (error) {
      console.error(`Background ${dataType} sync error:`, error);
    }
  });
});

// Partial sync - sync only specific fields
router.post('/admin/fred/sync/partial', requirePermission('admin:manage_integrations'), async (req, res) => {
  try {
    const { fields } = req.body; // Array of field types: ['stock', 'price', 'items', 'suppliers', 'categories', 'invoices']
    
    if (!fields || !Array.isArray(fields) || fields.length === 0) {
      return res.status(400).json({ error: 'Please specify at least one field type to sync' });
    }

    const validFields = ['items', 'stock', 'price', 'priceStock', 'suppliers', 'supplierItems', 'categories', 'invoices'];
    const invalidFields = fields.filter((f: string) => !validFields.map(v => v.toLowerCase()).includes(f.toLowerCase()));
    if (invalidFields.length > 0) {
      return res.status(400).json({ error: `Invalid field types: ${invalidFields.join(', ')}. Valid types: ${validFields.join(', ')}` });
    }

    const results: Record<string, any> = {};
    
    for (const field of fields) {
      try {
        switch (field.toLowerCase()) {
          case 'items':
            results[field] = await fredItemSyncService.syncItems(true);
            break;
          case 'stock':
          case 'price':
          case 'pricestock':
            // Redirect legacy stock/price to the lightweight ProductInventoryPricing endpoint
            results[field] = await fredSyncScheduler.runManualSync('priceStock');
            break;
          case 'supplieritems':
            results[field] = await fredSyncScheduler.runManualSync('supplierItems');
            break;
          case 'suppliers':
            results[field] = await fredSupplierSyncService.syncSuppliers(true);
            break;
          case 'categories':
            results[field] = await fredCategorySyncService.syncCategoriesAndDepartments(true);
            break;
          case 'invoices':
            results[field] = await fredInvoiceSyncService.syncInvoicesReceived(true);
            break;
        }
      } catch (error) {
        results[field] = { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
      }
    }

    res.json({ success: true, results });
  } catch (error) {
    console.error('Error running partial sync:', error);
    res.status(500).json({ error: 'Failed to run partial sync' });
  }
});

// Test connection
router.post('/admin/fred/test-connection', requirePermission('admin:manage_integrations'), async (req, res) => {
  try {
    const settings = await storage.getFredSyncSettings();
    
    // Allow per-request environment override (same pattern as items/supplier-items test endpoints)
    const envOverride = req.body?.environment as 'dev' | 'prod' | undefined;
    const envConn = (envOverride || settings?.environment || 'dev') as 'dev' | 'prod';
    const suffixConn = envConn === 'prod' ? '_LIVE' : '_DEV';
    const hasKey = !!(
      process.env[`FRED_API_KEY${suffixConn}`] ||
      process.env[`FRED_SUBSCRIPTION_KEY${suffixConn}`] ||
      process.env.FRED_API_KEY ||
      process.env.FRED_SUBSCRIPTION_KEY
    );
    if (!hasKey) {
      return res.status(400).json({ 
        error: `No Fred credentials configured for [${envConn.toUpperCase()}]. Set FRED_API_KEY${suffixConn} in Replit Secrets.`
      });
    }
    
    const effectiveSettings = envOverride
      ? { ...(settings || {}), environment: envOverride } as any
      : settings || { environment: 'dev', enabled: false } as any;

    const client = FredApiClient.fromSettings(effectiveSettings);
    
    if (!client) {
      return res.status(400).json({ error: 'Failed to initialize Fred API client' });
    }

    try {
      await client.healthCheck();
      res.json({ 
        success: true, 
        message: 'Connection successful',
        environment: envConn,
        usingSecrets: !!(process.env[`FRED_API_KEY${suffixConn}`] || process.env[`FRED_SUBSCRIPTION_KEY${suffixConn}`] || process.env.FRED_API_KEY || process.env.FRED_SUBSCRIPTION_KEY)
      });
    } catch (healthError) {
      console.error('Fred API health check failed:', healthError);
      // Surface auth errors with their HTTP status so the UI can show the real reason
      if (healthError instanceof FredApiError) {
        const statusCode = healthError.statusCode === 401 ? 401 : 400;
        return res.status(statusCode).json({
          error: `Connection failed: ${healthError.message}`,
          environment: envConn,
          fredStatus: healthError.statusCode
        });
      }
      return res.status(400).json({
        error: `Connection failed: ${(healthError as Error).message}`,
        environment: envConn
      });
    }
  } catch (error) {
    console.error('Error testing Fred connection:', error);
    res.status(500).json({ error: 'Connection test failed' });
  }
});

// Get Fred items
router.get('/admin/fred/items', requirePermission('admin:manage_integrations'), async (req, res) => {
  try {
    const { search, limit = 100, offset = 0, bcStatus } = req.query;
    const numLimit = Math.min(Number(limit) || 100, 100);
    const numOffset = Number(offset) || 0;
    const searchStr = search ? String(search) : undefined;
    const bcStatusStr = bcStatus ? String(bcStatus) : undefined;
    
    const { items, total } = await storage.getFredItemsWithBcStatus(
      numLimit, numOffset, searchStr, bcStatusStr
    );
    
    res.json({ items, total, limit: numLimit, offset: numOffset });
  } catch (error) {
    console.error('Error fetching Fred items:', error);
    res.status(500).json({ error: 'Failed to fetch Fred items' });
  }
});

// Live count of rows in fred_items table
router.get('/admin/fred/items/count', requirePermission('admin:manage_integrations'), async (req, res) => {
  try {
    const count = await storage.countFredItems();
    res.json({ count });
  } catch (error) {
    console.error('Error counting Fred items:', error);
    res.status(500).json({ error: 'Failed to count Fred items' });
  }
});

// Combined search endpoint for the SKU mapping modal (synced items + seeds)
router.get('/admin/fred/items/search', requirePermission('admin:manage_integrations'), async (req, res) => {
  try {
    const q = req.query.q ? String(req.query.q).trim() : '';
    if (!q) {
      return res.json([]);
    }
    const results = await storage.searchFredItemsForModal(q, 20);
    return res.json(results);
  } catch (error) {
    console.error('Error searching Fred items for modal:', error);
    return res.status(500).json({ error: 'Failed to search Fred items' });
  }
});

// Update a Fred item's identifiers (hqId, barcode)
router.put('/admin/fred/items/:itemId', requirePermission('admin:manage_integrations'), async (req, res) => {
  try {
    const { itemId } = req.params;
    const { hqId, barcode } = req.body;
    const updates: Record<string, any> = {};
    if (hqId !== undefined) updates.hqId = hqId === '' || hqId === null ? null : Number(hqId);
    if (barcode !== undefined) updates.barcode = barcode || null;
    await storage.upsertFredItems([{ itemId: Number(itemId), ...updates }]);
    const updated = await storage.getFredItemById(Number(itemId));
    res.json(updated);
  } catch (error) {
    console.error('Error updating Fred item:', error);
    res.status(500).json({ error: 'Failed to update Fred item' });
  }
});

// Get all barcodes for a Fred item
router.get('/admin/fred/items/:itemId/barcodes', requirePermission('admin:manage_integrations'), async (req, res) => {
  try {
    const barcodes = await storage.getBarcodesForFredItem(Number(req.params.itemId));
    res.json(barcodes);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch barcodes' });
  }
});

// Add a barcode to a Fred item
router.post('/admin/fred/items/:itemId/barcodes', requirePermission('admin:manage_integrations'), async (req, res) => {
  try {
    const { barcode, barcodeSetupId } = req.body;
    if (!barcode) return res.status(400).json({ error: 'barcode is required' });
    const row = await storage.addFredItemBarcode(Number(req.params.itemId), String(barcode), barcodeSetupId);
    res.json(row);
  } catch (error) {
    console.error('Error adding barcode:', error);
    res.status(500).json({ error: 'Failed to add barcode' });
  }
});

// Deactivate a barcode from a Fred item
router.delete('/admin/fred/items/:itemId/barcodes/:barcode', requirePermission('admin:manage_integrations'), async (req, res) => {
  try {
    await storage.deactivateFredItemBarcode(Number(req.params.itemId), req.params.barcode);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to deactivate barcode' });
  }
});

// Get Fred suppliers
router.get('/admin/fred/suppliers', requirePermission('admin:manage_integrations'), async (req, res) => {
  try {
    const suppliers = await storage.getAllFredSuppliers();
    res.json(suppliers);
  } catch (error) {
    console.error('Error fetching Fred suppliers:', error);
    res.status(500).json({ error: 'Failed to fetch Fred suppliers' });
  }
});

// Get low stock items
router.get('/admin/fred/stock/low', requirePermission('admin:manage_integrations'), async (req, res) => {
  try {
    const { threshold = 10 } = req.query;
    const items = await storage.getFredLowStockItems(Number(threshold));
    res.json(items);
  } catch (error) {
    console.error('Error fetching low stock items:', error);
    res.status(500).json({ error: 'Failed to fetch low stock items' });
  }
});

// Get manual review queue (with auto-match suggestions per unmapped SKU)
router.get('/admin/fred/manual-review', requirePermission('admin:manage_integrations'), async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const { status = 'pending' } = req.query;
    const items = await storage.getFredManualReviewQueue(String(status));

    // Enrich each unmapped SKU with match suggestions and BC barcode info
    const enriched = await Promise.all(items.map(async (item: any) => {
      if (!item.unmappedSkus || !Array.isArray(item.unmappedSkus)) return item;

      const enrichedSkus = await Promise.all(item.unmappedSkus.map(async (skuEntry: any) => {
        const sku = skuEntry.sku || skuEntry;
        const bcProduct = await storage.getProductBySku(String(sku));
        const suggestions = await fredMatchingService.suggestMatchesForSku(
          String(sku),
          bcProduct?.upc ?? null,
          bcProduct?.gtin ?? null
        );
        return {
          ...skuEntry,
          bcUpc:  bcProduct?.upc  ?? null,
          bcGtin: bcProduct?.gtin ?? null,
          suggestions: suggestions.map(s => ({
            fredItemId:   s.fredItem.itemId,
            fredItemName: s.fredItem.itemName,
            fredBarcode:  s.fredItem.barcode,
            fredHqId:     s.fredItem.hqId,
            matchMethod:  s.matchMethod,
            confidence:   s.confidence
          }))
        };
      }));

      return { ...item, unmappedSkus: enrichedSkus };
    }));

    res.json(enriched);
  } catch (error) {
    console.error('Error fetching manual review queue:', error);
    res.status(500).json({ error: 'Failed to fetch manual review queue' });
  }
});

// Resolve manual review item
router.post('/admin/fred/manual-review/:id', requirePermission('admin:manage_integrations'), async (req, res) => {
  try {
    const { id } = req.params;
    const { action } = req.body;
    const userId = req.user?.id ? String(req.user.id) : 'system';
    
    if (action === 'skip') {
      await storage.updateFredManualReviewItem(Number(id), {
        reviewStatus: 'skipped',
        resolvedBy: userId,
        resolvedAt: new Date()
      });
      return res.json({ success: true });
    } else if (action === 'resolve') {
      await storage.updateFredManualReviewItem(Number(id), {
        reviewStatus: 'resolved',
        resolvedBy: userId,
        resolvedAt: new Date()
      });
      return res.json({ success: true, reviewResolved: true });
    } else if (action === 'resolve_and_retry') {
      const reviewItem = await storage.updateFredManualReviewItem(Number(id), {
        reviewStatus: 'retrying',
        resolvedBy: userId,
      });

      if (!reviewItem?.bigcommerceOrderId) {
        await storage.updateFredManualReviewItem(Number(id), {
          reviewStatus: 'pending',
          resolvedBy: null as any,
          resolvedAt: null as any,
        });
        return res.status(400).json({ error: 'No order ID found on review item' });
      }

      try {
        const allLogs = await storage.getFredOrderSyncLogs(500);
        const staleLogs = allLogs.filter(
          (l: any) => l.bigcommerceOrderId === reviewItem.bigcommerceOrderId && 
            (l.syncStatus === 'manual_review' || l.syncStatus === 'failed')
        );
        for (const log of staleLogs) {
          await storage.updateFredOrderSyncLog(log.id, {
            syncStatus: 'pending',
            errorMessage: 'Retrying after manual review resolution'
          });
        }

        const syncResult = await fredOrderSyncService.syncOrder(
          reviewItem.bigcommerceOrderId,
          false
        );

        if (syncResult.success) {
          await storage.updateFredManualReviewItem(Number(id), {
            reviewStatus: 'resolved',
            resolvedAt: new Date()
          });
          return res.json({
            success: true,
            syncResult,
            reviewResolved: true
          });
        } else {
          await storage.updateFredManualReviewItem(Number(id), {
            reviewStatus: 'pending',
            resolvedBy: null as any,
            resolvedAt: null as any,
          });
          const errorMsg = syncResult.error 
            ? syncResult.error 
            : syncResult.unmappedSkus?.length 
              ? `Still has unmapped SKUs: ${syncResult.unmappedSkus.join(', ')}`
              : 'Sync failed';
          return res.json({
            success: false,
            syncResult,
            reviewResolved: false,
            syncError: errorMsg
          });
        }
      } catch (syncError) {
        const errorMsg = syncError instanceof Error ? syncError.message : 'Sync retry failed';
        console.error(`Error retrying sync for order ${reviewItem.bigcommerceOrderId}:`, errorMsg);
        await storage.updateFredManualReviewItem(Number(id), {
          reviewStatus: 'pending',
          resolvedBy: null as any,
          resolvedAt: null as any,
        });
        return res.json({
          success: false,
          reviewResolved: false,
          syncError: errorMsg
        });
      }
    } else if (action === 'reset') {
      const allItems = await storage.getFredManualReviewQueue();
      const reviewItem = allItems.find((i: any) => i.id === Number(id));
      if (!reviewItem) {
        return res.status(404).json({ error: 'Review item not found' });
      }
      await storage.updateFredManualReviewItem(Number(id), {
        reviewStatus: 'dismissed',
        resolvedBy: null as any,
        resolvedAt: null as any,
      });
      if (reviewItem.bigcommerceOrderId) {
        const allLogs = await storage.getFredOrderSyncLogs(500);
        const staleLogs = allLogs.filter(
          (l: any) => l.bigcommerceOrderId === reviewItem.bigcommerceOrderId &&
            l.syncStatus === 'manual_review'
        );
        for (const log of staleLogs) {
          await storage.updateFredOrderSyncLog(log.id, {
            syncStatus: 'pending',
            errorMessage: 'Reset to pending from manual review queue'
          });
        }
      }
      return res.json({ success: true });
    } else {
      return res.status(400).json({ error: 'Invalid action' });
    }
  } catch (error) {
    console.error('Error resolving manual review item:', error);
    res.status(500).json({ error: 'Failed to resolve manual review item' });
  }
});

// Get SKU mappings (enriched with BC barcode data)
router.get('/admin/fred/sku-mappings', requirePermission('admin:manage_integrations'), async (req, res) => {
  try {
    const { search } = req.query;
    
    let mappings: any[];
    if (search) {
      mappings = await storage.searchFredSkuMappings(String(search));
    } else {
      const unmappedSkus = await storage.getUnmappedFredSkus(100);
      mappings = unmappedSkus.map(sku => ({
        bigcommerceSku: sku,
        fredItemId: null,
        isVerified: false
      }));
    }

    // Enrich each mapping with BC barcode data (UPC/GTIN from the products table)
    const enriched = await Promise.all(mappings.map(async (m: any) => {
      const bcProduct = await storage.getProductBySku(m.bigcommerceSku);
      return {
        ...m,
        bcProductName: bcProduct?.name ?? null,
        bcUpc:         bcProduct?.upc  ?? null,
        bcGtin:        bcProduct?.gtin ?? null
      };
    }));
    
    res.json(enriched);
  } catch (error) {
    console.error('Error fetching SKU mappings:', error);
    res.status(500).json({ error: 'Failed to fetch SKU mappings' });
  }
});

// Create or update SKU mapping
router.post('/admin/fred/sku-mappings', requirePermission('admin:manage_integrations'), async (req, res) => {
  try {
    const { bigcommerceSku, fredItemId: fredItemIdRaw, fredBarcode, fredHqId: fredHqIdRaw } = req.body;
    const parseIntOrNull = (raw: unknown): number | null => {
      if (raw == null) return null;
      const digits = String(raw).replace(/[^0-9]/g, '');
      if (!digits) return null;
      const n = parseInt(digits, 10);
      return isNaN(n) ? null : n;
    };
    const fredItemId = parseIntOrNull(fredItemIdRaw);
    const fredHqId   = parseIntOrNull(fredHqIdRaw);
    
    // Check if mapping exists
    const existing = await storage.getFredSkuMapping(bigcommerceSku);
    
    let mapping;
    if (existing) {
      mapping = await storage.updateFredSkuMapping(existing.id, {
        fredItemId,
        fredBarcode,
        fredHqId,
        mappingType: 'manual',
        mappedBy: req.user?.email || 'system',
        mappedAt: new Date()
      });
    } else {
      mapping = await storage.createFredSkuMapping({
        bigcommerceSku,
        fredItemId,
        fredBarcode,
        fredHqId,
        mappingType: 'manual',
        mappedBy: req.user?.email || 'system',
        mappedAt: new Date()
      });
    }
    
    res.json(mapping);
  } catch (error) {
    console.error('Error creating SKU mapping:', error);
    res.status(500).json({ error: 'Failed to create SKU mapping' });
  }
});

// Get order sync logs
router.get('/admin/fred/order-sync-logs', requirePermission('admin:manage_integrations'), async (req, res) => {
  try {
    const { status, limit = 100 } = req.query;
    
    let logs;
    if (status === 'error') {
      logs = await storage.getFredOrderSyncErrors(Number(limit));
    } else {
      logs = await storage.getFredOrderSyncLogs(Number(limit), status ? String(status) : undefined);
    }
    
    const enrichedLogs = await Promise.all(
      logs.map(async (log: any) => {
        try {
          const order = await storage.getOrderByBigCommerceId(log.bigcommerceOrderId);
          return {
            ...log,
            orderItems: order?.items || [],
            shippingCostIncTax: order?.shippingCostIncTax || '0',
          };
        } catch {
          return { ...log, orderItems: [], shippingCostIncTax: '0' };
        }
      })
    );
    
    res.json(enrichedLogs);
  } catch (error) {
    console.error('Error fetching order sync logs:', error);
    res.status(500).json({ error: 'Failed to fetch order sync logs' });
  }
});

// Delete a single sync log entry (failed or skipped only)
router.delete('/admin/fred/sync-logs/:id', requirePermission('admin:manage_integrations'), async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({ error: 'Invalid log ID' });
    }
    const log = await storage.getFredOrderSyncLogById(id);
    if (!log) {
      return res.status(404).json({ error: 'Log entry not found' });
    }
    if (log.syncStatus !== 'failed' && log.syncStatus !== 'skipped') {
      return res.status(409).json({ error: 'Only failed or skipped log entries can be deleted' });
    }
    await storage.deleteFredOrderSyncLog(id);
    res.json({ success: true });
  } catch (error) {
    console.error('Error deleting sync log entry:', error);
    res.status(500).json({ error: 'Failed to delete sync log entry' });
  }
});

// Sync specific order to Fred
router.post('/admin/fred/sync-order/:orderId', requirePermission('admin:manage_integrations'), async (req, res) => {
  try {
    const { orderId } = req.params;
    const { dryRun = false } = req.body;
    
    const result = await fredOrderSyncService.syncOrder(orderId, dryRun);
    res.json(result);
  } catch (error) {
    console.error('Error syncing order to Fred:', error);
    res.status(500).json({ error: 'Failed to sync order to Fred' });
  }
});

// Reverse a previously synced Fred POS sale
router.post('/admin/fred/reverse-order/:orderId', requirePermission('admin:manage_integrations'), async (req, res) => {
  try {
    const { orderId } = req.params;
    const result = await fredOrderSyncService.reverseOrder(orderId);
    res.json(result);
  } catch (error) {
    console.error('Error reversing Fred POS sale:', error);
    res.status(500).json({ error: 'Failed to reverse Fred POS sale' });
  }
});

// Batch sync orders
router.post('/admin/fred/sync-orders-batch', requirePermission('admin:manage_integrations'), async (req, res) => {
  try {
    const { statuses = ['Shipped', 'Complete'] } = req.body;
    const result = await fredOrderSyncService.processOrdersByStatus(statuses);
    res.json(result);
  } catch (error) {
    console.error('Error batch syncing orders:', error);
    res.status(500).json({ error: 'Failed to batch sync orders' });
  }
});

// Retry failed syncs
router.post('/admin/fred/retry-failed', requirePermission('admin:manage_integrations'), async (req, res) => {
  try {
    const { limit = 10 } = req.body;
    const retryCount = await fredOrderSyncService.retryFailedSyncs(limit);
    res.json({ success: true, retriedCount: retryCount });
  } catch (error) {
    console.error('Error retrying failed syncs:', error);
    res.status(500).json({ error: 'Failed to retry failed syncs' });
  }
});

// Get scheduler status
router.get('/admin/fred/scheduler-status', requirePermission('admin:manage_integrations'), async (req, res) => {
  try {
    const status = fredSyncScheduler.getStatus();
    res.json(status);
  } catch (error) {
    console.error('Error fetching scheduler status:', error);
    res.status(500).json({ error: 'Failed to fetch scheduler status' });
  }
});

// Start scheduler
router.post('/admin/fred/scheduler/start', requirePermission('admin:manage_integrations'), async (req, res) => {
  try {
    await fredSyncScheduler.start();
    res.json({ success: true, message: 'Scheduler started' });
  } catch (error) {
    console.error('Error starting scheduler:', error);
    res.status(500).json({ error: 'Failed to start scheduler' });
  }
});

// Stop scheduler
router.post('/admin/fred/scheduler/stop', requirePermission('admin:manage_integrations'), async (req, res) => {
  try {
    await fredSyncScheduler.stop();
    res.json({ success: true, message: 'Scheduler stopped' });
  } catch (error) {
    console.error('Error stopping scheduler:', error);
    res.status(500).json({ error: 'Failed to stop scheduler' });
  }
});

// Get eligible orders for Fred sync with status
router.get('/admin/fred/eligible-orders', requirePermission('admin:manage_integrations'), async (req, res) => {
  try {
    const { status, limit = 100, offset = 0, search } = req.query;
    
    const settings = await storage.getFredSyncSettings();
    const targetStatuses = settings?.syncOrderStatuses || ['Shipped', 'Completed'];
    const syncFromDate = settings?.syncFromDate;
    const minOrderId = settings?.minOrderId ?? null;
    
    const allOrders = await storage.getAllOrders();

    // When search is active, match across ALL order statuses so any order can be found.
    // When no search, only show eligible orders (Shipped/Complete etc.).
    let eligibleOrders: any[];
    if (search) {
      const searchTerm = String(search).toLowerCase();
      eligibleOrders = allOrders.filter((order: any) =>
        order.bigcommerceOrderId?.toString().includes(searchTerm) ||
        (order.customerName || '').toLowerCase().includes(searchTerm)
      );
    } else {
      eligibleOrders = allOrders.filter((order: any) =>
        targetStatuses.includes(order.orderStatus || '')
      );
    }
    
    // Filter by syncFromDate if set
    if (syncFromDate) {
      eligibleOrders = eligibleOrders.filter((order: any) => {
        if (!order.dateModified) return false;
        const orderDate = new Date(order.dateModified);
        return orderDate >= new Date(syncFromDate);
      });
    }

    // Filter out orders below the minimum order ID threshold
    if (minOrderId !== null) {
      eligibleOrders = eligibleOrders.filter((order: any) =>
        parseInt(order.bigcommerceOrderId, 10) >= minOrderId
      );
    }

    // When searching, return all matches (capped at 200); otherwise paginate normally
    const sliced = search
      ? eligibleOrders.slice(0, 200)
      : eligibleOrders.slice(Number(offset), Number(offset) + Number(limit));
    
    // Get sync logs for these orders in a single batch query
    const orderIds = sliced.map((o: any) => String(o.bigcommerceOrderId));
    const syncLogMap = await storage.getFredOrderSyncLogsByOrderIds(orderIds);
    const ordersWithStatus = sliced.map((order: any) => {
      const syncLog = syncLogMap.get(String(order.bigcommerceOrderId));
      return {
        ...order,
        fredSyncStatus: syncLog?.syncStatus || 'not_synced',
        fredTransactionNumber: syncLog?.fredTransactionNumber,
        lastSyncAttempt: syncLog?.lastAttemptAt,
        syncError: syncLog?.errorMessage
      };
    });
    
    // Filter by Fred sync status if provided
    const filtered = status 
      ? ordersWithStatus.filter(o => o.fredSyncStatus === status)
      : ordersWithStatus;
    
    res.json({
      orders: filtered,
      total: eligibleOrders.length,
      limit: Number(limit),
      offset: Number(offset),
      isSearching: !!search,
      syncFromDate: syncFromDate ? new Date(syncFromDate).toLocaleDateString('en-GB') : null
    });
  } catch (error) {
    console.error('Error fetching eligible orders:', error);
    res.status(500).json({ error: 'Failed to fetch eligible orders' });
  }
});

// Get Fred payload preview for an order (for testing/debugging)
router.get('/admin/fred/order-payload/:orderId', requirePermission('admin:manage_integrations'), async (req, res) => {
  try {
    const { orderId } = req.params;
    const { testMode } = req.query; // Add test mode parameter
    const result = await fredOrderSyncService.generateFredPayload(orderId, testMode === 'true');
    res.json(result);
  } catch (error) {
    console.error('Error generating Fred payload:', error);
    res.status(500).json({ error: 'Failed to generate Fred payload' });
  }
});

// Bulk manual sync orders (bypasses time restrictions)
router.post('/admin/fred/bulk-sync', requirePermission('admin:manage_integrations'), async (req, res) => {
  try {
    const { orderIds } = req.body;
    
    if (!Array.isArray(orderIds) || orderIds.length === 0) {
      return res.status(400).json({ error: 'orderIds array is required' });
    }
    
    console.log(`📋 Bulk manual sync triggered for ${orderIds.length} orders`);
    
    const results = {
      total: orderIds.length,
      synced: 0,
      failed: 0,
      skipped: 0,
      errors: [] as Array<{ orderId: string; error: string }>
    };
    
    // Sync each order (force sync regardless of time window)
    for (const orderId of orderIds) {
      try {
        const syncResult = await fredOrderSyncService.syncOrder(orderId, false);
        
        if (syncResult.success) {
          results.synced++;
        } else if (syncResult.unmappedSkus) {
          results.skipped++;
          results.errors.push({
            orderId,
            error: `Unmapped SKUs: ${syncResult.unmappedSkus.join(', ')}`
          });
        } else {
          results.failed++;
          results.errors.push({
            orderId,
            error: syncResult.error || 'Unknown error'
          });
        }
      } catch (error) {
        results.failed++;
        results.errors.push({
          orderId,
          error: String(error)
        });
      }
    }
    
    res.json({
      success: true,
      results
    });
  } catch (error) {
    console.error('Error in bulk sync:', error);
    res.status(500).json({ error: 'Failed to perform bulk sync' });
  }
});

// POST /api/admin/fred/item-seeds/upload — upload Fred V6 CSV export to seed the catalogue
// Accepts: multipart/form-data with field name 'file' OR JSON body { csvContent: string }
router.post('/admin/fred/item-seeds/upload', requirePermission('admin:manage_integrations'), async (req, res) => {
  try {
    const csvText = await extractCsvText(req);
    if (!csvText) {
      return res.status(400).json({ error: 'No CSV content provided. Send multipart/form-data with field "file" or JSON body with "csvContent".' });
    }

    // V6 column order: Department, Item Type, Item Code, Reorder #, Item Description, Available,
    //                  Cost Ex, Retail, Alias, Inactive, Primary Supplier, Created, Last Sold,
    //                  HQID, Modified, AppCAT

    // Parse AU date "DD/MM/YYYY" → ISO date string "YYYY-MM-DD"
    function parseAuDate(s: string): string | null {
      if (!s || s === 'Never Sold') return null;
      const m = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
      if (!m) return null;
      return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    }

    // Parse AU datetime "Tue 31/03/2026 03:09 PM" → Date
    function parseAuDatetime(s: string): Date | null {
      if (!s || s === 'Never Sold') return null;
      const m = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})\s+(AM|PM)/i);
      if (!m) {
        const m2 = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
        if (!m2) return null;
        return new Date(`${m2[3]}-${m2[2].padStart(2, '0')}-${m2[1].padStart(2, '0')}T00:00:00`);
      }
      let hour = parseInt(m[4]);
      const ampm = m[6].toUpperCase();
      if (ampm === 'PM' && hour < 12) hour += 12;
      if (ampm === 'AM' && hour === 12) hour = 0;
      return new Date(`${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}T${String(hour).padStart(2, '0')}:${m[5]}:00`);
    }

    // Parse barcode — handle Excel scientific notation (e.g. "5.02E+12")
    // Uses exact string-safe BigInt expansion without floating-point roundtrip
    function parseBarcode(s: string): string | null {
      if (!s) return null;
      const trimmed = s.trim();
      if (!trimmed) return null;
      if (/^[\d.]+[eE][+\-]?\d+$/.test(trimmed)) {
        try {
          // Split into mantissa and exponent, then perform integer shift
          const m = trimmed.match(/^(\d+)(?:\.(\d+))?[eE]([+\-]?\d+)$/);
          if (!m) return null;
          const intPart = m[1];
          const fracPart = m[2] || '';
          const exp = parseInt(m[3], 10);
          // Combine digits and shift decimal right by exp places
          const digits = intPart + fracPart;
          const shift = exp - fracPart.length;
          let result: string;
          if (shift >= 0) {
            result = digits + '0'.repeat(shift);
          } else {
            const splitAt = digits.length + shift;
            result = splitAt <= 0 ? '0' : digits.slice(0, splitAt);
          }
          // Validate as a pure digit string, strip leading zeros
          result = result.replace(/^0+/, '') || '0';
          return result.length > 18 ? result.slice(0, 18) : result;
        } catch { return null; }
      }
      return trimmed.replace(/[^0-9a-zA-Z\-]/g, '') || null;
    }

    function parsePrice(s: string): string | null {
      if (!s) return null;
      const cleaned = s.replace(/[$,\s]/g, '');
      const n = parseFloat(cleaned);
      return isNaN(n) ? null : n.toString();
    }

    // Stream through fast-csv for robust quoted-field and multiline-value handling
    const { parse: fastCsvParse } = await import('@fast-csv/parse');
    const { Readable } = await import('stream');

    const seeds: any[] = [];
    let skipped = 0;
    let totalRows = 0;
    const errors: string[] = [];

    await new Promise<void>((resolve, reject) => {
      const readable = Readable.from([csvText]);
      readable
        .pipe(fastCsvParse({ headers: true, trim: true, skipEmptyLines: true }))
        .on('data', (row: Record<string, string>) => {
          totalRows++;
          const code = (row['Item Code'] ?? '').trim();
          if (!code) { skipped++; return; }
          try {
            const hqIdRaw = (row['HQID'] ?? '').trim();
            const hqIdNum = (!hqIdRaw || hqIdRaw === 'Unmatched') ? null : parseInt(hqIdRaw, 10);
            const sohRaw = (row['Available'] ?? '').trim();
            const soh = sohRaw ? parseInt(sohRaw, 10) : null;
            const lastSoldRaw = (row['Last Sold'] ?? '').trim();
            const fredCreatedRaw = (row['Created'] ?? '').trim();
            const fredModifiedRaw = (row['Modified'] ?? '').trim();
            const appCatRaw = (row['AppCAT'] ?? '').trim();

            seeds.push({
              code,
              hqId: (hqIdNum != null && !isNaN(hqIdNum)) ? hqIdNum : null,
              barcode: parseBarcode(row['Alias'] ?? ''),
              itemName: (row['Item Description'] ?? '').trim() || null,
              retailPrice: parsePrice(row['Retail'] ?? ''),
              costPrice: parsePrice(row['Cost Ex'] ?? ''),
              stockOnHand: (soh != null && !isNaN(soh)) ? soh : null,
              department: (row['Department'] ?? '').trim() || null,
              itemType: (row['Item Type'] ?? '').trim() || null,
              primaryVendorName: (row['Primary Supplier'] ?? '').trim() || null,
              primaryVendorCode: (row['Reorder #'] ?? '').trim() || null,
              fredCreatedDate: parseAuDate(fredCreatedRaw),
              fredModifiedDate: parseAuDatetime(fredModifiedRaw),
              lastSold: (lastSoldRaw && lastSoldRaw !== 'Never Sold') ? parseAuDatetime(lastSoldRaw) : null,
              appCatLinked: appCatRaw === 'Linked' ? true : appCatRaw === 'Unlinked' ? false : null,
            });
          } catch (parseErr) {
            if (errors.length < 20) {
              errors.push(`Row (code=${code}): ${parseErr instanceof Error ? parseErr.message : String(parseErr)}`);
            }
          }
        })
        .on('end', () => resolve())
        .on('error', reject);
    });

    if (totalRows === 0) {
      return res.status(400).json({ error: 'CSV must contain a header row and at least one data row' });
    }

    await storage.upsertFredItemSeeds(seeds);

    console.log(`📥 [ItemSeeds] Loaded ${seeds.length} seeds from ${totalRows} rows (skipped=${skipped} errors=${errors.length})`);
    return res.json({
      success: true,
      total: totalRows,
      loaded: seeds.length,
      skipped,
      errors,
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error('[ItemSeeds/Upload] ERROR:', error);
    return res.status(500).json({ error: msg });
  }
});

// GET /api/admin/fred/item-seeds/stats — seed reconciliation stats
router.get('/admin/fred/item-seeds/stats', requirePermission('admin:manage_integrations'), async (req, res) => {
  try {
    const stats = await storage.getFredItemSeedStats();
    res.json(stats);
  } catch (error) {
    res.status(500).json({ error: String(error) });
  }
});

// GET /api/admin/fred/item-seeds/unresolved — paginated unresolved seeds
router.get('/admin/fred/item-seeds/unresolved', requirePermission('admin:manage_integrations'), async (req, res) => {
  try {
    const limit = Math.min(parseInt(String(req.query.limit ?? 100), 10), 500);
    const offset = parseInt(String(req.query.offset ?? 0), 10);
    const seeds = await storage.getUnresolvedFredItemSeeds(limit, offset);
    const stats = await storage.getFredItemSeedStats();
    res.json({ seeds, ...stats });
  } catch (error) {
    res.status(500).json({ error: String(error) });
  }
});

router.get('/admin/fred/catalogue-counts', requirePermission('admin:manage_integrations'), async (req, res) => {
  try {
    const counts = await storage.getFredCatalogueCounts();
    res.json(counts);
  } catch (error) {
    console.error('Error fetching Fred catalogue counts:', error);
    res.status(500).json({ error: 'Failed to fetch Fred catalogue counts' });
  }
});

router.delete('/admin/fred/reset-catalogue', requirePermission('admin:manage_integrations'), async (req, res) => {
  try {
    const counts = await storage.resetFredCatalogue();
    res.json({ success: true, deleted: counts });

    // After a catalogue reset, SOH is 0 for all items — trigger a full price/stock sync
    // in the background so real SOH values populate without needing a manual step.
    setImmediate(async () => {
      try {
        console.log('🔄 [Reset] Auto-triggering full price/stock sync to repopulate SOH after catalogue reset...');
        await fredPriceStockSyncService.syncPriceAndStock(true);
        console.log('✅ [Reset] Full price/stock sync complete after catalogue reset');
      } catch (err) {
        console.error('[Reset] Full price/stock sync after reset failed:', err);
      }
    });
  } catch (error) {
    console.error('Error resetting Fred catalogue:', error);
    res.status(500).json({ error: 'Failed to reset Fred catalogue data' });
  }
});

router.delete('/admin/fred/reset-items', requirePermission('admin:manage_integrations'), async (req, res) => {
  try {
    const counts = await storage.resetFredItems();
    res.json({ success: true, deleted: counts });
  } catch (error) {
    console.error('Error resetting Fred items:', error);
    res.status(500).json({ error: 'Failed to reset Fred items data' });
  }
});

// POST /api/admin/fred/bulk-import/validate
// Accepts { lines: string[] }, strips non-digits, deduplicates, and checks each order.
router.post('/admin/fred/bulk-import/validate', requirePermission('admin:manage_integrations'), async (req, res) => {
  try {
    const { lines } = req.body || {};
    if (!Array.isArray(lines)) {
      return res.status(400).json({ error: 'lines must be an array of strings' });
    }

    // Parse: strip all non-digit characters, deduplicate, skip empties
    const seen = new Set<string>();
    const parsed: Array<{ rawInput: string; parsedId: string }> = [];
    for (const line of lines) {
      const raw = String(line).trim();
      if (!raw) continue;
      const digits = raw.replace(/\D/g, '');
      if (!digits) continue;
      if (seen.has(digits)) continue;
      seen.add(digits);
      parsed.push({ rawInput: raw, parsedId: digits });
    }

    const results: Array<{
      rawInput: string;
      parsedId: string;
      bcStatus: string | null;
      alreadySynced: boolean;
      willSend: boolean;
      skipReason: string | null;
    }> = [];

    for (const { rawInput, parsedId } of parsed) {
      // 1. Try local DB first
      let bcStatus: string | null = null;
      let foundLocally = false;

      const localOrder = await storage.getOrderByBigCommerceId(parsedId);
      if (localOrder) {
        bcStatus = localOrder.orderStatus || null;
        foundLocally = true;
      } else {
        // 2. Fall back to BigCommerce V2 API
        try {
          const bcOrder = await getBcOrder(parsedId);
          bcStatus = bcOrder?.status || null;
        } catch {
          bcStatus = null;
        }
      }

      if (!foundLocally && bcStatus === null) {
        results.push({ rawInput, parsedId, bcStatus: null, alreadySynced: false, willSend: false, skipReason: 'Not found in BigCommerce' });
        continue;
      }

      // 3. Check if already synced successfully
      const syncLog = await storage.getFredOrderSyncLogByOrderId(parsedId);
      const alreadySynced = syncLog?.syncStatus === 'success';

      if (alreadySynced) {
        results.push({ rawInput, parsedId, bcStatus, alreadySynced: true, willSend: false, skipReason: 'Already synced' });
        continue;
      }

      // 4. Check BC status eligibility
      const eligibleStatuses = ['Shipped', 'Completed'];
      const isEligible = bcStatus ? eligibleStatuses.includes(bcStatus) : false;

      if (!isEligible) {
        results.push({ rawInput, parsedId, bcStatus, alreadySynced: false, willSend: false, skipReason: bcStatus ? `BC status: ${bcStatus}` : 'Unknown BC status' });
        continue;
      }

      results.push({ rawInput, parsedId, bcStatus, alreadySynced: false, willSend: true, skipReason: null });
    }

    return res.json({ results });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error('[BulkImport/Validate] ERROR:', error);
    return res.status(500).json({ error: msg });
  }
});

// POST /api/admin/fred/bulk-import/send
// Accepts { orderIds: string[] } (already-validated numeric IDs), syncs each sequentially.
router.post('/admin/fred/bulk-import/send', requirePermission('admin:manage_integrations'), async (req, res) => {
  try {
    const { orderIds } = req.body || {};
    if (!Array.isArray(orderIds) || orderIds.length === 0) {
      return res.status(400).json({ error: 'orderIds must be a non-empty array of strings' });
    }

    // Validate all IDs are numeric-only
    const invalid = orderIds.filter((id: any) => !/^\d+$/.test(String(id)));
    if (invalid.length > 0) {
      return res.status(400).json({ error: `Invalid order IDs (must be numeric): ${invalid.slice(0, 5).join(', ')}` });
    }

    const summary: Array<{ orderId: string; success: boolean; error?: string; fredTransactionNumber?: string }> = [];

    for (const orderId of orderIds) {
      try {
        const result = await fredOrderSyncService.syncOrder(String(orderId), false);
        summary.push({
          orderId: String(orderId),
          success: result.success,
          error: result.error,
          fredTransactionNumber: result.fredTransactionNumber
        });
      } catch (err) {
        summary.push({
          orderId: String(orderId),
          success: false,
          error: err instanceof Error ? err.message : String(err)
        });
      }
    }

    const succeeded = summary.filter(r => r.success).length;
    const failed = summary.filter(r => !r.success).length;

    return res.json({ succeeded, failed, results: summary });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error('[BulkImport/Send] ERROR:', error);
    return res.status(500).json({ error: msg });
  }
});

// Get Fred SOH for specific SKUs (used by Fast Movers page)
router.post('/admin/fred/stock/by-skus', requirePermission('admin:manage_integrations'), async (req, res) => {
  try {
    const { skus } = req.body;
    
    if (!skus || !Array.isArray(skus) || skus.length === 0) {
      return res.status(400).json({ error: 'Please provide an array of SKUs' });
    }

    // Look up Fred items by SKU/barcode to get stock levels from local database
    const fredStockMap: Record<string, number | null> = {};
    
    for (const sku of skus) {
      const items = await storage.searchFredItems(sku, 1);
      if (items.length > 0) {
        const item = items[0];
        fredStockMap[sku] = item.stockOnHand ? parseFloat(item.stockOnHand as string) : null;
      } else {
        fredStockMap[sku] = null;
      }
    }

    res.json({ success: true, stockLevels: fredStockMap });
  } catch (error) {
    console.error('Error fetching Fred stock by SKUs:', error);
    res.status(500).json({ error: 'Failed to fetch Fred stock levels' });
  }
});

export default router;