import { storage } from '../storage';

interface BigCommerceOrder {
  id: number;
  status: string;
  billing_address?: {
    first_name?: string;
    last_name?: string;
    email?: string;
    phone?: string;
  };
  shipping_addresses?: Array<{
    shipping_method?: string;
    phone?: string;
  }>;
}

export async function backfillClickCollectOrders(startDate?: string) {
  const STORE_HASH = process.env.BIGCOMMERCE_STORE_HASH || process.env.BC_STORE_HASH || '';
  const ACCESS_TOKEN = process.env.BIGCOMMERCE_ACCESS_TOKEN || process.env.BC_ACCESS_TOKEN || '';

  if (!STORE_HASH || !ACCESS_TOKEN) {
    throw new Error('BigCommerce credentials not configured');
  }

  console.log(`🔍 Backfilling Click & Collect orders from ${startDate || 'all time'}...`);

  try {
    const minDateCreated = startDate || '2025-10-23T00:00:00Z';
    let page = 1;
    let hasMorePages = true;
    let totalOrders = 0;
    let newOrders = 0;
    const excludedStatuses = ['Incomplete', 'Declined', 'Cancelled', 'Disputed', 'Refunded', 'Awaiting Payment'];

    while (hasMorePages) {
      const url = `https://api.bigcommerce.com/stores/${STORE_HASH}/v2/orders?limit=250&page=${page}&min_date_created=${encodeURIComponent(minDateCreated)}&sort=date_created:asc`;
      
      const response = await fetch(url, {
        headers: {
          'X-Auth-Token': ACCESS_TOKEN,
          'Accept': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`BigCommerce API error: ${response.status} ${response.statusText}`);
      }

      const orders: BigCommerceOrder[] = await response.json();
      
      if (orders.length === 0) {
        hasMorePages = false;
        break;
      }

      console.log(`📄 Processing page ${page} (${orders.length} orders)...`);

      for (const order of orders) {
        totalOrders++;
        
        // Skip excluded statuses
        if (excludedStatuses.includes(order.status)) {
          continue;
        }

        // Fetch shipping addresses separately (v2 API only returns URL reference, not actual data)
        let shippingMethod = '';
        try {
          const shippingUrl = `https://api.bigcommerce.com/stores/${STORE_HASH}/v2/orders/${order.id}/shipping_addresses`;
          const shippingResponse = await fetch(shippingUrl, {
            headers: {
              'X-Auth-Token': ACCESS_TOKEN,
              'Accept': 'application/json',
            },
          });
          
          if (shippingResponse.ok) {
            const shippingAddresses = await shippingResponse.json();
            shippingMethod = shippingAddresses[0]?.shipping_method || '';
          }
        } catch (error) {
          console.error(`⚠️ Failed to fetch shipping addresses for order ${order.id}:`, error);
        }

        // Check if this is a Click & Collect order
        const isClickCollect = /ship\s*to\s*store|click\s*and\s*collect|click\s*&\s*collect/i.test(shippingMethod);

        if (isClickCollect) {
          // Check if already exists
          const exists = await storage.getClickCollectOrderByBigCommerceId(order.id.toString());
          
          if (!exists) {
            // Create new Click & Collect order
            const customerName = `${order.billing_address?.first_name || ''} ${order.billing_address?.last_name || ''}`.trim();
            const customerEmail = order.billing_address?.email || '';
            const customerPhone = order.shipping_addresses?.[0]?.phone || order.billing_address?.phone || '';

            const ccOrder = await storage.createClickCollectOrder({
              bigcommerceOrderId: order.id.toString(),
              orderNumber: order.id.toString(),
              customerName,
              customerEmail,
              customerPhone,
              shippingMethod,
              status: 'order_confirmed',
              isDownstairs: false,
              remindersSent: 0,
            });

            await storage.createClickCollectActivity({
              orderId: ccOrder.id,
              action: 'order_created',
              performedByEmail: 'system',
              details: {
                newStatus: 'order_confirmed',
                noteContent: `Order backfilled from BigCommerce with shipping method: ${shippingMethod}`,
              },
            });

            newOrders++;
            console.log(`✅ Created Click & Collect order ${order.id}`);
          }
        }
      }

      // Check if there are more pages
      if (orders.length < 250) {
        hasMorePages = false;
      } else {
        page++;
      }
    }

    console.log(`🎉 Backfill complete: Processed ${totalOrders} orders, created ${newOrders} Click & Collect records`);
    
    return {
      success: true,
      totalProcessed: totalOrders,
      newOrders,
      message: `Backfilled ${newOrders} Click & Collect orders from ${totalOrders} total orders`,
    };
  } catch (error) {
    console.error('❌ Backfill error:', error);
    throw error;
  }
}
