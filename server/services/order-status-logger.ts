import { storage } from "../storage";
import type { InsertOrderStatusChange } from "@shared/schema";

export type StatusChangeSource = 'webhook' | 'background_sync' | 'manual' | 'api';

export interface StatusChangeMetadata {
  webhookEventId?: number;
  userId?: string;
  userName?: string;
  bigcommerceModifiedAt?: string;
  syncVersion?: number;
  notes?: string;
}

export async function logOrderStatusChange(
  orderId: string,
  previousStatus: string | null | undefined,
  newStatus: string,
  source: StatusChangeSource,
  metadata?: StatusChangeMetadata
): Promise<void> {
  if (!orderId || !newStatus) {
    console.warn('⚠️ Cannot log status change: missing orderId or newStatus');
    return;
  }

  const normalizedPrevStatus = previousStatus?.trim() || null;
  const normalizedNewStatus = newStatus.trim();

  if (normalizedPrevStatus === normalizedNewStatus) {
    return;
  }

  try {
    const change: InsertOrderStatusChange = {
      orderId,
      previousStatus: normalizedPrevStatus,
      newStatus: normalizedNewStatus,
      source,
      metadata: metadata || null
    };

    await storage.createOrderStatusChange(change);
    
    console.log(`📝 Status change logged for order ${orderId}: "${normalizedPrevStatus || 'null'}" → "${normalizedNewStatus}" (source: ${source})`);
  } catch (error) {
    console.error(`❌ Failed to log status change for order ${orderId}:`, error);
  }
}

export async function logOrderStatusChangeWithOrderLookup(
  orderId: string,
  newStatus: string,
  source: StatusChangeSource,
  metadata?: StatusChangeMetadata
): Promise<void> {
  try {
    const existingOrder = await storage.getOrderByBigCommerceId(orderId);
    const previousStatus = existingOrder?.orderStatus || null;
    
    await logOrderStatusChange(orderId, previousStatus, newStatus, source, metadata);
  } catch (error) {
    console.error(`❌ Failed to log status change with order lookup for ${orderId}:`, error);
    await logOrderStatusChange(orderId, null, newStatus, source, metadata);
  }
}

export async function getOrderStatusHistory(orderId: string, limit: number = 50) {
  return storage.getOrderStatusChanges(orderId, limit);
}

export async function getRecentStatusChanges(limit: number = 100) {
  return storage.getRecentOrderStatusChanges(limit);
}
