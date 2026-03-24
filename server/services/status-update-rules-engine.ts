import { storage } from '../storage';
import type { StatusUpdateRule } from '@shared/schema';

// Tracks webhook order+rule combinations currently being processed to prevent
// duplicate updates when BigCommerce fires multiple webhook events for the same order
const processingWebhookOrders = new Set<string>();

// Recorded at module load (i.e. service startup / deployment).
// Failures logged before this time are pre-deployment and are excluded from the
// consecutive-failure cap so that orders blocked by a pre-fix bug are retried
// immediately on the first evaluation cycle after deployment.
const SERVICE_START_TIME = new Date();

const BC_STATUS_MAP: Record<string, number> = {
  'Incomplete': 0,
  'Pending': 1,
  'Shipped': 2,
  'Partially Shipped': 3,
  'Refunded': 4,
  'Cancelled': 5,
  'Declined': 6,
  'Awaiting Payment': 7,
  'Awaiting Pickup': 8,
  'Awaiting Shipment': 9,
  'Pending Dispatch': 9,
  'Completed': 10,
  'External Delivery Complete': 10,
  'Awaiting Fulfillment': 11,
  'Order Confirmed': 11,
  'Manual Verification Required': 12,
  'Disputed': 13,
  'Partially Refunded': 14,
};

function getSydneyOffsetHours(date?: Date): number {
  const d = date ? new Date(date) : new Date();
  try {
    const parts = new Intl.DateTimeFormat('en', {
      timeZone: 'Australia/Sydney',
      timeZoneName: 'shortOffset',
    }).formatToParts(d);
    const tzPart = parts.find((p) => p.type === 'timeZoneName');
    if (tzPart?.value) {
      const match = tzPart.value.match(/GMT([+-])(\d+)/);
      if (match) {
        const sign = match[1] === '+' ? 1 : -1;
        return sign * parseInt(match[2], 10);
      }
    }
  } catch {
    // fall through to default
  }
  // Fallback: AEDT (UTC+11) Oct–Apr, AEST (UTC+10) Apr–Oct
  const month = d.getUTCMonth() + 1;
  return month >= 4 && month <= 9 ? 10 : 11;
}

function getAESTDate(date?: Date): Date {
  const d = date ? new Date(date) : new Date();
  const utcMs = d.getTime() + d.getTimezoneOffset() * 60000;
  return new Date(utcMs + getSydneyOffsetHours(d) * 3600000);
}

function getAESTDayOfWeek(date: Date): string {
  const aest = getAESTDate(date);
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return days[aest.getDay()];
}

function addBusinessDays(startDate: Date, businessDays: number): Date {
  const aest = getAESTDate(startDate);
  const result = new Date(aest);

  const startDay = result.getDay();
  if (startDay === 6) result.setDate(result.getDate() + 2);
  else if (startDay === 0) result.setDate(result.getDate() + 1);

  let remaining = businessDays;
  while (remaining > 0) {
    result.setDate(result.getDate() + 1);
    const dayOfWeek = result.getDay();
    if (dayOfWeek !== 0 && dayOfWeek !== 6) {
      remaining--;
    }
  }
  return result;
}

function getTargetTriggerTime(orderCreatedAt: Date, businessDayDelay: number, triggerHour: number): Date {
  const targetDay = addBusinessDays(orderCreatedAt, businessDayDelay);
  targetDay.setHours(triggerHour, 0, 0, 0);
  return targetDay;
}

function isCurrentlyPastTriggerTime(orderCreatedAt: Date, businessDayDelay: number, triggerHour: number): boolean {
  const now = getAESTDate();
  const target = getTargetTriggerTime(orderCreatedAt, businessDayDelay, triggerHour);
  return now >= target;
}

async function fetchOrderShippingAddresses(orderId: string, storeHash: string, accessToken: string): Promise<any[]> {
  try {
    const response = await fetch(
      `https://api.bigcommerce.com/stores/${storeHash}/v2/orders/${orderId}/shipping_addresses`,
      {
        headers: {
          'X-Auth-Token': accessToken,
          'Accept': 'application/json'
        }
      }
    );

    if (!response.ok) return [];

    const addresses = await response.json();
    return Array.isArray(addresses) ? addresses : [];
  } catch {
    return [];
  }
}

async function fetchOrderFromBigCommerce(orderId: string): Promise<any> {
  const storeHash = process.env.BIGCOMMERCE_STORE_HASH;
  const accessToken = process.env.BIGCOMMERCE_ACCESS_TOKEN ||
                      process.env.BC_ACCESS_TOKEN ||
                      process.env.BIGCOMMERCE_SHIPPING_ACCESS_TOKEN || '';

  if (!storeHash || !accessToken) {
    throw new Error('BigCommerce credentials not configured');
  }

  const response = await fetch(
    `https://api.bigcommerce.com/stores/${storeHash}/v2/orders/${orderId}`,
    {
      headers: {
        'X-Auth-Token': accessToken,
        'Accept': 'application/json'
      }
    }
  );

  if (!response.ok) {
    throw new Error(`BigCommerce API error: ${response.status} ${response.statusText}`);
  }

  return response.json();
}

async function updateBigCommerceOrderStatus(orderId: string, statusId: number): Promise<boolean> {
  const storeHash = process.env.BIGCOMMERCE_STORE_HASH;
  // Use the main access token first for write operations — the shipping token
  // only has read/shipping scope and returns 403 on order status updates.
  const accessToken = process.env.BIGCOMMERCE_ACCESS_TOKEN ||
                      process.env.BC_ACCESS_TOKEN ||
                      process.env.BIGCOMMERCE_SHIPPING_ACCESS_TOKEN || '';

  if (!storeHash || !accessToken) {
    throw new Error('BigCommerce credentials not configured');
  }

  const response = await fetch(
    `https://api.bigcommerce.com/stores/${storeHash}/v2/orders/${orderId}`,
    {
      method: 'PUT',
      headers: {
        'X-Auth-Token': accessToken,
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({ status_id: statusId })
    }
  );

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Failed to update order ${orderId} status: ${response.status} - ${errorText}`);
  }

  return true;
}

async function hasOrderPreviouslyHadStatus(orderId: string, statuses: string[]): Promise<boolean> {
  const statusChanges = await storage.getOrderStatusChanges(orderId, 100);
  const lowerStatuses = statuses.map(s => s.toLowerCase());
  return statusChanges.some(change =>
    (change.previousStatus && lowerStatuses.includes(change.previousStatus.toLowerCase())) ||
    (change.newStatus && lowerStatuses.includes(change.newStatus.toLowerCase()))
  );
}

function shouldRuleApplyToOrder(rule: StatusUpdateRule, order: any): { applies: boolean; reason: string } {
  const conditions = rule.conditions as any;

  const expectedStatusId = BC_STATUS_MAP[rule.sourceStatus];
  const orderStatusId = order.status_id;
  if (expectedStatusId !== undefined) {
    if (orderStatusId !== expectedStatusId) {
      return { applies: false, reason: `Order status_id ${orderStatusId} doesn't match required "${rule.sourceStatus}" (id=${expectedStatusId})` };
    }
  } else {
    if (order.status?.toLowerCase() !== rule.sourceStatus.toLowerCase()) {
      return { applies: false, reason: `Order status "${order.status}" doesn't match required "${rule.sourceStatus}"` };
    }
  }

  if (conditions.shippingMethodContains) {
    const shippingMethod = order.shipping_method || order.shippingMethod || '';
    if (!shippingMethod.toLowerCase().includes(conditions.shippingMethodContains.toLowerCase())) {
      return { applies: false, reason: `Shipping method "${shippingMethod}" doesn't contain "${conditions.shippingMethodContains}"` };
    }
  }

  if (conditions.shippingMethodNotContains) {
    const shippingMethod = order.shipping_method || order.shippingMethod || '';
    if (shippingMethod.toLowerCase().includes(conditions.shippingMethodNotContains.toLowerCase())) {
      return { applies: false, reason: `Shipping method "${shippingMethod}" contains excluded "${conditions.shippingMethodNotContains}"` };
    }
  }

  if (conditions.paymentMethod) {
    const paymentMethod = order.payment_method || order.paymentMethod || '';
    const paymentMethodLower = paymentMethod.toLowerCase();
    const conditionValues = Array.isArray(conditions.paymentMethod)
      ? conditions.paymentMethod
      : [conditions.paymentMethod];
    const matches = conditionValues.some((pm: string) =>
      paymentMethodLower === pm.toLowerCase() || paymentMethodLower.includes(pm.toLowerCase())
    );
    if (!matches) {
      return { applies: false, reason: `Payment method "${paymentMethod}" doesn't match any of [${conditionValues.join(', ')}]` };
    }
  }

  if (conditions.excludeStatuses && conditions.excludeStatuses.length > 0) {
    const currentStatus = order.status || '';
    const currentSid = order.status_id;
    const isExcluded = conditions.excludeStatuses.some((s: string) => {
      const excludeId = BC_STATUS_MAP[s];
      if (excludeId !== undefined && currentSid !== undefined) {
        return currentSid === excludeId;
      }
      return s.toLowerCase() === currentStatus.toLowerCase();
    });
    if (isExcluded) {
      return { applies: false, reason: `Order status "${currentStatus}" (id=${currentSid}) is in exclusion list` };
    }
  }

  return { applies: true, reason: 'All conditions met' };
}

export async function evaluateScheduledRules(): Promise<void> {
  try {
    const rules = await storage.getStatusUpdateRules();
    const enabledRules = rules.filter(r => r.enabled && (r.triggerType === 'scheduled' || r.triggerType === 'both'));

    if (enabledRules.length === 0) return;

    const nowAEST = getAESTDate();
    console.log(`📋 [Status Rules] Evaluating ${enabledRules.length} scheduled rules at ${nowAEST.toISOString()} AEST`);

    for (const rule of enabledRules) {
      try {
        await evaluateScheduledRule(rule);
      } catch (error: any) {
        console.error(`❌ [Status Rules] Error evaluating rule "${rule.name}":`, error.message);
      }
    }
  } catch (error: any) {
    console.error('❌ [Status Rules] Error in scheduled evaluation:', error.message);
  }
}

async function evaluateScheduledRule(rule: StatusUpdateRule): Promise<void> {
  const conditions = rule.conditions as any;
  const storeHash = process.env.BIGCOMMERCE_STORE_HASH;
  const accessToken = process.env.BIGCOMMERCE_ACCESS_TOKEN ||
                      process.env.BC_ACCESS_TOKEN ||
                      process.env.BIGCOMMERCE_SHIPPING_ACCESS_TOKEN || '';

  if (!storeHash || !accessToken) return;

  const sourceStatusId = BC_STATUS_MAP[rule.sourceStatus];
  if (sourceStatusId === undefined) {
    console.error(`❌ [Status Rules] Unknown source status: ${rule.sourceStatus}`);
    return;
  }

  const nowAEST = getAESTDate();
  const lookbackAEST = new Date(nowAEST);
  lookbackAEST.setDate(lookbackAEST.getDate() - 14);
  lookbackAEST.setHours(0, 0, 0, 0);
  const sydneyOffsetMs = getSydneyOffsetHours() * 3600000;
  const lookbackUTC = new Date(lookbackAEST.getTime() - sydneyOffsetMs);
  const minDateCreated = lookbackUTC.toISOString();

  // Fetch all pages of eligible orders (BigCommerce caps each page at 250)
  const orders: any[] = [];
  let page = 1;
  while (true) {
    const pageUrl = `https://api.bigcommerce.com/stores/${storeHash}/v2/orders?status_id=${sourceStatusId}&limit=250&page=${page}&min_date_created=${encodeURIComponent(minDateCreated)}`;
    const pageResponse = await fetch(pageUrl, {
      headers: {
        'X-Auth-Token': accessToken,
        'Accept': 'application/json'
      }
    });

    if (!pageResponse.ok) {
      const errorBody = await pageResponse.text().catch(() => 'Unable to read response body');
      console.error(`❌ [Status Rules] Failed to fetch orders with status ${rule.sourceStatus} (status_id=${sourceStatusId}) page ${page}: ${pageResponse.status} - ${errorBody}`);
      if (page === 1) return; // first page failed — abort
      break; // subsequent page failed — process what we have
    }

    const pageOrders = await pageResponse.json();
    if (!Array.isArray(pageOrders) || pageOrders.length === 0) break;

    orders.push(...pageOrders);
    if (pageOrders.length < 250) break; // last page
    page++;
  }

  if (orders.length === 0) {
    console.log(`📋 [Status Rules] Rule "${rule.name}": No orders found with status "${rule.sourceStatus}" (lookback: 14 days)`);
    return;
  }

  console.log(`🔍 [Status Rules] Rule "${rule.name}": Found ${orders.length} orders with status "${rule.sourceStatus}" across ${page} page(s)`);

  let processed = 0;
  let skipped = 0;
  const skipReasons: Record<string, number> = {};

  const needsShippingCheck = !!(conditions.shippingMethodContains || conditions.shippingMethodNotContains);

  for (const order of orders) {
    try {
      const orderId = order.id?.toString();
      if (!orderId) continue;

      if (needsShippingCheck && !order.shipping_method && !order._shippingEnriched) {
        const addresses = await fetchOrderShippingAddresses(orderId, storeHash, accessToken);
        if (addresses.length > 0) {
          order.shipping_method = addresses[0].shipping_method || '';
        }
        order._shippingEnriched = true;
      }

      const { applies, reason } = shouldRuleApplyToOrder(rule, order);
      if (!applies) {
        skipped++;
        skipReasons[reason] = (skipReasons[reason] || 0) + 1;
        continue;
      }

      const orderCreatedAt = new Date(order.date_created);
      const orderDay = getAESTDayOfWeek(orderCreatedAt);

      if (conditions.orderDaysFilter && conditions.orderDaysFilter.length > 0) {
        if (!conditions.orderDaysFilter.includes(orderDay)) {
          skipped++;
          const r = `Order placed on ${orderDay}, not in allowed days [${conditions.orderDaysFilter.join(', ')}]`;
          skipReasons[r] = (skipReasons[r] || 0) + 1;
          continue;
        }
      }

      if (conditions.businessDayDelay !== undefined && conditions.triggerTimeHour !== undefined) {
        const delay = conditions.businessDayDelay;

        if (!isCurrentlyPastTriggerTime(orderCreatedAt, delay, conditions.triggerTimeHour)) {
          skipped++;
          const target = getTargetTriggerTime(orderCreatedAt, delay, conditions.triggerTimeHour);
          const r = `Trigger time not reached (target: ${target.toISOString()})`;
          skipReasons[r] = (skipReasons[r] || 0) + 1;
          continue;
        }
      }

      if (conditions.excludeStatuses && conditions.excludeStatuses.length > 0) {
        const hasExcludedStatus = await hasOrderPreviouslyHadStatus(orderId, conditions.excludeStatuses);
        if (hasExcludedStatus) {
          skipped++;
          skipReasons['Previously had excluded status'] = (skipReasons['Previously had excluded status'] || 0) + 1;
          continue;
        }
      }

      if (conditions.excludePreviousStatuses && conditions.excludePreviousStatuses.length > 0) {
        const hasPrevStatus = await hasOrderPreviouslyHadStatus(orderId, conditions.excludePreviousStatuses);
        if (hasPrevStatus) {
          skipped++;
          skipReasons['Previously had excluded previous status'] = (skipReasons['Previously had excluded previous status'] || 0) + 1;
          continue;
        }
      }

      const existingLogs = await storage.getStatusUpdateRuleLogs({ ruleId: rule.id, orderId, limit: 5 });
      if (existingLogs.length > 0 && existingLogs[0].success) {
        skipped++;
        skipReasons['Already processed successfully'] = (skipReasons['Already processed successfully'] || 0) + 1;
        continue;
      }
      // Skip orders with 5+ consecutive failures that all occurred after this deployment.
      // Only counting post-deployment failures means orders blocked by a pre-fix bug
      // (e.g. wrong API token causing 403s) are eligible to retry immediately on the
      // first evaluation cycle after the service is restarted with the fix in place.
      // The consecutive check resets automatically whenever a success is recorded
      // (success becomes the newest log entry, breaking the consecutive run).
      const MAX_CONSECUTIVE_FAILURES = 5;
      let consecutiveRecentFailures = 0;
      for (const log of existingLogs) {
        if (log.success) break; // a success resets the consecutive run
        if (new Date(log.executedAt) < SERVICE_START_TIME) break; // pre-deployment failure — don't count
        consecutiveRecentFailures++;
      }
      if (consecutiveRecentFailures >= MAX_CONSECUTIVE_FAILURES) {
        skipped++;
        skipReasons[`Skipped after ${MAX_CONSECUTIVE_FAILURES}+ consecutive post-deployment failures`] = (skipReasons[`Skipped after ${MAX_CONSECUTIVE_FAILURES}+ consecutive post-deployment failures`] || 0) + 1;
        continue;
      }

      // Never overwrite a refunded or partially refunded order via automation
      const currentStatusId = parseInt(order.status_id, 10);
      if (currentStatusId === 4 || currentStatusId === 14) {
        skipped++;
        const refundReason = currentStatusId === 4 ? 'Refunded' : 'Partially Refunded';
        skipReasons[`Order is ${refundReason} in BigCommerce — skipping rule`] = (skipReasons[`Order is ${refundReason} in BigCommerce — skipping rule`] || 0) + 1;
        console.log(`⚠️ [Status Rules] Skipping order ${orderId}: currently "${refundReason}" in BC — rule "${rule.name}" will not be applied`);
        continue;
      }

      const targetStatusId = BC_STATUS_MAP[rule.targetStatus];
      if (targetStatusId === undefined) {
        console.error(`❌ [Status Rules] Unknown target status: ${rule.targetStatus}`);
        continue;
      }

      console.log(`📝 [Status Rules] Applying rule "${rule.name}" to order ${orderId}: ${rule.sourceStatus} → ${rule.targetStatus}`);

      try {
        await updateBigCommerceOrderStatus(orderId, targetStatusId);

        await storage.createStatusUpdateRuleLog({
          ruleId: rule.id,
          ruleKey: rule.ruleKey,
          orderId,
          previousStatus: order.status,
          newStatus: rule.targetStatus,
          success: true,
          details: {
            shippingMethod: order.shipping_method || '',
            paymentMethod: order.payment_method || '',
            orderCreatedAt: order.date_created,
            triggerReason: `Scheduled check - ${conditions.businessDayDelay} business day(s) delay at ${conditions.triggerTimeHour}:00 AEST`,
            businessDayCalculation: `Order placed on ${orderDay}, trigger after ${conditions.businessDayDelay} business day(s)`,
          }
        });

        await storage.createOrderStatusChange({
          orderId,
          previousStatus: order.status,
          newStatus: rule.targetStatus,
          source: 'status_update_rule',
          metadata: {
            notes: `Auto-applied rule: ${rule.name}`,
          }
        });

        processed++;
      } catch (updateError: any) {
        console.error(`❌ [Status Rules] Failed to update order ${orderId}:`, updateError.message);

        await storage.createStatusUpdateRuleLog({
          ruleId: rule.id,
          ruleKey: rule.ruleKey,
          orderId,
          previousStatus: order.status,
          newStatus: rule.targetStatus,
          success: false,
          errorMessage: updateError.message,
          details: {
            shippingMethod: order.shipping_method || '',
            paymentMethod: order.payment_method || '',
            orderCreatedAt: order.date_created,
            triggerReason: 'Scheduled check - update failed',
          }
        });
      }
    } catch (orderError: any) {
      console.error(`❌ [Status Rules] Error processing order:`, orderError.message);
    }
  }

  if (Object.keys(skipReasons).length > 0) {
    console.log(`📊 [Status Rules] Rule "${rule.name}" skip breakdown:`);
    for (const [reason, count] of Object.entries(skipReasons)) {
      console.log(`   - ${reason}: ${count} order(s)`);
    }
  }

  if (processed > 0 || skipped > 0) {
    console.log(`✅ [Status Rules] Rule "${rule.name}": ${processed} updated, ${skipped} skipped`);
  }
}

export async function evaluateWebhookRules(orderId: string): Promise<void> {
  try {
    const rules = await storage.getStatusUpdateRules();
    const webhookRules = rules.filter(r => r.enabled && (r.triggerType === 'webhook' || r.triggerType === 'both'));

    if (webhookRules.length === 0) return;

    let order: any;
    try {
      order = await fetchOrderFromBigCommerce(orderId);
    } catch (error: any) {
      console.error(`❌ [Status Rules] Failed to fetch order ${orderId} for webhook evaluation:`, error.message);
      return;
    }

    const todayAEST = getAESTDate();
    todayAEST.setHours(0, 0, 0, 0);
    const orderCreatedDate = new Date(order.date_created);

    for (const rule of webhookRules) {
      const inFlightKey = `${rule.id}:${orderId}`;
      try {
        if (orderCreatedDate < new Date(todayAEST.getTime() - getSydneyOffsetHours() * 3600000)) {
          continue;
        }

        const { applies, reason } = shouldRuleApplyToOrder(rule, order);
        if (!applies) continue;

        const conditions = rule.conditions as any;

        if (conditions.excludePreviousStatuses && conditions.excludePreviousStatuses.length > 0) {
          const hasPrevStatus = await hasOrderPreviouslyHadStatus(orderId, conditions.excludePreviousStatuses);
          if (hasPrevStatus) continue;
        }

        const existingLogs = await storage.getStatusUpdateRuleLogs({ ruleId: rule.id, orderId, limit: 1 });
        if (existingLogs.length > 0 && existingLogs[0].success) continue;

        // Guard against concurrent webhook events for the same order+rule
        if (processingWebhookOrders.has(inFlightKey)) {
          console.warn(`⚠️ [Status Rules] Webhook rule "${rule.name}" for order ${orderId}: skipping duplicate concurrent webhook`);
          continue;
        }
        processingWebhookOrders.add(inFlightKey);

        // Never overwrite a refunded or partially refunded order via automation
        const currentStatusId = parseInt(order.status_id, 10);
        if (currentStatusId === 4 || currentStatusId === 14) {
          const refundReason = currentStatusId === 4 ? 'Refunded' : 'Partially Refunded';
          console.warn(`⚠️ [Status Rules] Webhook: skipping order ${orderId} — currently "${refundReason}" in BC, rule "${rule.name}" will not be applied`);
          processingWebhookOrders.delete(inFlightKey);
          continue;
        }

        const targetStatusId = BC_STATUS_MAP[rule.targetStatus];
        if (targetStatusId === undefined) {
          processingWebhookOrders.delete(inFlightKey);
          continue;
        }

        console.log(`📝 [Status Rules] Webhook rule "${rule.name}" applying to order ${orderId}: ${rule.sourceStatus} → ${rule.targetStatus}`);

        await updateBigCommerceOrderStatus(orderId, targetStatusId);

        await storage.createStatusUpdateRuleLog({
          ruleId: rule.id,
          ruleKey: rule.ruleKey,
          orderId,
          previousStatus: order.status,
          newStatus: rule.targetStatus,
          success: true,
          details: {
            shippingMethod: order.shipping_method || '',
            paymentMethod: order.payment_method || '',
            orderCreatedAt: order.date_created,
            triggerReason: 'Webhook trigger - immediate evaluation',
          }
        });

        await storage.createOrderStatusChange({
          orderId,
          previousStatus: order.status,
          newStatus: rule.targetStatus,
          source: 'status_update_rule',
          metadata: {
            notes: `Auto-applied webhook rule: ${rule.name}`,
          }
        });

        console.log(`✅ [Status Rules] Webhook rule "${rule.name}" applied to order ${orderId}`);
        processingWebhookOrders.delete(inFlightKey);
      } catch (ruleError: any) {
        processingWebhookOrders.delete(inFlightKey);
        console.error(`❌ [Status Rules] Webhook rule "${rule.name}" failed for order ${orderId}:`, ruleError.message);

        await storage.createStatusUpdateRuleLog({
          ruleId: rule.id,
          ruleKey: rule.ruleKey,
          orderId,
          previousStatus: order?.status || 'unknown',
          newStatus: rule.targetStatus,
          success: false,
          errorMessage: ruleError.message,
          details: {
            triggerReason: 'Webhook trigger - failed',
          }
        });
      }
    }
  } catch (error: any) {
    console.error('❌ [Status Rules] Error in webhook evaluation:', error.message);
  }
}

export async function initializeDefaultRules(): Promise<void> {
  console.log('📋 [Status Rules] Initializing default status update rules...');

  const defaultRules = [
    {
      ruleKey: 'express_post_dispatch',
      name: 'Pending Express Post Dispatch',
      description: 'Orders with "Express Post" shipping and "Order Confirmed" status placed Mon-Thu: auto-update to "Pending Dispatch" at 5pm the next business day if not already shipped, pending dispatch, or cancelled.',
      enabled: true,
      triggerType: 'scheduled' as const,
      sourceStatus: 'Order Confirmed',
      targetStatus: 'Pending Dispatch',
      conditions: {
        shippingMethodContains: 'Express Post',
        orderDaysFilter: ['Monday', 'Tuesday', 'Wednesday', 'Thursday'],
        businessDayDelay: 1,
        triggerTimeHour: 17,
        excludeStatuses: ['Shipped', 'Pending Dispatch', 'Manual Verification Required', 'Cancelled', 'Refunded', 'Partially Refunded', 'Declined'],
      },
      sortOrder: 1,
    },
    {
      ruleKey: 'standard_dispatch',
      name: 'Pending Dispatch (Standard)',
      description: 'Non-Express Post orders with "Order Confirmed" status: auto-update to "Pending Dispatch" at 5pm after 2 business days (Mon-Thu orders) or Tuesday 5pm (Fri-Sun orders) if not already shipped or cancelled.',
      enabled: false,
      triggerType: 'scheduled' as const,
      sourceStatus: 'Order Confirmed',
      targetStatus: 'Pending Dispatch',
      conditions: {
        shippingMethodNotContains: 'Express Post',
        orderDaysFilter: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
        businessDayDelay: 2,
        triggerTimeHour: 17,
        excludeStatuses: ['Shipped', 'Pending Dispatch', 'Manual Verification Required', 'Cancelled', 'Refunded', 'Partially Refunded', 'Declined'],
      },
      sortOrder: 2,
    },
    {
      ruleKey: 'purchase_order_confirm',
      name: 'Purchase Order Auto-Confirm',
      description: 'Orders with Purchase Order/Check/Cheque payment method and "Awaiting Payment" status: auto-update to "Order Confirmed" unless the order has previously been "Shipped".',
      enabled: true,
      triggerType: 'webhook' as const,
      sourceStatus: 'Awaiting Payment',
      targetStatus: 'Order Confirmed',
      conditions: {
        paymentMethod: ['Check', 'Cheque', 'Purchase Order'],
        excludePreviousStatuses: ['Shipped'],
      },
      sortOrder: 3,
    },
  ];

  for (const rule of defaultRules) {
    try {
      const existing = await storage.getStatusUpdateRule(rule.ruleKey);
      if (!existing) {
        await storage.upsertStatusUpdateRule(rule);
        console.log(`✅ [Status Rules] Created rule: ${rule.name} (${rule.enabled ? 'ON' : 'OFF'})`);
      } else {
        console.log(`ℹ️ [Status Rules] Rule already exists: ${rule.name}`);
      }
    } catch (error: any) {
      console.error(`❌ [Status Rules] Failed to create rule "${rule.name}":`, error.message);
    }
  }
}

class StatusUpdateRulesProcessor {
  private interval: NodeJS.Timeout | null = null;
  private isRunning = false;
  private isEvaluating = false;

  private async runEvaluation(context: string) {
    if (this.isEvaluating) {
      console.warn(`⚠️ [Status Rules] ${context}: skipping — previous evaluation still in progress`);
      return;
    }
    this.isEvaluating = true;
    try {
      await evaluateScheduledRules();
    } catch (error) {
      console.error(`❌ [Status Rules] ${context} evaluation failed:`, error);
    } finally {
      this.isEvaluating = false;
    }
  }

  start() {
    if (this.isRunning) return;
    this.isRunning = true;

    console.log('🚀 [Status Rules] Starting Status Update Rules Processor (15-minute interval)');

    this.interval = setInterval(() => {
      this.runEvaluation('Scheduled interval');
    }, 15 * 60 * 1000);

    setTimeout(() => {
      this.runEvaluation('Initial startup');
    }, 60000);
  }

  stop() {
    if (!this.isRunning) return;
    this.isRunning = false;

    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }

    console.log('⏹️ [Status Rules] Status Update Rules Processor stopped');
  }

  getStatus() {
    return {
      isRunning: this.isRunning,
    };
  }
}

export const statusUpdateRulesProcessor = new StatusUpdateRulesProcessor();
