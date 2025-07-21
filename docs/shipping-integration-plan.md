# Comprehensive BigCommerce B2B Shipping Integration Plan

## Current Issues
1. B2B Custom Shipping Methods API returns 404
2. Standard shipping zones don't provide real-time calculated rates
3. Need to integrate with ShipperHQ for weight/dimension-based calculations

## Solution Architecture

### 1. **Consignments API Implementation** (Primary Solution)
Based on: https://developer.bigcommerce.com/docs/storefront/cart-checkout/guide/consignments

The Consignments API is BigCommerce's recommended approach for getting accurate, real-time shipping quotes that include:
- ShipperHQ calculated rates
- Weight/dimension-based calculations
- Multi-carrier options
- Zone-based shipping
- Custom B2B rates (if configured)

**Flow:**
1. Create a cart with products
2. Create a checkout from the cart
3. Add a consignment with shipping address and line items
4. Retrieve available shipping options (includes all configured methods)
5. Clean up resources

### 2. **B2B Custom Shipping Methods** (Secondary)
**Endpoints tried:**
- `https://api-b2b.bigcommerce.com/api/v3/io/shipping-methods` (404)
- `https://api-b2b.bigcommerce.com/api/v2/shipping-methods` (fallback)
- `https://api-b2b.bigcommerce.com/api/shipping/methods` (fallback)

**Note:** These endpoints may require specific B2B Edition configuration or permissions.

### 3. **Combined Approach** (Implemented)

## API Endpoints

### Static Shipping Methods (GET)
```
GET /api/b2b/shipping-quotes
```
Returns:
- B2B custom methods (if available)
- Static fallback methods
- Used for initial display

### Calculated Shipping Rates (POST) 
```
POST /api/b2b/shipping-rates
```
Body:
```json
{
  "products": [
    {
      "productId": "123",
      "variantId": "456", 
      "quantity": 2,
      "price": 29.99,
      "b2bProductData": { ... }
    }
  ],
  "shippingAddress": {
    "firstName": "John",
    "lastName": "Doe",
    "street": "123 Main St",
    "city": "Brisbane",
    "state": "Queensland",
    "zipCode": "4000",
    "country": "Australia"
  }
}
```
Returns:
- Real-time calculated rates from carriers
- ShipperHQ rates based on product weight/dimensions
- Accurate pricing for specific address

## Implementation Details

### Consignments Service (`server/shipping-consignments.ts`)

**Key Methods:**
1. `createCheckout(cartId)` - Converts cart to checkout
2. `addConsignment(checkoutId, consignmentData)` - Adds shipping info
3. `getShippingOptions(checkoutId, consignmentId)` - Gets rates
4. `calculateShippingQuotes()` - Main orchestration method

### B2B Shipping Service
**Purpose:** Fetch custom B2B shipping methods if configured

### Frontend Integration

The frontend combines both endpoints:
1. Shows static methods immediately
2. Fetches calculated rates when address is complete
3. Displays all options with type indicators:
   - 📦 Calculated Rate (ShipperHQ)
   - 🏢 B2B Custom
   - 🚚 BigCommerce Zone
   - 📦 Static/Fallback

## Configuration Requirements

### Environment Variables:
- `BC_STORE_HASH` - BigCommerce store identifier
- `BC_ACCESS_TOKEN` - API access token
- `BC_CLIENT_ID` - OAuth client ID
- `BC_B2B_API_TOKEN` - B2B Edition API token

### BigCommerce Setup:
1. Configure shipping zones in BigCommerce admin
2. Set up ShipperHQ integration for calculated rates
3. Configure product weights/dimensions
4. Enable B2B shipping methods (if using B2B Edition)

## Testing Plan

1. **Test Static Methods:**
   - Load B2B quotes page
   - Verify fallback methods appear

2. **Test Calculated Rates:**
   - Add products with weights
   - Enter complete shipping address
   - Verify ShipperHQ rates appear

3. **Test B2B Methods:**
   - Ensure B2B API token is configured
   - Check console logs for B2B method attempts

## Troubleshooting

### No Calculated Rates Showing:
1. Check product IDs are valid
2. Verify address is complete (especially postal code)
3. Check console logs for API errors
4. Ensure ShipperHQ is configured in BigCommerce

### B2B Methods Not Loading:
1. Verify BC_B2B_API_TOKEN is set
2. Check B2B Edition is enabled
3. Review console logs for specific endpoint errors
4. Contact BigCommerce support for B2B API access

### Performance Issues:
1. Implement caching for repeat calculations
2. Debounce address changes
3. Pre-fetch when possible

## Next Steps

1. **Immediate:** Test the current implementation with real products and addresses
2. **Short-term:** Add caching layer for frequently used addresses
3. **Long-term:** Implement saved shipping preferences per B2B customer