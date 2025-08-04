import { db } from './db';
import { orders } from '../shared/schema';
import { eq } from 'drizzle-orm';
import { createBigCommerceClient } from './lib/bigcommerce';

async function migrateOrderPrices() {
  console.log('Starting order price migration...');
  
  const bigcommerce = createBigCommerceClient();
  
  try {
    // Get all orders
    const allOrders = await db.select().from(orders);
    console.log(`Found ${allOrders.length} orders to check`);
    
    let updated = 0;
    let failed = 0;
    
    for (const order of allOrders) {
      try {
        // Check if order already has price data
        const hasPrice = order.items.some((item: any) => 
          item.price_inc_tax || item.base_price
        );
        
        if (!hasPrice) {
          console.log(`Fetching price data for order ${order.bigcommerceOrderId}...`);
          
          // Fetch order products from BigCommerce
          const response = await bigcommerce.get(`/orders/${order.bigcommerceOrderId}/products`);
          const orderProducts = response.data;
          
          // Update items with price data
          const updatedItems = order.items.map((item: any) => {
            const bcProduct = orderProducts.find((p: any) => p.sku === item.sku);
            if (bcProduct) {
              return {
                ...item,
                product_id: bcProduct.product_id,
                base_price: bcProduct.base_price,
                price_inc_tax: bcProduct.price_inc_tax,
                price_ex_tax: bcProduct.price_ex_tax
              };
            }
            return item;
          });
          
          // Update order in database
          await db.update(orders)
            .set({ 
              items: updatedItems,
              lastSyncedAt: new Date()
            })
            .where(eq(orders.bigcommerceOrderId, order.bigcommerceOrderId));
          
          updated++;
          console.log(`Updated order ${order.bigcommerceOrderId} with price data`);
          
          // Add delay to respect rate limits
          await new Promise(resolve => setTimeout(resolve, 150));
        }
      } catch (error) {
        console.error(`Failed to update order ${order.bigcommerceOrderId}:`, error);
        failed++;
      }
    }
    
    console.log(`Migration complete. Updated: ${updated}, Failed: ${failed}`);
  } catch (error) {
    console.error('Migration failed:', error);
    process.exit(1);
  }
}

// Run migration
migrateOrderPrices()
  .then(() => process.exit(0))
  .catch(error => {
    console.error('Migration error:', error);
    process.exit(1);
  });