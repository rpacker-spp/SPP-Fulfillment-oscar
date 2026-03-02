import { getStoreHash, getB2BAccessToken } from "./bigcommerce-config";

/**
 * Shared B2B Edition API base URL
 */
const B2B_API_BASE_URL = "https://api-b2b.bigcommerce.com/api/v3/io/ip";

/**
 * Generic B2B API fetch helper
 */
async function b2bFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const storeHash = getStoreHash();
  const accessToken = getB2BAccessToken();

  if (!storeHash || !accessToken) {
    throw new Error("BigCommerce B2B API credentials not configured (BIGCOMMERCE_V3_B2B_ACCESS_TOKEN or BIGCOMMERCE_STORE_HASH missing)");
  }

  const url = `${B2B_API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;
  
  const headers = {
    "X-Auth-Token": accessToken,
    "X-Store-Hash": storeHash,
    "Accept": "application/json",
    "Content-Type": "application/json",
    ...options.headers,
  };

  const response = await fetch(url, { ...options, headers });

  if (!response.ok) {
    const errorText = await response.text();
    console.error(`B2B API Error (${response.status}):`, errorText);
    throw new Error(`B2B API Error: ${response.statusText || response.status}`);
  }

  if (response.status === 204) {
    return {} as T;
  }

  return response.json();
}

/**
 * Types for B2B Invoices
 */
export interface B2BInvoice {
  id: number;
  invoiceNumber: string;
  orderNumber: string | number;
  externalOrderId?: string;
  customerId: string;
  customerName: string;
  // NOTE: invoiceDate does NOT exist at the top level in the B2B API response.
  // The invoice date is at details.header.orderDate (Unix timestamp).
  dueDate: number; // Unix timestamp — IS a top-level field
  originalBalance: {
    value: string | number; // API returns strings (e.g. "118.1400")
    code: string;
  };
  openBalance: {
    value: string | number; // API returns strings
    code: string;
  };
  status: number; // 0 = open, 1 = partial, 2 = paid
  details?: {
    header?: {
      orderDate?: number; // Unix timestamp — this is the actual invoice/order date
      costLines?: Array<{
        amount: { code: string; value: string };
        description: string;
      }>;
    };
  };
  createdAt?: string;
  updatedAt?: string;
}

export interface ListInvoicesParams {
  status?: number;
  customerId?: string | number;
  limit?: number;
  offset?: number;
  sortBy?: string;
  orderBy?: "asc" | "desc";
}

/**
 * List B2B Edition Invoices
 */
export async function listInvoices(params: ListInvoicesParams = {}): Promise<{ data: B2BInvoice[], meta: any }> {
  const queryParams = new URLSearchParams();
  if (params.status !== undefined) queryParams.append("status", params.status.toString());
  if (params.customerId !== undefined) queryParams.append("customerId", params.customerId.toString());
  if (params.limit !== undefined) queryParams.append("limit", params.limit.toString());
  if (params.offset !== undefined) queryParams.append("offset", params.offset.toString());
  if (params.sortBy) queryParams.append("sortBy", params.sortBy);
  if (params.orderBy) queryParams.append("orderBy", params.orderBy);

  const queryString = queryParams.toString();
  return b2bFetch(`/invoices${queryString ? `?${queryString}` : ""}`);
}

/**
 * Get a single B2B Edition Invoice
 */
export async function getInvoice(invoiceId: string | number): Promise<B2BInvoice> {
  return b2bFetch(`/invoices/${invoiceId}`);
}

/**
 * Create an offline payment for a B2B Company
 */
export interface CreateOfflinePaymentPayload {
  lineItems: Array<{
    invoiceId: number;
    amount: string | number;
  }>;
  currency: string;
  details: {
    memo: string;
  };
  customerId: string; // B2B Edition Company ID
  payerName: string;
  processingStatus: number; // 3 = Approved
}

export async function createOfflinePayment(payload: CreateOfflinePaymentPayload): Promise<any> {
  return b2bFetch("/payments/offline", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

/**
 * Send an invoice email via B2B Edition native endpoint
 */
export interface SendInvoiceMailParams {
  toEmail?: string;
  customBody?: string;
}

export async function sendInvoiceMail(invoiceId: string | number, params: SendInvoiceMailParams = {}): Promise<any> {
  return b2bFetch(`/invoices/${invoiceId}/send-mail`, {
    method: "POST",
    body: JSON.stringify(params),
  });
}

/**
 * Get payments for an invoice or company
 */
export async function getPayments(params: { invoiceId?: number; customerId?: string } = {}): Promise<{ data: any[] }> {
  const queryParams = new URLSearchParams();
  if (params.invoiceId) queryParams.append("invoiceId", params.invoiceId.toString());
  if (params.customerId) queryParams.append("customerId", params.customerId);
  
  const queryString = queryParams.toString();
  return b2bFetch(`/payments${queryString ? `?${queryString}` : ""}`);
}
