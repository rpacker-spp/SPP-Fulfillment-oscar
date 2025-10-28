import { storage } from '../storage';
import { db } from '../db';
import { orders } from '@shared/schema';
import { eq } from 'drizzle-orm';

async function refreshPartialOrders() {
  try {
    console.log('🔄 Starting manual refresh of partial orders from BigCommerce');
    
    const clientId = process.env.BIGCOMMERCE_CLIENT_ID;
    const accessToken = process.env.BIGCOMMERCE_ACCESS_TOKEN;
    const apiPath = process.env.BIGCOMMERCE_API_PATH;
    
    if (!clientId || !accessToken || !apiPath) {
      console.error('❌ BigCommerce credentials not configured');
      process.exit(1);
    }

    // Get all fulfillment logs with partial/incomplete status
    const allLogs = await storage.getFulfillmentLogs();
    const partialLogs = allLogs.filter(log => 
      log.status === 'partial' || log.status === 'incomplete'
    );
    
    // Get unique order IDs
    const uniqueOrderIds = [...new Set(partialLogs.map(log => log.orderId))];
    console.log(`📊 Found ${uniqueOrderIds.length} unique orders with partial/incomplete status`);
    
    const results = {
      total: uniqueOrderIds.length,
      updated: 0,
      failed: 0,
      statusChanges: [] as Array<{orderId: string, oldStatus: string, newStatus: string}>
    };

    // Fetch and update each order
    for (const orderId of uniqueOrderIds) {
      try {
        // Fetch from BigCommerce
        const response = await fetch(`${apiPath.replace('/v3/', '/v2/')}orders/${orderId}`, {
          headers: {
            'X-Auth-Client': clientId,
            'X-Auth-Token': accessToken,
            'Content-Type': 'application/json',
            'Accept': 'application/json'
          }
        });

        if (response.ok) {
          const orderData = await response.json();
          const existingOrder = await storage.getOrderByBigCommerceId(orderId);
          
          if (existingOrder) {
            const oldStatus = existingOrder.orderStatus || 'Unknown';
            const newStatus = orderData.status;
            
            // Update local database
            await db
              .update(orders)
              .set({
                orderStatus: newStatus,
                lastSyncedAt: new Date(),
                bigcommerceModifiedAt: orderData.date_modified ? new Date(orderData.date_modified) : null
              })
              .where(eq(orders.bigcommerceOrderId, orderId));
            
            results.updated++;
            
            if (oldStatus !== newStatus) {
              console.log(`✅ Updated order ${orderId}: ${oldStatus} → ${newStatus}`);
              results.statusChanges.push({ orderId, oldStatus, newStatus });
            } else {
              console.log(`ℹ️ Order ${orderId}: Status unchanged (${oldStatus})`);
            }
          } else {
            console.log(`⚠️ Order ${orderId} not in local database`);
          }
        } else {
          console.error(`❌ Failed to fetch order ${orderId}: ${response.status}`);
          results.failed++;
        }
        
        // Rate limiting delay
        await new Promise(resolve => setTimeout(resolve, 100));
      } catch (error) {
        console.error(`❌ Error refreshing order ${orderId}:`, error);
        results.failed++;
      }
    }

    console.log('\n📊 Refresh Results:');
    console.log(`   Total orders: ${results.total}`);
    console.log(`   Updated: ${results.updated}`);
    console.log(`   Failed: ${results.failed}`);
    console.log(`   Status changes: ${results.statusChanges.length}`);
    
    if (results.statusChanges.length > 0) {
      console.log('\n🔄 Status Changes:');
      results.statusChanges.forEach(change => {
        console.log(`   ${change.orderId}: ${change.oldStatus} → ${change.newStatus}`);
      });
    }
    
    console.log('\n✅ Refresh complete!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error refreshing partial orders:', error);
    process.exit(1);
  }
}

refreshPartialOrders();
