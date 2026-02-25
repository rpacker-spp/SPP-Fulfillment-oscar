---
name: fred-api
description: Fred POS integration API reference for OSCAR. Use when working on Fred sync services, field mappings, stock/price data, or any Fred API integration code. Covers authentication, async polling pattern, correct field names, and model structures.
---

# Fred Integration API Reference

Base URL (QAT/Dev): `https://api-qat.fred.com.au/qat`

## Authentication

All requests require two headers:
- `Ocp-Apim-Subscription-Key`: From `FRED_SUBSCRIPTION_KEY` secret
- `FredApiKey`: From `FRED_API_KEY` secret

## Key Endpoints

| Endpoint | Type | Description |
|---|---|---|
| `/fred-office/items-async` | Async poll | All products with stock, prices, vendors, barcodes |
| `/fred-office/suppliers-async` | Async poll | Supplier/vendor list |
| `/fred-office/invoicesReceived-async` | Async poll | Purchase invoice history |
| `/fred-office/purchaseorders-async` | Async poll | Purchase orders |
| `/fred-office/departments-async` | Async poll | Department/category hierarchy |
| `/fred-office/tenders-async` | Async poll | Payment tender types (used for health check) |
| `/v1.2/Products` | REST GET | Products with `modifiedDateTime` filter |
| `/v1.2/Vendors` | REST GET | Vendor list with optional name prefix |
| `/v1.2/Barcodes` | REST GET | All barcodes for all products |

## Async Polling Pattern

The async endpoints work as:
1. POST to endpoint → get `responseId` (e.g. `GTEN_abc123`)
2. Poll GET endpoint with `responseId` until status = complete
3. Response contains `data: [...]`

Default timeouts in OSCAR:
- Health check / incremental sync: 300s (5 min)
- Full item sync: 600s (10 min)

## CRITICAL: Correct Field Mappings

The `items-async` endpoint returns **nested PascalCase objects**. Old code used flat camelCase — those fields are WRONG (always null/0).

### Stock on Hand
```
item.Inventory?.SOHQuantity  ← CORRECT
item.stock                   ← WRONG (old flat API)
```

### Prices
```
item.Prices?.RetailPrice        ← retail price inc GST
item.Prices?.RetailPriceExGST   ← retail price ex GST
item.Prices?.Cost               ← cost price inc GST
item.Prices?.RecommendedRetailPrice ← RRP (not item.rrp)
item.Prices?.AverageCost        ← average cost
```
Old wrong names: `item.price`, `item.cost`, `item.rrp`

### Barcodes
```
item.Barcodes?.[0]?.Barcode   ← CORRECT (array of barcode objects)
item.barcode                   ← WRONG (old flat API)
```

### Vendors (Primary Supplier)
```typescript
const primaryVendor = item.Vendors?.find((v: any) => v.IsPrimaryVendor) || item.Vendors?.[0];
primaryVendor?.Id              // vendor ID
primaryVendor?.Name            // vendor name
primaryVendor?.Code            // vendor code
primaryVendor?.ExternalItemId  // reorder code used in Fred for ordering
```

### Other Fields
```
item.Extension?.Brand   ← brand name
item.UOM               ← unit of measure (string)
item.PackSize          ← pack size (number)
item.Status            ← 'Active' or other (use: item.Status === 'Active')
item.ItemId            ← unique Fred item ID (PascalCase)
item.Description       ← product name (PascalCase)
```

### Always use fallbacks for backwards compatibility:
```typescript
stockOnHand: (item.Inventory?.SOHQuantity ?? item.SOHQuantity ?? item.stock)?.toString() || "0",
retailPrice: (item.Prices?.RetailPrice ?? item.RetailPrice ?? item.price)?.toString(),
costPrice:   (item.Prices?.Cost ?? item.CostPrice ?? item.cost)?.toString(),
rrp:         (item.Prices?.RecommendedRetailPrice ?? item.RecommendedRetailPrice ?? item.rrp)?.toString(),
barcode:     item.Barcodes?.[0]?.Barcode ?? item.barcode,
isActive:    item.Status ? item.Status === 'Active' : !item.inActive,
```

## Key Files in OSCAR

| File | Purpose |
|---|---|
| `server/services/fred-api-client.ts` | HTTP client, async polling, TypeScript interfaces |
| `server/services/fred-item-sync-service.ts` | Item sync (full + incremental + price-only) |
| `server/services/fred-stock-sync-service.ts` | Stock level sync |
| `server/services/fred-supplier-sync-service.ts` | Supplier sync |
| `server/services/fred-invoice-sync-service.ts` | Invoice sync |
| `server/services/fred-category-sync-service.ts` | Category/dept sync |
| `server/services/fred-sync-scheduler.ts` | Scheduled sync runner |
| `server/routes/fred-routes.ts` | All `/api/admin/fred/*` routes |
| `client/src/pages/fred-integration.tsx` | Admin UI for Fred integration |

## Linking Identifier

**BigCommerce SKU = Fred `itemId`** — this is the key linking field between the two systems.

## See Also

Full model reference: `.agents/skills/fred-api/models.md`
