import { FredSyncSettings } from '@shared/schema';

/**
 * Custom error class that carries the parsed Fred API error body.
 * Callers can check `error.fredErrorBody` to surface raw error details to the user.
 */
export class FredApiError extends Error {
  readonly statusCode: number;
  readonly fredErrorBody: Record<string, any> | null;

  constructor(message: string, statusCode: number, errorBody: Record<string, any> | null = null) {
    super(message);
    this.name = 'FredApiError';
    this.statusCode = statusCode;
    this.fredErrorBody = errorBody;
  }
}

// Fred API configuration
interface FredApiConfig {
  apiKey: string;
  subscriptionKey?: string; // Ocp-Apim-Subscription-Key for Azure API Management
  apiUrl: string;
  environment: 'dev' | 'prod';
}

// Response types
interface FredAsyncResponse {
  responseId: string;
}

interface FredSyncResponse<T> {
  storeNumber?: string;
  lastUpdatedDate?: string;
  data?: T[];
}

interface FredErrorResponse {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
}

// Request options
interface FredRequestOptions {
  maxRetries?: number;
  pollInterval?: number; // milliseconds
  maxPollTime?: number; // maximum time to poll in milliseconds
}

export class FredApiClient {
  private config: FredApiConfig;
  private defaultOptions: FredRequestOptions = {
    maxRetries: 3,
    pollInterval: 30000, // 30 seconds
    maxPollTime: 120000, // 2 minutes
  };

  constructor(config: FredApiConfig) {
    this.config = config;
  }

  /**
   * Static factory method to create client from settings.
   * Resolves credentials from Replit Secrets using the active environment (dev/prod).
   *
   * Multi-env credential resolution order:
   *   dev  → FRED_API_KEY_DEV, FRED_SUBSCRIPTION_KEY_DEV, FRED_API_URL_DEV
   *   prod → FRED_API_KEY_LIVE, FRED_SUBSCRIPTION_KEY_LIVE, FRED_API_URL_LIVE
   *   fallback (both envs) → FRED_API_KEY, FRED_SUBSCRIPTION_KEY, FRED_API_URL
   *
   * Supports two authentication patterns:
   * 1. FRED_SUBSCRIPTION_KEY (Ocp-Apim-Subscription-Key) + FRED_API_KEY (FredApiKey) — both headers
   * 2. FRED_API_KEY only — used for both headers when no subscription key is provided
   *
   * Key values are NEVER logged. Only the masked API URL is printed.
   */
  static fromSettings(settings: FredSyncSettings): FredApiClient | null {
    const env = (settings.environment || 'dev') as 'dev' | 'prod';
    const suffix = env === 'prod' ? '_LIVE' : '_DEV';

    // Env-specific secret takes priority; generic secret (existing dev keys) is the fallback
    const subscriptionKey =
      process.env[`FRED_SUBSCRIPTION_KEY${suffix}`] || process.env.FRED_SUBSCRIPTION_KEY;
    const apiKey =
      process.env[`FRED_API_KEY${suffix}`] || process.env.FRED_API_KEY;
    const defaultApiUrl =
      env === 'prod'
        ? 'https://api.fred.com.au/integrations/v1.2'
        : 'https://api-qat.fred.com.au/apis/v1.2';

    const rawApiUrl =
      process.env[`FRED_API_URL${suffix}`] ||   // FRED_API_URL_LIVE or FRED_API_URL_DEV (primary)
      process.env.FRED_API_URL ||                // Generic FRED_API_URL fallback
      settings.fredApiUrl ||                     // DB-stored value fallback
      defaultApiUrl;                             // Per-env code default (last resort)

    // Normalise: add https:// if no protocol present, then strip any trailing slash
    const apiUrl = rawApiUrl
      .replace(/^(?!https?:\/\/)/, 'https://')
      .replace(/\/$/, '');

    if (!apiKey && !subscriptionKey) {
      console.error(
        `❌ Fred API [${env}]: No credentials found. ` +
        `Set FRED_API_KEY${suffix} in Replit Secrets (or the generic FRED_API_KEY as fallback).`
      );
      return null;
    }

    // Mask any secret embedded in the URL path before logging
    const maskedUrl = apiUrl.replace(/(\/secret\/)[^/]+/, '$1***');
    console.log(`🔐 Fred API [${env.toUpperCase()}]: ${maskedUrl}`);

    // Use the subscription key if available, otherwise fall back to apiKey for both headers
    const finalSubscriptionKey = subscriptionKey || apiKey;
    const finalApiKey = apiKey || subscriptionKey;

    return new FredApiClient({
      apiKey: finalApiKey!,
      subscriptionKey: finalSubscriptionKey || undefined,
      apiUrl,
      environment: env
    });
  }

  /**
   * Return the masked resolved API URL for display in the admin UI
   */
  getResolvedApiUrl(): string {
    return this.config.apiUrl.replace(/(\/secret\/)[^/]+/, '$1***');
  }

  /**
   * Make a synchronous API call (for endpoints that return data directly)
   */
  async makeRequest<T>(
    method: string,
    endpoint: string,
    body?: any,
    options?: FredRequestOptions
  ): Promise<T> {
    const url = `${this.config.apiUrl}${endpoint}`;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json; charset=utf-8',
      'Accept': 'application/json',
    };

    // Add both authentication headers
    if (this.config.subscriptionKey) {
      headers['Ocp-Apim-Subscription-Key'] = this.config.subscriptionKey;
    }
    if (this.config.apiKey) {
      headers['FredApiKey'] = this.config.apiKey;
    }

    const requestOptions: RequestInit = {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    };

    let lastError: Error | null = null;
    const maxRetries = options?.maxRetries || this.defaultOptions.maxRetries!;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const response = await fetch(url, requestOptions);
        
        if (!response.ok) {
          const errorText = await response.text().catch(() => '');
          let errorData: FredErrorResponse & { errors?: Record<string, string[]> } = {};
          try { errorData = JSON.parse(errorText); } catch {}
          console.error(`Fred API ${response.status} response body:`, errorText);

          // Build a detailed message including field-level validation errors if present
          let message = errorData.detail || errorData.title || response.statusText;
          if (errorData.errors && Object.keys(errorData.errors).length > 0) {
            const fieldErrors = Object.entries(errorData.errors)
              .map(([field, msgs]) => `${field}: ${msgs.join(', ')}`)
              .join('; ');
            message = `${errorData.title || 'Validation error'} — ${fieldErrors}`;
          }
          // Attach parsed body to error so callers can surface it (e.g. test endpoint fredErrorBody)
          const err = new FredApiError(
            `Fred API Error ${response.status}: ${message}`,
            response.status,
            Object.keys(errorData).length > 0 ? errorData : { raw: errorText }
          );

          // Client errors (4xx) are not retryable — throw immediately
          if (response.status >= 400 && response.status < 500) {
            throw err;
          }

          throw err;
        }

        return await response.json();
      } catch (error) {
        const err = error as Error;
        console.error(`Fred API request attempt ${attempt + 1} failed:`, err.message);

        // Client errors (4xx) are deterministic — don't retry
        if (err.message.match(/Fred API Error [45]\d\d/) && err.message.match(/Fred API Error 4/)) {
          throw err;
        }

        lastError = err;
        if (attempt < maxRetries) {
          // Exponential backoff for server/network errors
          await this.sleep(Math.min(1000 * Math.pow(2, attempt), 10000));
        }
      }
    }

    throw lastError || new Error('Fred API request failed');
  }

  /**
   * Make an asynchronous API call (returns responseId for polling)
   */
  async makeAsyncRequest<T>(
    endpoint: string,
    params?: Record<string, any>,
    options?: FredRequestOptions,
    onResponseId?: (responseId: string) => Promise<void>,
    initiateMethod: 'GET' | 'POST' = 'GET',
    postBody?: Record<string, any>
  ): Promise<FredSyncResponse<T>> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json; charset=utf-8',
    };
    if (this.config.subscriptionKey) {
      headers['Ocp-Apim-Subscription-Key'] = this.config.subscriptionKey;
    }
    if (this.config.apiKey) {
      headers['FredApiKey'] = this.config.apiKey;
    }

    let initiateUrl: string;
    let fetchInit: RequestInit;

    if (initiateMethod === 'POST') {
      // POST async: params go in the JSON body; no query string on initiation
      initiateUrl = `${this.config.apiUrl}${endpoint}`;
      fetchInit = {
        method: 'POST',
        headers,
        body: JSON.stringify(postBody ?? params ?? {}),
      };
    } else {
      // GET async: params go in the query string (existing behaviour)
      const queryParams = new URLSearchParams();
      if (params) {
        Object.entries(params).forEach(([key, value]) => {
          if (value !== undefined && value !== null) {
            queryParams.append(key, String(value));
          }
        });
      }
      const fullEndpoint = queryParams.toString()
        ? `${endpoint}?${queryParams.toString()}`
        : endpoint;
      initiateUrl = `${this.config.apiUrl}${fullEndpoint}`;
      fetchInit = { method: 'GET', headers };
    }

    const maxRetries = options?.maxRetries || this.defaultOptions.maxRetries!;
    let responseId: string | null = null;
    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const response = await fetch(initiateUrl, fetchInit);
        if (!response.ok) {
          const errorText = await response.text().catch(() => '');
          throw new Error(`Fred API Error ${response.status}: ${errorText || response.statusText}`);
        }
        const text = await response.text();
        // Try parsing as JSON first, fall back to plain text responseId
        try {
          const json = JSON.parse(text);
          responseId = json.responseId || text.trim();
        } catch {
          responseId = text.trim();
        }
        break;
      } catch (error) {
        lastError = error as Error;
        console.error(`Fred async initiate attempt ${attempt + 1} failed:`, error);
        if (attempt < maxRetries) {
          await this.sleep(Math.min(1000 * Math.pow(2, attempt), 10000));
        }
      }
    }

    if (!responseId) {
      throw lastError || new Error('No responseId received from Fred API async request');
    }

    console.log(`🔑 Fred async responseId: ${responseId}`);

    // Step 1.5: Persist the responseId before polling (allows resume after restart)
    if (onResponseId) {
      await onResponseId(responseId);
    }

    // Step 2: Poll for results
    return await this.pollForResponse<T>(
      responseId,
      endpoint.replace('-async', '-response'),
      options
    );
  }

  /**
   * Poll for async response using responseId (public, for resuming after restart)
   */
  async pollForResponseById<T>(
    responseId: string,
    endpoint: string,
    options?: FredRequestOptions
  ): Promise<FredSyncResponse<T>> {
    const responseEndpoint = endpoint.replace('-async', '-response');
    return this.pollForResponse<T>(responseId, responseEndpoint, options);
  }

  /**
   * Poll for async response using responseId
   */
  private async pollForResponse<T>(
    responseId: string,
    responseEndpoint: string,
    options?: FredRequestOptions
  ): Promise<FredSyncResponse<T>> {
    const pollInterval = options?.pollInterval || this.defaultOptions.pollInterval!;
    const maxPollTime = options?.maxPollTime || this.defaultOptions.maxPollTime!;
    const startTime = Date.now();

    while (Date.now() - startTime < maxPollTime) {
      try {
        const headers: Record<string, string> = {};
        
        // Add both authentication headers
        if (this.config.subscriptionKey) {
          headers['Ocp-Apim-Subscription-Key'] = this.config.subscriptionKey;
        }
        if (this.config.apiKey) {
          headers['FredApiKey'] = this.config.apiKey;
        }

        const response = await fetch(
          `${this.config.apiUrl}${responseEndpoint}?responseId=${responseId}`,
          { headers }
        );

        // 202 means still processing
        if (response.status === 202) {
          await this.sleep(pollInterval);
          continue;
        }

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({})) as FredErrorResponse;
          throw new Error(
            `Fred API polling error ${response.status}: ${errorData.detail || response.statusText}`
          );
        }

        return await response.json();
      } catch (error) {
        console.error('Error polling for Fred API response:', error);
        throw error;
      }
    }

    throw new Error(`Fred API polling timeout after ${maxPollTime}ms for responseId: ${responseId}`);
  }

  /**
   * Specific API methods
   */

  // Items
  async getItemsAsync(params?: {
    itemId?: number;
    lastUpdated?: string;
  }, options?: FredRequestOptions, onResponseId?: (responseId: string) => Promise<void>): Promise<FredSyncResponse<any>> {
    return this.makeAsyncRequest('/fred-office/items-async', params, options, onResponseId);
  }

  // Stock by HQ ID - uses items endpoint which includes stock fields
  // (stock, quantityCommitted, quantityOnOrder, reorderPoint, restockLevel)
  async getStockByHqIdAsync(params?: {
    lastUpdated?: string;
  }): Promise<FredSyncResponse<any>> {
    return this.makeAsyncRequest('/fred-office/items-async', params);
  }

  // Price, Stock and Promotions — lightweight REST endpoint (no async polling).
  // Path is /Products/ProductInventoryPricing relative to the v1.2 base URL.
  // Supports sohModifiedDateTimeUTC delta filter (per OpenAPI spec).
  // Returns flat ProductInventoryPricing records.
  // NOTE: Returns 404 on LIVE — use getPriceStockAsync instead.
  async getProductInventoryPricing(params?: {
    sohModifiedDateTimeUTC?: string;
  }): Promise<any[]> {
    const queryParams = new URLSearchParams();
    if (params?.sohModifiedDateTimeUTC) {
      queryParams.append('sohModifiedDateTimeUTC', params.sohModifiedDateTimeUTC);
    }
    const endpoint = queryParams.toString()
      ? `/Products/ProductInventoryPricing?${queryParams.toString()}`
      : '/Products/ProductInventoryPricing';
    const result = await this.makeRequest<any>('GET', endpoint);
    // OpenAPI spec: response is { StoreNumber, Products: [...] } (TPI.Integration.Api.Models.ProductSubset)
    // Also handle plain array or { data: [...] } for forward compatibility
    if (Array.isArray(result)) return result;
    if (result && Array.isArray(result.Products)) return result.Products;
    if (result && Array.isArray(result.data)) return result.data;
    return [];
  }

  // Price, Stock and Promotions — LIVE async endpoint.
  // Initiates: POST /fred-office/items/get-price-stock-async (body: { lastUpdated? })
  // Polls:     GET  /fred-office/items/get-price-stock-response?responseId=
  // Logs a raw sample on first response so field names are visible.
  async getPriceStockAsync(params?: {
    lastUpdated?: string;
  }, options?: FredRequestOptions): Promise<FredSyncResponse<any>> {
    const body: Record<string, any> = {};
    if (params?.lastUpdated) {
      body.lastUpdated = params.lastUpdated;
    }
    const result = await this.makeAsyncRequest<any>(
      '/fred-office/items/get-price-stock-async',
      undefined,
      options,
      undefined,
      'POST',
      body
    );
    // Log a raw sample so field names are visible on first run
    const items = result.data ?? [];
    if (items.length > 0) {
      console.log(`📋 [getPriceStockAsync] Raw sample (first item keys): ${JSON.stringify(Object.keys(items[0]))}`);
      console.log(`📋 [getPriceStockAsync] Raw sample (first 3 items): ${JSON.stringify(items.slice(0, 3))}`);
    }
    return result;
  }

  // Supplier Items — async endpoint for reorder codes per item/supplier.
  // Path from OpenAPI spec: /fred-office/suppliers/items-async
  // Response: { data: [{ itemId, appCatHqId, itemName, supplierItems: [{ reorderNumber, supplierId, isPrimarySupplier, ... }] }] }
  async getSupplierItemsAsync(params?: {
    lastUpdated?: string;
  }): Promise<FredSyncResponse<any>> {
    return this.makeAsyncRequest('/fred-office/suppliers/items-async', params);
  }

  // Suppliers
  async getSuppliersAsync(params?: {
    supplierId?: number;
    lastUpdated?: string;
  }): Promise<FredSyncResponse<any>> {
    return this.makeAsyncRequest('/fred-office/suppliers-async', params);
  }

  // Invoices Received
  async getInvoicesReceivedAsync(params?: {
    fromDate?: string;
    toDate?: string;
    lastUpdated?: string;
  }): Promise<FredSyncResponse<any>> {
    return this.makeAsyncRequest('/fred-office/invoicesReceived-async', params);
  }

  // Purchase Orders
  async getPurchaseOrdersAsync(params?: {
    purchaseOrderId?: number;
    lastUpdated?: string;
  }): Promise<FredSyncResponse<any>> {
    return this.makeAsyncRequest('/fred-office/purchaseorders-async', params);
  }

  // Department/Category Hierarchy
  async getDepartmentCategoryHierarchyAsync(): Promise<FredSyncResponse<any>> {
    return this.makeAsyncRequest('/fred-office/departments-async');
  }

  // Departments - flattens the nested response structure
  // API returns { data: [{ departments: [...] }] }, we flatten to { data: [...departments] }
  async getDepartmentsAsync(params?: {
    lastUpdated?: string;
  }): Promise<FredSyncResponse<any>> {
    const response = await this.makeAsyncRequest<any>('/fred-office/departments-async', params);
    const departments: any[] = [];
    if (response.data && Array.isArray(response.data)) {
      for (const wrapper of response.data) {
        if (wrapper.departments && Array.isArray(wrapper.departments)) {
          departments.push(...wrapper.departments);
        } else if (wrapper.departmentId) {
          departments.push(wrapper);
        }
      }
    }
    return {
      storeNumber: response.storeNumber,
      lastUpdatedDate: response.lastUpdatedDate,
      data: departments
    };
  }

  // Categories - extracted from departments response
  // The departments endpoint returns categories nested under each department
  async getCategoriesAsync(params?: {
    lastUpdated?: string;
  }): Promise<FredSyncResponse<any>> {
    const response = await this.makeAsyncRequest<any>('/fred-office/departments-async', params);
    const categories: any[] = [];
    if (response.data && Array.isArray(response.data)) {
      for (const wrapper of response.data) {
        const departments = wrapper.departments || [wrapper];
        for (const dept of departments) {
          if (dept.categories && Array.isArray(dept.categories)) {
            for (const cat of dept.categories) {
              categories.push({
                ...cat,
                departmentId: dept.departmentId
              });
            }
          }
        }
      }
    }
    return {
      storeNumber: response.storeNumber,
      lastUpdatedDate: response.lastUpdatedDate,
      data: categories
    };
  }

  // Rebates
  async getRebatesAsync(params?: {
    lastUpdated?: string;
  }): Promise<FredSyncResponse<any>> {
    return this.makeAsyncRequest('/fred-office/itemrebates-async', params);
  }

  // Tenders
  async getTendersAsync(): Promise<FredSyncResponse<any>> {
    return this.makeAsyncRequest('/fred-office/tenders-async');
  }

  /**
   * Create a POS Sale (synchronous endpoint)
   * Returns { statusCode, data } so callers can log the HTTP status alongside the response body.
   */
  async createPosSale(saleData: {
    referenceNumber?: string;
    comment?: string;
    lines: Array<{
      hqId?: number;
      barcode?: string;
      qty: number;
      price: number;
      tax: number;
      scriptNumber?: number;
    }>;
    tenders: Array<{
      tender: string;
      value: number;
    }>;
  }): Promise<{ statusCode: number; data: any }> {
    return this.makeRequestWithStatus(
      'POST',
      '/fred-office/sales/ecommerce/possale',
      saleData
    );
  }

  /**
   * Like makeRequest but also returns the HTTP status code alongside the parsed body.
   * Used for endpoints where the status code is meaningful to log (e.g. POS Sale, Reverse).
   */
  async makeRequestWithStatus<T>(
    method: string,
    endpoint: string,
    body?: any,
    options?: FredRequestOptions
  ): Promise<{ statusCode: number; data: T }> {
    const url = `${this.config.apiUrl}${endpoint}`;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json; charset=utf-8',
      'Accept': 'application/json',
    };
    if (this.config.subscriptionKey) headers['Ocp-Apim-Subscription-Key'] = this.config.subscriptionKey;
    if (this.config.apiKey) headers['FredApiKey'] = this.config.apiKey;

    const requestOptions: RequestInit = {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    };

    const httpResponse = await fetch(url, requestOptions);
    const statusCode = httpResponse.status;

    if (!httpResponse.ok) {
      const errorText = await httpResponse.text().catch(() => '');
      let errorData: FredErrorResponse & { errors?: Record<string, string[]> } = {};
      try { errorData = JSON.parse(errorText); } catch {}
      console.error(`Fred API ${statusCode} response body:`, errorText);
      let message = errorData.detail || errorData.title || httpResponse.statusText;
      if (errorData.errors && Object.keys(errorData.errors).length > 0) {
        const fieldErrors = Object.entries(errorData.errors)
          .map(([field, msgs]) => `${field}: ${msgs.join(', ')}`)
          .join('; ');
        message = `${errorData.title || 'Validation error'} — ${fieldErrors}`;
      }
      throw new FredApiError(
        `Fred API Error ${statusCode}: ${message}`,
        statusCode,
        Object.keys(errorData).length > 0 ? errorData : { raw: errorText }
      );
    }

    const data = await httpResponse.json();
    return { statusCode, data };
  }

  /**
   * Reverse a POS Sale (synchronous endpoint)
   */
  async reversePosSale(reverseData: {
    transactionNumber: number;
    referenceNumber?: string;
    comment?: string;
  }): Promise<any> {
    return this.makeRequest(
      'POST',
      '/fred-office/sales/ecommerce/reverse',
      reverseData
    );
  }

  /**
   * Create a POS Order (synchronous endpoint)
   */
  async createPosOrder(orderData: {
    referenceNumber: string;
    loyaltyCardNumber?: string;
    comment?: string;
    lines: Array<{
      hqId?: number;
      barcode?: string;
      qty: number;
      price: number;
      scriptNumber?: number;
    }>;
  }): Promise<any> {
    return this.makeRequest(
      'POST',
      '/fred-office/sales/ecommerce/posorder',
      orderData
    );
  }

  /**
   * Health check — fires the initiation step only (no polling).
   * Throws on failure (including auth errors) so callers can surface the reason.
   * Returns true on success.
   */
  async healthCheck(): Promise<boolean> {
    const responseId = await this.pingAsync('/fred-office/tenders-async');
    console.log(`✅ Fred API health check passed (responseId: ${responseId})`);
    return true;
  }

  /**
   * One-shot connectivity ping: initiates an async request and returns the responseId.
   * Does NOT poll for the result.
   * - 4xx responses (auth errors, bad request, etc.) fail immediately — no retry.
   * - 5xx / network errors retry up to 3 times with exponential back-off (cap 5 s).
   */
  private async pingAsync(endpoint: string): Promise<string> {
    const url = `${this.config.apiUrl}${endpoint}`;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json; charset=utf-8',
    };
    if (this.config.subscriptionKey) {
      headers['Ocp-Apim-Subscription-Key'] = this.config.subscriptionKey;
    }
    if (this.config.apiKey) {
      headers['FredApiKey'] = this.config.apiKey;
    }

    const maxRetries = 3;
    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const response = await fetch(url, { method: 'GET', headers });
        if (!response.ok) {
          const errorText = await response.text().catch(() => '');
          const err = new FredApiError(
            `Fred API Error ${response.status}: ${errorText || response.statusText}`,
            response.status
          );
          // 4xx = client error (bad credentials, not found, etc.) — don't retry
          if (response.status >= 400 && response.status < 500) {
            throw err;
          }
          throw err; // 5xx falls through to retry logic below
        }
        const text = await response.text();
        let responseId: string;
        try {
          const json = JSON.parse(text);
          responseId = json.responseId || text.trim();
        } catch {
          responseId = text.trim();
        }
        if (!responseId) throw new Error('Empty responseId received from Fred API');
        return responseId;
      } catch (error) {
        lastError = error as Error;
        // Don't retry client errors (4xx)
        const isFredError = error instanceof FredApiError;
        if (isFredError && (error as FredApiError).statusCode >= 400 && (error as FredApiError).statusCode < 500) {
          throw error;
        }
        if (attempt < maxRetries) {
          await this.sleep(Math.min(1000 * Math.pow(2, attempt), 5000));
        }
      }
    }
    throw lastError || new Error('No responseId received from Fred API');
  }

  /**
   * Helper method to sleep for a given duration
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Format date for Fred API (RFC3339)
   */
  static formatDate(date: Date): string {
    return date.toISOString();
  }

  /**
   * Parse Fred date string
   */
  static parseDate(dateStr: string): Date {
    return new Date(dateStr);
  }
}

// Export helper types for Fred API responses
// Fred API returns nested PascalCase (new format) or flat camelCase (legacy format)
export interface FredItem {
  // Legacy flat format
  itemId?: number;
  appCatHqId?: number;
  code?: string;
  name?: string;
  barcode?: string;
  price?: number;
  cost?: number;
  rrp?: number;
  salePrice?: number;
  stock?: number;
  taxType?: string;
  inActive?: boolean;
  doNotOrder?: boolean;
  reorderPoint?: number;
  restockLevel?: number;
  quantityCommitted?: number;
  quantityOnOrder?: number;
  primarySupplierId?: number;
  createdDate?: string;
  modifiedDate?: string;

  // New nested PascalCase format (from /v1.2/Products and items-async)
  ItemId?: string;
  Description?: string;
  Status?: string;
  UOM?: string;
  PackSize?: number;
  CreatedDateTime?: string;
  ModifiedDateTime?: string;
  Inventory?: {
    SOHQuantity?: number;
    ModifiedDateTime?: string;
  };
  Prices?: {
    RecommendedRetailPrice?: number;
    RetailPriceExGST?: number;
    RetailPrice?: number;
    RetailPriceUoM?: string;
    Cost?: number;
    AverageCost?: number;
  };
  Extension?: {
    Brand?: string;
    Type?: string;
    ProductSubType?: string;
  };
  Vendors?: Array<{
    IsPrimaryVendor?: boolean;
    Id?: number;
    Code?: string;
    Name?: string;
    ExternalItemId?: string;
    ModifiedDateTime?: string;
  }>;
  Barcodes?: Array<{
    Barcode?: string;
    BarcodeSetupId?: string;
    Active?: string;
    ModifiedDateTime?: string;
  }>;
  supplierItems?: Array<{
    supplierId: number;
    reorderNumber: string;
    packQuantity: number;
    minimumOrder: number;
  }>;
  isScript?: boolean;
  scriptNumber?: number;
}

export interface FredSupplier {
  supplierId: number;
  name: string;
  code?: string;
  abn?: string;
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  state?: string;
  postCode?: string;
  email?: string;
  phoneNumber?: string;
  faxNumber?: string;
  applyTax?: boolean;
  isManufacturer?: boolean;
  isTransfer?: boolean;
  inActive?: boolean;
  isGatewaySupported?: boolean;
  minimumOrderAmount?: number;
  remarks?: string;
  createdDate?: string;
  modifiedDate?: string;
}

export interface FredStockLevel {
  appCatHqId?: number;
  stock?: number;
  SOHQuantity?: number;
  Inventory?: {
    SOHQuantity?: number;
    ModifiedDateTime?: string;
  };
  createdDate?: string;
  modifiedDate?: string;
}

export interface FredInvoiceReceived {
  invoiceId: number;
  invoiceNumber?: string;
  supplierId?: number;
  supplierName?: string;
  invoiceDate?: string;
  receivedDate?: string;
  totalAmount?: number;
  totalTax?: number;
  status?: string;
  lineItems?: Array<{
    itemId: number;
    barcode?: string;
    description?: string;
    quantityOrdered: number;
    quantityReceived: number;
    unitCost: number;
    totalCost: number;
    tax: number;
  }>;
}