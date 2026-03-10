# Fred API Model Reference

Extracted from official Fred Integration API QAT OpenAPI spec.

## TPI.Integration.Api.Models.Product (from `/v1.2/Products`)

```json
{
  "StoreNumber": "string",
  "ExternalStoreRef": "string",
  "ItemId": "string",
  "Description": "string",
  "ProductId": 0,
  "APPCatItemId": "string",
  "Status": "string",
  "UOM": "string",
  "PackSize": 0,
  "CreatedDateTime": "string",
  "ModifiedDateTime": "string",
  "Extension": {
    "Brand": "string",
    "Type": "string",
    "ProductSubType": "string",
    "PlanogramCode": "string"
  },
  "Measurements": {
    "Length": 0,
    "Height": 0,
    "Width": 0,
    "Weight": 0
  },
  "Drug": {
    "DrugId": 0,
    "FredDrugCode": "string",
    "DrugSchedule": "string",
    "GenericName": "string",
    "GenericIngredient": "string",
    "Brand": "string",
    "Format": "string",
    "Strength": "string",
    "AustRNumber": "string"
  },
  "Inventory": {
    "SOHQuantity": 0,
    "ModifiedDateTime": "string"
  },
  "Prices": {
    "RecommendedRetailPrice": 0,
    "RetailPriceExGST": 0,
    "RetailPrice": 0,
    "RetailPriceUoM": "string",
    "Cost": 0,
    "AverageCost": 0
  },
  "Hierarchies": [
    {
      "IdPath": "string",
      "NamePath": "string",
      "CodePath": "string",
      "IsRetailHierarchy": true,
      "ModifiedDateTime": "string"
    }
  ],
  "Vendors": [
    {
      "IsPrimaryVendor": true,
      "Id": 0,
      "Code": "string",
      "Name": "string",
      "ExternalItemId": "string",
      "ModifiedDateTime": "string"
    }
  ],
  "Barcodes": [
    {
      "Barcode": "string",
      "BarcodeSetupId": "string",
      "Active": "string",
      "ModifiedDateTime": "string"
    }
  ],
  "Sigma": {
    "PDE": "string",
    "SupplierId": "string",
    "SupplierName": "string",
    "ManufacturersRRP": 0
  }
}
```

## TPI.Integration.Api.Models.Price

| Field | Type | Description |
|---|---|---|
| `RecommendedRetailPrice` | double | RRP as suggested by manufacturer/supplier |
| `RetailPriceExGST` | double | Retail price excluding GST |
| `RetailPrice` | double | Retail price **inclusive** of GST |
| `RetailPriceUoM` | string | Unit of measure for retail price |
| `Cost` | double | Cost price **inclusive** of GST |
| `AverageCost` | double | Average cost price |

## TPI.Integration.Api.Models.Inventory

| Field | Type | Description |
|---|---|---|
| `SOHQuantity` | double | **Stock On Hand** at ModifiedDateTime |
| `ModifiedDateTime` | datetime | Last updated time of SOH |

## TPI.Integration.Api.Models.Vendor

| Field | Type | Description |
|---|---|---|
| `IsPrimaryVendor` | bool | Is this the primary vendor? |
| `Id` | int64 | Internal vendor ID in Fred NXT |
| `Code` | string | Vendor code in Fred NXT |
| `Name` | string | Vendor name |
| `ExternalItemId` | string | **Reorder code** — used with vendor to identify item when ordering |
| `ModifiedDateTime` | datetime | Last modified |

## TPI.Integration.Api.Models.Barcodes

| Field | Type | Description |
|---|---|---|
| `Barcode` | string | Barcode text |
| `BarcodeSetupId` | string | Barcode setup identifier |
| `Active` | string | Active flag |
| `ModifiedDateTime` | datetime | Last modified |

## TPI.Integration.Api.Models.ProductInventoryPricing (flat stock endpoint)

Available via `GET /v1.2/Products/ProductInventoryPricing`. **Flat PascalCase** (not nested):

| Field | Type | Description |
|---|---|---|
| `ItemId` | string | Fred item ID |
| `Description` | string | Product name |
| `SOHQuantity` | double | Stock on hand |
| `RetailPrice` | double | Retail price |
| `RetailPriceExGST` | double | Retail price ex GST |
| `CostPrice` | double | Cost price |
| `AverageCostPrice` | double | Average cost price |
| `SOHModifiedDateTimeUTC` | datetime | SOH last modified (UTC) |

## hqId Mapping (IMPORTANT)

The stock sync uses `/fred-office/items-async` (same as item sync) and matches items by hqId.

- **Legacy camelCase format**: `item.appCatHqId` (integer) → stored as `hqId`
- **PascalCase format**: `item.APPCatItemId` (string) → parse as int → stored as `hqId`

In code: `item.appCatHqId ?? (item.APPCatItemId ? parseInt(item.APPCatItemId) : undefined)`

## Stock Sync Item Matching (IMPORTANT)

The stock sync matches incoming records to stored Fred items using a two-step fallback:

1. **hqId match** (legacy): `resolveByHqId(stockData.appCatHqId)` — works when API returns camelCase
2. **ItemId fallback** (PascalCase): `getFredItemBySku(stockData.ItemId || stockData.itemId)` — used when `appCatHqId` is undefined

Always implement both steps. Missing the fallback causes zero SOH updates when the API returns PascalCase format.

## TPI.Integration.Api.Models.Barcode (from `/v1.2/Barcodes`)

| Field | Type |
|---|---|
| `StoreNumber` | string |
| `ItemId` | string |
| `FredDrugCode` | string |
| `BarcodeText` | string |
| `BarcodeSetupId` | string |
| `Active` | string |
| `ModifiedDateTime` | datetime |
| `Print` | string |

## TPI.Integration.Api.V1_1.Models.Vendor (from `/v1.2/Vendors`)

```json
{
  "Id": 0,
  "Name": "string",
  "Code": "string",
  "ABN": "string",
  "VendorGroup": "string",
  "IsManufacturer": true,
  "TermsOfPayment": "string",
  "GSTGroup": "string",
  "APPCatVendorId": "string",
  "OnHold": "string",
  "Blocked": "string",
  "Addresses": [{ "IsPrimary": true, "Street": "string", "Suburb": "string", "State": "string", "PostCode": "string" }],
  "ContactInformation": [{ "IsPrimary": true, "Description": "string", "Type": "string", "Value": "string" }],
  "IsTransfer": true,
  "WarehouseId": "string",
  "CreatedDateTime": "string",
  "ModifiedDateTime": "string"
}
```

## items-async Legacy Flat Format (old integration)

Some stores/endpoints may return a flat camelCase format (the old integration API):

```json
{
  "itemId": 0,
  "appCatHqId": 0,
  "code": "string",
  "name": "string",
  "barcode": "string",
  "price": 0,
  "cost": 0,
  "rrp": 0,
  "salePrice": 0,
  "stock": 0,
  "taxType": "string",
  "categoryId": 0,
  "departmentId": 0,
  "primarySupplierId": 0,
  "inActive": false,
  "doNotOrder": false,
  "reorderPoint": 0,
  "restockLevel": 0,
  "quantityCommitted": 0,
  "quantityOnOrder": 0,
  "createdDate": "string",
  "modifiedDate": "string"
}
```

Always write fallbacks: `item.Prices?.RetailPrice ?? item.price` to handle both formats.
