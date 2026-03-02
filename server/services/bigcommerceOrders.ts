import { getStoreHash, getAccessToken, getShippingAccessToken } from "./bigcommerce-config";

/**
 * Interface for BigCommerce Order from V2 API
 */
export interface BigCommerceOrder {
  id: number;
  customer_id: number;
  date_created: string;
  status: string;
  status_id: number;
  payment_method: string;
  payment_status: string;
  total_inc_tax: string;
  total_ex_tax: string;
  external_source?: string;
  // Add other fields as needed
}

/**
 * Fetches an order by its order number using the V2 API.
 * Order number in BigCommerce V2 is often the same as the ID, but this filters explicitly.
 */
export async function getOrderByNumber(orderNumber: string | number): Promise<BigCommerceOrder | null> {
  const storeHash = getStoreHash();
  const accessToken = getAccessToken();

  if (!storeHash || !accessToken) {
    throw new Error("BigCommerce API credentials not configured");
  }

  const response = await fetch(
    `https://api.bigcommerce.com/stores/${storeHash}/v2/orders?min_id=${orderNumber}&max_id=${orderNumber}`,
    {
      headers: {
        "X-Auth-Token": accessToken,
        Accept: "application/json",
      },
    }
  );

  if (!response.ok) {
    if (response.status === 404) return null;
    const errorText = await response.text();
    throw new Error(`Failed to fetch order by number ${orderNumber}: ${response.status} ${errorText}`);
  }

  const orders = await response.json();
  return Array.isArray(orders) && orders.length > 0 ? orders[0] : null;
}

/**
 * Fetches a single order by its ID using the V2 API.
 */
export async function getOrder(orderId: string | number): Promise<BigCommerceOrder> {
  const storeHash = getStoreHash();
  const accessToken = getAccessToken();

  if (!storeHash || !accessToken) {
    throw new Error("BigCommerce API credentials not configured");
  }

  const response = await fetch(
    `https://api.bigcommerce.com/stores/${storeHash}/v2/orders/${orderId}`,
    {
      headers: {
        "X-Auth-Token": accessToken,
        Accept: "application/json",
      },
    }
  );

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Failed to fetch order ${orderId}: ${response.status} ${errorText}`);
  }

  return await response.json();
}

/**
 * Updates an order's status and other fields using the V2 API.
 * Uses the shipping access token (BIGCOMMERCE_SHIPPING_ACCESS_TOKEN) as required for write operations.
 */
export async function updateOrderStatus(
  orderId: string | number,
  statusId: number,
  extra: Record<string, any> = {}
): Promise<BigCommerceOrder> {
  const storeHash = getStoreHash();
  const accessToken = getShippingAccessToken() || getAccessToken();

  if (!storeHash || !accessToken) {
    throw new Error("BigCommerce API credentials not configured");
  }

  const body = {
    status_id: statusId,
    ...extra,
  };

  const response = await fetch(
    `https://api.bigcommerce.com/stores/${storeHash}/v2/orders/${orderId}`,
    {
      method: "PUT",
      headers: {
        "X-Auth-Token": accessToken,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(body),
    }
  );

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Failed to update order ${orderId}: ${response.status} ${errorText}`);
  }

  return await response.json();
}
