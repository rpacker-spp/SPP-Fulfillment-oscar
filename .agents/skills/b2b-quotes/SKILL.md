---
name: b2b-quotes
description: BigCommerce B2B Edition (IO) API integration for creating and managing B2B quotes (RFQs). Covers authentication, all key endpoints, productList payload format (including variant options), company/address lookup, shipping rate calculation strategies, temp quote lifecycle, automation/polling service, and rules engine. Use when building or modifying B2B quote management features with BigCommerce B2B Edition.
---

# BigCommerce B2B Quotes Integration

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `BIGCOMMERCE_V3_B2B_ACCESS_TOKEN` | Yes | B2B Edition JWT access token (different from standard store API token) |
| `BIGCOMMERCE_STORE_HASH` | Yes | Store hash (e.g. `js3g...`) |

## API Base URL

```
https://api-b2b.bigcommerce.com/api/v3/io/
```

This is **different** from the standard BigCommerce store management API (`api.bigcommerce.com/stores/{hash}/v3`).

## Authentication Header

```typescript
headers: {
  'X-Auth-Token': process.env.BIGCOMMERCE_V3_B2B_ACCESS_TOKEN,
  'X-Store-Hash': process.env.BIGCOMMERCE_STORE_HASH,
  'Content-Type': 'application/json',
  'Accept': 'application/json',
}
```

## Key Endpoints

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/rfq` | Create new quote |
| `PUT` | `/rfq/:id` | Update existing quote |
| `GET` | `/rfq/:id` | Fetch quote details |
| `DELETE` | `/rfq/:id` | Delete quote |
| `GET` | `/rfq/:id/shipping-rates` | Get available shipping methods |
| `PUT` | `/rfq/:id/shipping-rate` | Apply selected shipping rate to quote |
| `POST` | `/rfq/emails` | Send quote email to customer |
| `GET` | `/companies` | List B2B companies |
| `GET` | `/companies/:id/addresses` | Get a company's addresses |

## Quote Payload Structure (POST/PUT /rfq)

```typescript
const quoteData = {
  channelId: 1,                        // Default storefront channel
  grandTotal: 110.00,
  totalAmount: 100.00,
  subtotal: 100.00,
  discount: 0,
  shippingTotal: 10.00,
  expiredAt: "04/30/2026",             // MM/DD/YYYY format
  userEmail: "quotes@yourstore.com",   // Staff quote sender
  currency: {
    token: "$",
    location: "left",
    currencyCode: "AUD",
    decimalToken: ".",
    decimalPlaces: 2,
    thousandsToken: ",",
    currencyExchangeRate: "1.0"
  },
  contactInfo: {
    name: "John Smith",
    email: "john@example.com",
    phoneNumber: "0412345678",         // optional
    companyName: "Acme Corp"           // optional
  },
  companyId: 123,                      // optional — B2B company ID
  companyName: "Acme Corp",           // optional
  billingAddress: {
    firstName: "John",
    lastName: "Smith",
    company: "Acme Corp",
    address: "123 Main St",
    apartment: "",
    city: "Brisbane",
    state: "Queensland",               // Full state name, not abbreviation
    zipCode: "4000",
    country: "Australia",
    phoneNumber: "0412345678"
  },
  shippingAddress: { /* same structure as billingAddress */ },
  productList: [ /* see below */ ],
  legalTerms: "Quote valid for 15 days.",
  notes: "Special instructions...",   // optional
  referenceNumber: "PO-12345",        // optional
  poNumber: "PO-12345"                // optional
};
```

**IMPORTANT on PUT (update):** Strip `channelId` and `companyId` from the payload before sending — the B2B API rejects these fields on update requests.

## productList Item Structure

```typescript
// Simple product (no variants)
{
  sku: "PROD-001",
  productId: 12345,
  variantId: 0,
  basePrice: 45.00,
  discount: 0,
  offeredPrice: 45.00,
  quantity: 2,
  productName: "Product Name",
  imageUrl: "https://...",
  productUrl: "https://..."
}

// Variant product
{
  sku: "PROD-001-RED-L",
  productId: 12345,
  variantId: 67890,            // BC variant ID — keep on both POST and PUT
  basePrice: 45.00,
  discount: 0,
  offeredPrice: 45.00,
  quantity: 1,
  productName: "Product - Red / Large",
  options: [                   // B2B format for variant options
    {
      optionId: 1355,          // BC option GROUP ID (e.g. "Color" option)
      optionValue: 2203,       // BC option VALUE ID (e.g. "Red" value) — NOT the option_id from variant response
      optionLabel: "Red",      // Human-readable value
      optionName: "Color"      // Human-readable option group name
    }
  ]
}

// Product with modifiers only
{
  sku: "PROD-001",
  productId: 12345,
  variantId: 0,
  basePrice: 45.00,
  offeredPrice: 45.00,
  quantity: 1,
  option_selections: [         // Modifier format (different from variant options)
    {
      option_id: 456,
      option_value: "Engraved text here"
    }
  ]
}
```

### Critical: Option Value IDs

When building `options[]` from the BigCommerce catalog API (`/v3/catalog/products/{id}/variants`), the variant response includes `option_values[]` per variant. The correct field mapping is:

```typescript
// From BC catalog API variant.option_values[]:
{
  id: 2203,          // This is the VALUE ID → use as optionValue in B2B payload
  option_id: 1355,   // This is the OPTION GROUP ID → use as optionId in B2B payload
  label: "Red",
  option_display_name: "Color"
}

// → Maps to B2B options[] item:
{
  optionId: 1355,    // option_id field (group)
  optionValue: 2203, // id field (value) — NOT option_id!
  optionLabel: "Red",
  optionName: "Color"
}
```

A common bug is sending the wrong ID for `optionValue`. Always use `opt.id` (value ID), not `opt.option_id` (group ID).

## Fetching Variant Option Values by SKU

To resolve `productId`, `variantId`, and `option_values` from just a SKU:

```typescript
// BC catalog API: GET /v3/catalog/variants?sku={sku}
const response = await fetch(
  `https://api.bigcommerce.com/stores/${storeHash}/v3/catalog/variants?sku=${sku}`,
  { headers: { 'X-Auth-Token': storeApiToken } }
);
const data = await response.json();
const variant = data.data?.[0];
// variant.product_id → productId
// variant.id         → variantId
// variant.option_values → [{id, option_id, label, option_display_name}]
```

## Address Field Mapping (Frontend → API)

The frontend may use different field names than the B2B API expects:

| Frontend field | B2B API field |
|---|---|
| `street` / `addressLine1` / `address` | `address` |
| `street2` / `addressLine2` / `apartment` | `apartment` |
| `zipCode` / `postCode` | `zipCode` |
| `phone` | `phoneNumber` |

Australian state abbreviations should be expanded to full names (e.g. `QLD` → `Queensland`, `NSW` → `New South Wales`) as some B2B API versions require the full name.

## Company & Address Lookup

```typescript
// 1. List companies
GET /api/v3/io/companies?q=search+term

// 2. Get company addresses
GET /api/v3/io/companies/:companyId/addresses

// Response address fields: firstName, lastName, company, address, city, state, zipCode, country, phoneNumber
```

## Shipping Rate Calculation (Multi-Tier Strategy)

The system uses a cascade of strategies. Each falls back to the next on failure:

1. **BC Carts Consignments API (primary):**
   - Create a temporary cart: `POST /v3/carts`
   - Add products, set shipping address
   - Get rates: `GET /v3/carts/{cartId}/checkout/consignments`
   - Returns live carrier rates (Australia Post, Aramex, etc.)

2. **B2B RFQ shipping rates endpoint (fallback):**
   - `GET https://api-b2b.bigcommerce.com/api/v3/io/rfq/{quoteId}/shipping-rates`
   - Requires a quote to already exist in B2B

3. **Systematic endpoint testing (last resort):**
   - Try multiple B2B API URL variations to find a working response

**Stock validation:** A `422` response during shipping calc means insufficient stock — surface this to the user rather than silently failing.

## Temp Quote Lifecycle

Creating a temp quote is necessary to get shipping rates via the B2B API:

```
1. User adds products + address
   ↓
2. POST /rfq → create "Shipping Calculation Quote" (temp)
   → store returned quoteId as tempQuoteId
   ↓
3. GET /rfq/{tempQuoteId}/shipping-rates → get rates
   ↓
4. User selects shipping + confirms
   ↓
5. PUT /rfq/{tempQuoteId} → update with final data (becomes the real quote)
   → clear tempQuoteId on success
   ↓
6. If user clicks "New Quote" before saving:
   → DELETE /rfq/{tempQuoteId} (fire-and-forget)
   → clear tempQuoteId state
```

**Key rule:** Always DELETE the temp quote if the user abandons the flow. Orphaned temp quotes accumulate as draft quotes in the B2B admin. Fire-and-forget is fine:

```typescript
if (tempQuoteId) {
  fetch(`/api/b2b-quotes/${tempQuoteId}`, { method: 'DELETE' }).catch(err =>
    console.warn('Failed to delete temp quote:', err)
  );
}
setTempQuoteId(null);
```

## Quote Rules Engine

A rules engine (`server/quote-rules-engine.ts`) can automatically apply transformations before saving:

- Match on: company name, total amount ranges, product categories, customer email domain
- Actions: apply discount %, apply markup %, override contact name, add notes

Rules are stored in DB table `b2b_quote_rules` and evaluated via `QuoteRulesEngine.applyRules(quoteData, rules)`.

## Automation / Polling Service

`server/services/b2b-quote-polling-service.ts` runs every 5 minutes:

1. Polls `GET /rfq` for quotes created after `lastCheckedAt`
2. Filters out quotes created by staff (admin-created quotes)
3. Passes qualifying quotes through `B2BAutomationService` to check automation rules
4. Auto-processes or flags for manual review based on rules

## GST / Tax Handling

The system calculates Australian GST (10%) using a shared utility:

```typescript
import { calculateProductGst, calculateQuoteTaxSummary, formatForBigCommerceB2bApi } from '../shared/gst-calculator';

const taxSummary = calculateQuoteTaxSummary(productsWithGst, shippingCost);
const { subtotal, grandTotal, totalAmount, shippingTotal } = formatForBigCommerceB2bApi(taxSummary, discount);
// These become the top-level totals in the quote payload
```

Tax class ID `1` = GST exempt. All other products are taxable at 10%.

## DB Tables (shared/schema.ts)

### `b2b_quotes` — local draft/cache of quotes
Key fields: `id`, `bigcommerce_quote_id`, `status`, `customer_email`, `company_id`, `bigcommerce_cart_id` (links to temp cart used for shipping), `products` (JSON), `billing_address` (JSON), `shipping_address` (JSON), `total_amount`, `notes`

### `b2b_quote_rules`
Key fields: `id`, `name`, `conditions` (JSON), `actions` (JSON), `is_active`, `priority`

### `b2b_automation_log`
Tracks automation service decisions.

### `b2b_automation_settings`
Configuration for the automation service.

## Key Files

| File | Purpose |
|---|---|
| `client/src/pages/b2b-quotes.tsx` | Main frontend — quote creation, editing, product search, address, shipping |
| `server/routes.ts` (lines 7300+, 10156+) | `POST/PUT /api/b2b-quotes`, `buildB2bQuotePayload()` helper |
| `server/routes.ts` (line 7944+) | Shipping rate calculation strategies |
| `server/services/b2b-quote-polling-service.ts` | Background polling for new storefront quotes |
| `server/services/b2b-auto-service.ts` | Automation rules evaluation |
| `server/quote-rules-engine.ts` | Quote rules (discount/markup/contact name) |
| `server/shipping-consignments.ts` | BC Carts consignments API for shipping rates |
| `shared/gst-calculator.ts` | Australian GST calculation utilities |
| `shared/schema.ts` | `b2bQuotes`, `b2bQuoteRules`, `b2bAutomationLog` table definitions |
