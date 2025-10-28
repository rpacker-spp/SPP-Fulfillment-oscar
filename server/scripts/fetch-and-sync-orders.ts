import { storage } from '../storage';
import { db } from '../db';
import { orders } from '@shared/schema';

const targetOrders = process.argv.slice(2);

if (targetOrders.length === 0) {
  console.error('Usage: tsx server/scripts/fetch-and-sync-orders.ts ORDER_ID1 ORDER_ID2 ...');
  process.exit(1);
}

async function fetchAndSyncOrders() {
  try {
    console.log(`🔄 Fetching ${targetOrders.length} orders from BigCommerce`);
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
      created: 0,
      updated: 0,
      notFound: 0,
      failed: 0,
      details: [] as Array<{orderId: string, action: string, status?: string}>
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

        if (!response.ok) {
          if (response.status === 404) {
            console.error(`   ❌ Order not found in BigCommerce (404)`);
            results.notFound++;
            results.details.push({ orderId, action: 'not_found' });
          } else {
            console.error(`   ❌ Failed to fetch: ${response.status}`);
            results.failed++;
            results.details.push({ orderId, action: 'failed' });
          }
          continue;
        }

        const orderData = await response.json();
        const existingOrder = await storage.getOrderByBigCommerceId(orderId);
        
        if (existingOrder) {
          // Order exists - just update it
          console.log(`   ℹ️ Order already exists in database - updating...`);
          
          await db
            .update(orders)
            .set({
              orderStatus: orderData.status,
              lastSyncedAt: new Date(),
              bigcommerceModifiedAt: orderData.date_modified ? new Date(orderData.date_modified) : null,
              orderTotal: orderData.total_inc_tax ? parseFloat(orderData.total_inc_tax) : null,
              totalIncTax: orderData.total_inc_tax ? parseFloat(orderData.total_inc_tax) : null,
              totalExTax: orderData.total_ex_tax ? parseFloat(orderData.total_ex_tax) : null,
            })
            .where(db.sql`bigcommerce_order_id = ${orderId}`);
          
          console.log(`   ✅ UPDATED - Status: ${orderData.status}`);
          results.updated++;
          results.details.push({ orderId, action: 'updated', status: orderData.status });
        } else {
          // Order doesn't exist - create it
          console.log(`   🆕 Order not in database - creating new entry...`);
          
          const billingAddress = orderData.billing_address || {};
          const shippingAddresses = orderData.shipping_addresses || [];
          const shippingAddress = shippingAddresses[0] || {};
          
          const newOrder = {
            bigcommerceOrderId: orderId,
            customerName: billingAddress.first_name && billingAddress.last_name
              ? `${billingAddress.first_name} ${billingAddress.last_name}`.trim()
              : 'Unknown Customer',
            customerEmail: billingAddress.email || orderData.customer_email || null,
            orderStatus: orderData.status || 'Unknown',
            orderTotal: orderData.total_inc_tax ? parseFloat(orderData.total_inc_tax) : null,
            shippingMethod: orderData.shipping_method || null,
            dateCreated: orderData.date_created ? new Date(orderData.date_created) : new Date(),
            dateModified: orderData.date_modified ? new Date(orderData.date_modified) : null,
            lastSyncedAt: new Date(),
            bigcommerceModifiedAt: orderData.date_modified ? new Date(orderData.date_modified) : null,
            
            // Financial details
            subtotalExTax: orderData.subtotal_ex_tax ? parseFloat(orderData.subtotal_ex_tax) : null,
            subtotalIncTax: orderData.subtotal_inc_tax ? parseFloat(orderData.subtotal_inc_tax) : null,
            totalExTax: orderData.total_ex_tax ? parseFloat(orderData.total_ex_tax) : null,
            totalIncTax: orderData.total_inc_tax ? parseFloat(orderData.total_inc_tax) : null,
            shippingCostExTax: orderData.shipping_cost_ex_tax ? parseFloat(orderData.shipping_cost_ex_tax) : null,
            shippingCostIncTax: orderData.shipping_cost_inc_tax ? parseFloat(orderData.shipping_cost_inc_tax) : null,
            
            // Billing address
            billingFirstName: billingAddress.first_name || null,
            billingLastName: billingAddress.last_name || null,
            billingCompany: billingAddress.company || null,
            billingStreet1: billingAddress.street_1 || null,
            billingStreet2: billingAddress.street_2 || null,
            billingCity: billingAddress.city || null,
            billingState: billingAddress.state || null,
            billingZip: billingAddress.zip || null,
            billingCountry: billingAddress.country || null,
            billingPhone: billingAddress.phone || null,
            
            // Shipping address
            shippingFirstName: shippingAddress.first_name || null,
            shippingLastName: shippingAddress.last_name || null,
            shippingCompany: shippingAddress.company || null,
            shippingStreet1: shippingAddress.street_1 || null,
            shippingStreet2: shippingAddress.street_2 || null,
            shippingCity: shippingAddress.city || null,
            shippingState: shippingAddress.state || null,
            shippingZip: shippingAddress.zip || null,
            shippingCountry: shippingAddress.country || null,
            shippingPhone: shippingAddress.phone || null,
            
            // Items (simplified for now - can be enhanced later)
            items: orderData.products || [],
          };
          
          await db.insert(orders).values(newOrder);
          
          console.log(`   ✅ CREATED - Status: ${orderData.status}, Customer: ${newOrder.customerName}`);
          results.created++;
          results.details.push({ orderId, action: 'created', status: orderData.status });
        }
        
        await new Promise(resolve => setTimeout(resolve, 100));
      } catch (error) {
        console.error(`   ❌ Error processing order:`, error);
        results.failed++;
        results.details.push({ orderId, action: 'error' });
      }
    }

    console.log('\n📊 Results:');
    console.log(`   Total: ${results.total}`);
    console.log(`   Created: ${results.created}`);
    console.log(`   Updated: ${results.updated}`);
    console.log(`   Not Found: ${results.notFound}`);
    console.log(`   Failed: ${results.failed}`);
    
    if (results.details.length > 0) {
      console.log('\n📋 Details:');
      results.details.forEach(detail => {
        const emoji = detail.action === 'created' ? '🆕' :
                      detail.action === 'updated' ? '🔄' :
                      detail.action === 'not_found' ? '❌' : '⚠️';
        console.log(`   ${emoji} ${detail.orderId}: ${detail.action}${detail.status ? ` (${detail.status})` : ''}`);
      });
    }
    
    console.log('\n✅ Sync complete!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

fetchAndSyncOrders();
