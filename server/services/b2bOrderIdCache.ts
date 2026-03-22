import { listInvoices } from "./bigcommerceB2BInvoices";

interface B2BOrderIdCache {
  data: string[];
  timestamp: number;
  readonly TTL: number;
}

const cache: B2BOrderIdCache = {
  data: [],
  timestamp: 0,
  TTL: 5 * 60 * 1000,
};

export async function getB2BOrderIds(): Promise<string[]> {
  const now = Date.now();
  if (cache.timestamp && now - cache.timestamp < cache.TTL) {
    return cache.data;
  }

  let allOrderIds: number[] = [];
  let offset = 0;
  const limit = 250;
  let hasMore = true;

  while (hasMore) {
    const result = await listInvoices({ limit, offset });
    const invoices = result.data || [];
    if (invoices.length === 0) break;

    const ids = invoices.map((inv: { orderNumber: string | number }) => parseInt(String(inv.orderNumber))).filter((id: number) => !isNaN(id));
    allOrderIds = [...allOrderIds, ...ids];

    if (invoices.length < limit) {
      hasMore = false;
    } else {
      offset += limit;
    }
  }

  const uniqueOrderIds = Array.from(new Set(allOrderIds)).map(String);
  cache.data = uniqueOrderIds;
  cache.timestamp = now;

  return uniqueOrderIds;
}

export function invalidateB2BOrderIdCache(): void {
  cache.timestamp = 0;
}
