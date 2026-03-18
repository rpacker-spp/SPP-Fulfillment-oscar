/**
 * Shared BigCommerce configuration utilities
 * Centralizes the logic for extracting store hash from various environment variables
 */

/**
 * Gets the BigCommerce store hash from environment variables.
 * Tries multiple sources in order of preference:
 * 1. BIGCOMMERCE_STORE_HASH (explicit)
 * 2. BC_STORE_HASH (legacy)
 * 3. Extracted from BIGCOMMERCE_API_PATH (e.g., https://api.bigcommerce.com/stores/abc123/v3/)
 * 
 * @returns The store hash or empty string if not found
 */
export function getStoreHash(): string {
  // Try explicit store hash first
  if (process.env.BIGCOMMERCE_STORE_HASH) {
    return process.env.BIGCOMMERCE_STORE_HASH;
  }
  
  // Try legacy BC_STORE_HASH
  if (process.env.BC_STORE_HASH) {
    return process.env.BC_STORE_HASH;
  }
  
  // Try to extract from BIGCOMMERCE_API_PATH
  // Format: https://api.bigcommerce.com/stores/{storeHash}/v3/
  const apiPath = process.env.BIGCOMMERCE_API_PATH;
  if (apiPath) {
    const match = apiPath.match(/\/stores\/([^/]+)\//);
    if (match && match[1]) {
      return match[1];
    }
  }
  
  return '';
}

/**
 * Gets the BigCommerce access token from environment variables.
 * Tries multiple sources in order of preference:
 * 1. BIGCOMMERCE_ACCESS_TOKEN (explicit)
 * 2. BIGCOMMERCE_V3_B2B_ACCESS_TOKEN (B2B unified token)
 * 
 * @returns The access token or empty string if not found
 */
export function getAccessToken(): string {
  return process.env.BIGCOMMERCE_ACCESS_TOKEN || 
         process.env.BIGCOMMERCE_V3_B2B_ACCESS_TOKEN || 
         '';
}

/**
 * Gets the B2B Edition access token (BIGCOMMERCE_V3_B2B_ACCESS_TOKEN).
 * This is the dedicated token for the B2B Edition Management API at api-b2b.bigcommerce.com.
 * @returns The B2B access token or empty string if not configured
 */
export function getB2BAccessToken(): string {
  return process.env.BIGCOMMERCE_V3_B2B_ACCESS_TOKEN || '';
}

/**
 * Gets the shipping/fulfillment access token (BIGCOMMERCE_SHIPPING_ACCESS_TOKEN).
 * Suitable for read-only order/shipping-address fetches.
 * Do NOT use this token for order status writes (PUT /v2/orders) — it lacks write scope
 * and returns 403. Use BIGCOMMERCE_ACCESS_TOKEN for all write operations.
 * @returns The shipping access token or empty string if not configured
 */
export function getShippingAccessToken(): string {
  return process.env.BIGCOMMERCE_SHIPPING_ACCESS_TOKEN || '';
}

/**
 * Validates that BigCommerce API credentials are configured
 * @returns Object with validation result and missing fields
 */
export function validateBigCommerceCredentials(): { 
  isValid: boolean; 
  storeHash: string; 
  accessToken: string; 
  missingFields: string[] 
} {
  const storeHash = getStoreHash();
  const accessToken = getAccessToken();
  const missingFields: string[] = [];
  
  if (!storeHash) {
    missingFields.push('BIGCOMMERCE_STORE_HASH or BIGCOMMERCE_API_PATH');
  }
  if (!accessToken) {
    missingFields.push('BIGCOMMERCE_ACCESS_TOKEN');
  }
  
  return {
    isValid: missingFields.length === 0,
    storeHash,
    accessToken,
    missingFields
  };
}
