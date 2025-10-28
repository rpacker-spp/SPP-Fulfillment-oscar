import { storage } from '../storage';

const targetOrders = process.argv.slice(2);

if (targetOrders.length === 0) {
  console.error('Usage: tsx server/scripts/create-invoices.ts ORDER_ID1 ORDER_ID2 ...');
  process.exit(1);
}

async function createInvoices() {
  try {
    console.log(`📄 Creating invoices for ${targetOrders.length} orders`);
    console.log(`   Orders: ${targetOrders.join(', ')}`);
    
    // Import invoice service
    const { sendInvoice } = await import('../services/invoice-service');
    
    const results = {
      total: targetOrders.length,
      created: 0,
      alreadyExists: 0,
      failed: 0,
      details: [] as Array<{orderId: string, status: string, error?: string}>
    };

    for (const orderId of targetOrders) {
      try {
        console.log(`\n📄 Processing invoice for order ${orderId}...`);
        
        // Check if invoice already exists
        const existingInvoice = await storage.getInvoiceByOrderId(orderId);
        if (existingInvoice) {
          console.log(`   ℹ️ Invoice already exists (created: ${existingInvoice.createdAt})`);
          results.alreadyExists++;
          results.details.push({ orderId, status: 'already_exists' });
          continue;
        }
        
        // Fetch order from database
        const order = await storage.getOrderByBigCommerceId(orderId);
        if (!order) {
          console.error(`   ❌ Order not found in database`);
          results.failed++;
          results.details.push({ orderId, status: 'not_found', error: 'Order not in database' });
          continue;
        }
        
        console.log(`   📧 Order found: ${order.customerName} (${order.customerEmail})`);
        console.log(`   💰 Total: $${order.totalIncTax || order.orderTotal || 0}`);
        console.log(`   📊 Status: ${order.orderStatus}`);
        
        // Determine if order is paid based on status
        const paidStatuses = ['Completed', 'Shipped', 'Awaiting Fulfillment'];
        const isPaid = paidStatuses.includes(order.orderStatus || '');
        
        console.log(`   🔍 Creating invoice (${isPaid ? 'PAID' : 'UNPAID'})...`);
        
        // Create invoice with email sending
        // sendInvoice(orderId, toEmail?, ccEmail?, allowDraft, performedBy?, manualOverride)
        const result = await sendInvoice(
          String(orderId),           // orderId (ensure string)
          order.customerEmail || undefined,  // toEmail
          undefined,                  // ccEmail
          false,                      // allowDraft
          'system',                   // performedBy
          true                        // manualOverride = true (bypass 7-day check)
        );
        
        if (result.success) {
          console.log(`   ✅ Invoice created successfully!`);
          if (result.emailSent) {
            console.log(`   📧 Email sent to: ${order.customerEmail}`);
          } else {
            console.log(`   ⚠️ Invoice created but email not sent: ${result.emailError || 'Unknown error'}`);
          }
          results.created++;
          results.details.push({ orderId, status: 'created' });
        } else {
          console.error(`   ❌ Failed to create invoice: ${result.error}`);
          results.failed++;
          results.details.push({ orderId, status: 'failed', error: result.error });
        }
        
        // Rate limiting
        await new Promise(resolve => setTimeout(resolve, 500));
      } catch (error: any) {
        console.error(`   ❌ Error processing order:`, error.message || error);
        results.failed++;
        results.details.push({ orderId, status: 'error', error: error.message || 'Unknown error' });
      }
    }

    console.log('\n📊 Results:');
    console.log(`   Total: ${results.total}`);
    console.log(`   Created: ${results.created}`);
    console.log(`   Already Exists: ${results.alreadyExists}`);
    console.log(`   Failed: ${results.failed}`);
    
    if (results.details.length > 0) {
      console.log('\n📋 Details:');
      results.details.forEach(detail => {
        const emoji = detail.status === 'created' ? '✅' :
                      detail.status === 'already_exists' ? 'ℹ️' :
                      detail.status === 'not_found' ? '❌' : '⚠️';
        console.log(`   ${emoji} ${detail.orderId}: ${detail.status}${detail.error ? ` - ${detail.error}` : ''}`);
      });
    }
    
    console.log('\n✅ Invoice creation complete!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

createInvoices();
