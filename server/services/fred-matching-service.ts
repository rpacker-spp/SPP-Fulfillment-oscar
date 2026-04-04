import { storage } from '../storage';
import type { FredItem, FredItemSeed } from '@shared/schema';

export type MatchMethod = 'manual_mapping' | 'direct_sku' | 'upc' | 'gtin' | 'barcode' | 'name_search' | 'seed_code' | 'seed_barcode';

export interface MatchResult {
  fredItem: FredItem;
  hqId?: number;
  barcode?: string;
  matchMethod: MatchMethod;
  confidence: number;
}

export interface MatchCandidate {
  fredItem: FredItem;
  matchMethod: MatchMethod;
  confidence: number;
}

/**
 * Build a minimal FredItem-shaped stub from seed data.
 * Only itemId, hqId, and barcode are used downstream (for logging + Fred POS payload).
 */
function seedToStubFredItem(seed: FredItemSeed): FredItem {
  return {
    id: 0,
    itemId: seed.hqId ?? 0,
    hqId: seed.hqId ?? null,
    barcode: seed.barcode ?? null,
    sku: seed.code,
    itemName: seed.itemName ?? null,
    description: null,
    department: seed.department ?? null,
    category: null,
    retailPrice: seed.retailPrice ?? null,
    costPrice: seed.costPrice ?? null,
    stockOnHand: seed.stockOnHand ?? null,
    reorderPoint: null,
    supplierName: seed.primaryVendorName ?? null,
    supplierCode: seed.primaryVendorCode ?? null,
    isActive: true,
    lastSyncedAt: null,
    createdAt: seed.createdAt,
    updatedAt: null,
  } as unknown as FredItem;
}

/**
 * Centralised service for resolving BigCommerce products/variants to Fred POS items.
 *
 * Priority chain (stops at first match):
 *  1. fred_sku_mappings (manual or previously auto-saved, including seed-sourced)
 *  2. Direct SKU match:  fred_items.sku = bcSku
 *  3. UPC barcode match: bcUpc → getFredItemByAnyBarcode()
 *  4. GTIN barcode match: bcGtin → getFredItemByAnyBarcode()
 *  5. Seed code match:   bcSku → fred_item_seeds.code
 *  6. Seed barcode match: bcUpc or bcGtin → fred_item_seeds.barcode
 *
 * Each successful auto-match (2-6) is persisted to fred_sku_mappings so
 * subsequent order syncs resolve instantly from the mapping table.
 *
 * NOTE: Bin picking number is NOT used for any matching.
 */
export class FredMatchingService {

  /**
   * Resolve a single BC order line item to a Fred POS item.
   * @param bcSku     BigCommerce line-item SKU (variant or parent)
   * @param bcUpc     UPC/barcode from the BC products table (variant preferred)
   * @param bcGtin    GTIN from the BC products table (variant preferred)
   * @returns MatchResult or null if nothing found
   */
  async resolveOrderItem(
    bcSku: string,
    bcUpc?: string | null,
    bcGtin?: string | null
  ): Promise<MatchResult | null> {

    // ── 1. Manual/previously-saved mapping ──────────────────────────────────
    const mapping = await storage.getFredSkuMapping(bcSku);
    if (mapping) {
      if (mapping.fredItemId) {
        const fredItem = await storage.getFredItemById(mapping.fredItemId);
        if (fredItem) {
          return {
            fredItem,
            hqId:    fredItem.hqId    ?? mapping.fredHqId    ?? undefined,
            barcode: fredItem.barcode ?? mapping.fredBarcode ?? undefined,
            matchMethod: 'manual_mapping',
            confidence: 1.0
          };
        }
      }
      // Seed-sourced mapping: fredItemId is null but hqId/barcode are set
      if (!mapping.fredItemId && (mapping.fredHqId || mapping.fredBarcode)) {
        // Try a live HqID lookup first to get current stock/barcode data
        if (mapping.fredHqId) {
          const byHqId = await storage.getFredItemByHqId(mapping.fredHqId);
          if (byHqId) {
            return {
              fredItem: byHqId,
              hqId:    byHqId.hqId    ?? mapping.fredHqId    ?? undefined,
              barcode: byHqId.barcode ?? mapping.fredBarcode ?? undefined,
              matchMethod: 'manual_mapping',
              confidence: 1.0
            };
          }
        }
        // Fall back to barcode stub when HqID lookup yields nothing
        return {
          fredItem: { itemId: mapping.fredHqId ?? 0 } as unknown as FredItem,
          hqId:    mapping.fredHqId    ?? undefined,
          barcode: mapping.fredBarcode ?? undefined,
          matchMethod: 'manual_mapping',
          confidence: 1.0
        };
      }
    }

    // ── 2. Direct SKU match ──────────────────────────────────────────────────
    const bySku = await storage.getFredItemBySku(bcSku);
    if (bySku) {
      await this.persistAutoMapping(bcSku, bySku, 'direct_sku', 0.95);
      return {
        fredItem: bySku,
        hqId:    bySku.hqId    ?? undefined,
        barcode: bySku.barcode ?? undefined,
        matchMethod: 'direct_sku',
        confidence: 0.95
      };
    }

    // ── 3. UPC barcode ───────────────────────────────────────────────────────
    if (bcUpc) {
      const byUpc = await storage.getFredItemByAnyBarcode(bcUpc);
      if (byUpc) {
        await this.persistAutoMapping(bcSku, byUpc, 'upc', 0.90);
        return {
          fredItem: byUpc,
          hqId:    byUpc.hqId    ?? undefined,
          barcode: byUpc.barcode ?? bcUpc,
          matchMethod: 'upc',
          confidence: 0.90
        };
      }
    }

    // ── 4. GTIN barcode ──────────────────────────────────────────────────────
    if (bcGtin) {
      const byGtin = await storage.getFredItemByAnyBarcode(bcGtin);
      if (byGtin) {
        await this.persistAutoMapping(bcSku, byGtin, 'gtin', 0.90);
        return {
          fredItem: byGtin,
          hqId:    byGtin.hqId    ?? undefined,
          barcode: byGtin.barcode ?? bcGtin,
          matchMethod: 'gtin',
          confidence: 0.90
        };
      }
    }

    // ── 5. Seed code match (bcSku = Fred item code in CSV) ───────────────────
    const bySeedCode = await storage.getFredItemSeedByCode(bcSku);
    if (bySeedCode && (bySeedCode.hqId || bySeedCode.barcode)) {
      await this.persistSeedAutoMapping(bcSku, bySeedCode, 'seed_code', 0.85);
      return {
        fredItem: seedToStubFredItem(bySeedCode),
        hqId:    bySeedCode.hqId    ?? undefined,
        barcode: bySeedCode.barcode ?? undefined,
        matchMethod: 'seed_code',
        confidence: 0.85
      };
    }

    // ── 6. Seed barcode match (bcUpc first, then bcGtin) ────────────────────
    for (const barcode of [bcUpc, bcGtin]) {
      if (!barcode) continue;
      const bySeedBarcode = await storage.getFredItemSeedByBarcode(barcode);
      if (bySeedBarcode && (bySeedBarcode.hqId || bySeedBarcode.barcode)) {
        await this.persistSeedAutoMapping(bcSku, bySeedBarcode, 'seed_barcode', 0.80);
        return {
          fredItem: seedToStubFredItem(bySeedBarcode),
          hqId:    bySeedBarcode.hqId    ?? undefined,
          barcode: bySeedBarcode.barcode ?? barcode,
          matchMethod: 'seed_barcode',
          confidence: 0.80
        };
      }
    }

    return null;
  }

  /**
   * Resolve a Fred item by HQID — used by stock sync.
   */
  async resolveByHqId(hqId: number): Promise<FredItem | undefined> {
    return storage.getFredItemByHqId(hqId);
  }

  /**
   * Return up to 3 candidate matches with confidence scores.
   * Used by the manual review UI to show suggestions.
   */
  async suggestMatchesForSku(
    bcSku: string,
    bcUpc?: string | null,
    bcGtin?: string | null
  ): Promise<MatchCandidate[]> {
    const candidates: MatchCandidate[] = [];

    const add = (item: FredItem | undefined, method: MatchMethod, confidence: number) => {
      if (!item) return;
      if (candidates.some(c => c.fredItem.itemId === item.itemId)) return;
      candidates.push({ fredItem: item, matchMethod: method, confidence });
    };

    const bySku = await storage.getFredItemBySku(bcSku);
    add(bySku, 'direct_sku', 0.95);

    if (bcUpc) {
      const byUpc = await storage.getFredItemByAnyBarcode(bcUpc);
      add(byUpc, 'upc', 0.90);
    }

    if (bcGtin) {
      const byGtin = await storage.getFredItemByAnyBarcode(bcGtin);
      add(byGtin, 'gtin', 0.90);
    }

    // Name/text search fallback — low confidence since it's a substring coincidence
    if (candidates.length < 3) {
      const fuzzy = await storage.searchFredItems(bcSku, 3);
      for (const item of fuzzy) {
        add(item, 'name_search', 0.15);
        if (candidates.length >= 3) break;
      }
    }

    return candidates.sort((a, b) => b.confidence - a.confidence).slice(0, 3);
  }

  /**
   * Persist an auto-discovered mapping (from fred_items) so future lookups skip the chain.
   */
  private async persistAutoMapping(
    bcSku: string,
    fredItem: FredItem,
    method: MatchMethod,
    confidence: number
  ): Promise<void> {
    try {
      const existing = await storage.getFredSkuMapping(bcSku);
      if (existing) return;

      await storage.createFredSkuMapping({
        bigcommerceSku: bcSku,
        fredItemId:  fredItem.itemId,
        fredBarcode: fredItem.barcode ?? undefined,
        fredHqId:    fredItem.hqId    ?? undefined,
        mappingType: 'auto',
        confidence:  confidence.toString(),
        mappedBy:    'system',
        mappedAt:    new Date()
      });
      console.log(`🔗 [FredMatch] Auto-mapped BC SKU ${bcSku} → Fred item ${fredItem.itemId} via ${method} (conf: ${confidence})`);
    } catch (err) {
      console.warn(`⚠️ [FredMatch] Could not persist auto-mapping for ${bcSku}:`, err);
    }
  }

  /**
   * Persist a seed-sourced mapping (no fredItemId — identified by hqId/barcode only).
   */
  private async persistSeedAutoMapping(
    bcSku: string,
    seed: FredItemSeed,
    method: MatchMethod,
    confidence: number
  ): Promise<void> {
    try {
      const existing = await storage.getFredSkuMapping(bcSku);
      if (existing) return;

      await storage.createFredSkuMapping({
        bigcommerceSku: bcSku,
        fredItemId:  undefined,
        fredBarcode: seed.barcode ?? undefined,
        fredHqId:    seed.hqId   ?? undefined,
        mappingType: 'auto',
        confidence:  confidence.toString(),
        mappedBy:    'system',
        mappedAt:    new Date()
      });
      console.log(`🌱 [FredMatch] Seed-mapped BC SKU ${bcSku} → hqId=${seed.hqId} barcode=${seed.barcode} via ${method} (conf: ${confidence})`);
    } catch (err) {
      console.warn(`⚠️ [FredMatch] Could not persist seed-mapping for ${bcSku}:`, err);
    }
  }
}

export const fredMatchingService = new FredMatchingService();
