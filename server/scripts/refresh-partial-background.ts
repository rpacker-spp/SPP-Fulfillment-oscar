import { storage } from '../storage';
import { db } from '../db';
import { orders } from '@shared/schema';
import { eq } from 'drizzle-orm';
import * as fs from 'fs';

const LOG_FILE = '/tmp/partial-orders-refresh.log';

function log(message: string) {
  const timestamp = new Date().toISOString();
  const logLine = `[${timestamp}] ${message}\n`;
  console.log(message);
  fs.appendFileSync(LOG_FILE, logLine);
}

async function refreshPartialOrders() {
  try {
    log('🔄 Starting background refresh of partial orders from BigCommerce');
    fs.writeFileSync(LOG_FILE, ''); // Clear log file
    
    const clientId = process.env.BIGCOMMERCE_CLIENT_ID;
    const accessToken = process.env.BIGCOMMERCE_ACCESS_TOKEN;
    const apiPath = process.env.BIGCOMMERCE_API_PATH;
    
    if (!clientId || !accessToken || !apiPath) {
      log('❌ BigCommerce credentials not configured');
      process.exit(1);
    }

    // Get all fulfillment logs with partial/incomplete status
    const allLogs = await storage.getFulfillmentLogs();
    const partialLogs = allLogs.filter(log => 
      log.status === 'partial' || log.status === 'incomplete'
    );
    
    // Get unique order IDs
    const uniqueOrderIds = [...new Set(partialLogs.map(log => log.orderId))];
    log(`📊 Found ${uniqueOrderIds.length} unique orders with partial/incomplete status`);
    
    const results = {
      total: uniqueOrderIds.length,
      processed: 0,
      updated: 0,
      failed: 0,
      statusChanges: [] as Array<{orderId: string, oldStatus: string, newStatus: string}>
    };

    const startTime = Date.now();

    // Fetch and update each order
    for (let i = 0; i < uniqueOrderIds.length; i++) {
      const orderId = uniqueOrderIds[i];
      results.processed++;
      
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
              log(`✅ [${results.processed}/${results.total}] Order ${orderId}: ${oldStatus} → ${newStatus}`);
              results.statusChanges.push({ orderId, oldStatus, newStatus });
            }
          }
        } else {
          log(`❌ [${results.processed}/${results.total}] Failed to fetch order ${orderId}: ${response.status}`);
          results.failed++;
        }
        
        // Log progress every 100 orders
        if (results.processed % 100 === 0) {
          const elapsed = Math.floor((Date.now() - startTime) / 1000);
          const rate = results.processed / elapsed;
          const remaining = uniqueOrderIds.length - results.processed;
          const eta = Math.floor(remaining / rate);
          log(`📊 Progress: ${results.processed}/${results.total} (${results.statusChanges.length} changes, ${results.failed} failed) - ETA: ${Math.floor(eta/60)}m ${eta%60}s`);
        }
        
        // Rate limiting delay
        await new Promise(resolve => setTimeout(resolve, 100));
      } catch (error) {
        log(`❌ Error refreshing order ${orderId}: ${error}`);
        results.failed++;
      }
    }

    const totalTime = Math.floor((Date.now() - startTime) / 1000);
    log('\n📊 Final Results:');
    log(`   Total orders: ${results.total}`);
    log(`   Processed: ${results.processed}`);
    log(`   Updated: ${results.updated}`);
    log(`   Failed: ${results.failed}`);
    log(`   Status changes: ${results.statusChanges.length}`);
    log(`   Total time: ${Math.floor(totalTime/60)}m ${totalTime%60}s`);
    
    if (results.statusChanges.length > 0) {
      log('\n🔄 All Status Changes:');
      results.statusChanges.forEach(change => {
        log(`   ${change.orderId}: ${change.oldStatus} → ${change.newStatus}`);
      });
    }
    
    log('\n✅ Background refresh complete!');
    log(`📄 Full log saved to: ${LOG_FILE}`);
    process.exit(0);
  } catch (error) {
    log(`❌ Fatal error: ${error}`);
    process.exit(1);
  }
}

refreshPartialOrders();
