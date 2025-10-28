import { storage } from '../storage';
import { db } from '../db';
import { orders } from '@shared/schema';
import { eq } from 'drizzle-orm';

const targetOrders = process.argv.slice(2);

if (targetOrders.length === 0) {
  console.error('Usage: tsx server/scripts/refresh-specific-orders.ts ORDER_ID1 ORDER_ID2 ...');
  process.exit(1);
}

async function refreshSpecificOrders() {
  try {
    console.log(`🔄 Refreshing ${targetOrders.length} specific orders from BigCommerce`);
    console.log(`   Orders: ${targetOrders.join(', ')}`);
    
    const clientId = process.env.BIGCOMMERCE_CLIENT_ID;
    const accessToken = process.env.BIGCOMMERCE_ACCESS_TOKEN;
    const apiPath = process.env.BIGCOMMERCE_API_PATH;
    
    if (!clientId || !accessToken || !apiPath) {
      console.error('❌ BigCommerce credentials not configured');
      process.exit(1);
    }

    const results = {
      total: targetOrders.length,
      updated: 0,
      failed: 0,
      statusChanges: [] as Array<{orderId: string, oldStatus: string, newStatus: string}>
    };

    for (const orderId of targetOrders) {
      try {
        console.log(`\n🔍 Fetching order ${orderId} from BigCommerce...`);
        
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
            
            console.log(`   Current local status: ${oldStatus}`);
            console.log(`   BigCommerce status: ${newStatus}`);
            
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
              console.log(`   ✅ UPDATED: ${oldStatus} → ${newStatus}`);
              results.statusChanges.push({ orderId, oldStatus, newStatus });
            } else {
              console.log(`   ℹ️ No change needed`);
            }
          } else {
            console.log(`   ⚠️ Order not in local database`);
          }
        } else {
          console.error(`   ❌ Failed to fetch: ${response.status}`);
          results.failed++;
        }
        
        await new Promise(resolve => setTimeout(resolve, 100));
      } catch (error) {
        console.error(`   ❌ Error:`, error);
        results.failed++;
      }
    }

    console.log('\n📊 Results:');
    console.log(`   Updated: ${results.updated}/${results.total}`);
    console.log(`   Failed: ${results.failed}`);
    console.log(`   Status changes: ${results.statusChanges.length}`);
    
    if (results.statusChanges.length > 0) {
      console.log('\n🔄 Status Changes:');
      results.statusChanges.forEach(change => {
        console.log(`   ${change.orderId}: ${change.oldStatus} → ${change.newStatus}`);
      });
    }
    
    console.log('\n✅ Done!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

refreshSpecificOrders();
