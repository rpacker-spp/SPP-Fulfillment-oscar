#!/usr/bin/env tsx

/**
 * Test fetching products by ID instead of SKU to verify they exist
 */

async function testProductIds() {
  try {
    const storeHash = process.env.BIGCOMMERCE_STORE_HASH;
    const accessToken = process.env.BIGCOMMERCE_ACCESS_TOKEN;
    
    const headers = {
      'X-Auth-Token': accessToken!,
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    };

    // Product IDs extracted from the order data
    const productIds = ['746', '2729', '5880', '1790', '5032'];
    
    console.log('🔍 Testing product lookup by ID...');
    
    for (const productId of productIds) {
      console.log(`\nFetching product ID: ${productId}`);
      
      const response = await fetch(
        `https://api.bigcommerce.com/stores/${storeHash}/v2/products/${productId}`,
        { headers }
      );
      
      console.log(`Status: ${response.status} ${response.statusText}`);
      
      if (response.ok) {
        const product = await response.json();
        console.log(`✓ Found: SKU="${product.sku}", Name="${product.name}"`);
        console.log(`  Bin Picking Number: "${product.bin_picking_number || 'NOT SET'}"`);
        console.log(`  Is Visible: ${product.is_visible}`);
        console.log(`  Inventory Level: ${product.inventory_level}`);
        
        // Now try searching by this exact SKU
        console.log(`  Testing SKU search for: ${product.sku}`);
        const skuSearchResponse = await fetch(
          `https://api.bigcommerce.com/stores/${storeHash}/v2/products?sku=${encodeURIComponent(product.sku)}`,
          { headers }
        );
        console.log(`  SKU Search Status: ${skuSearchResponse.status}`);
        
        if (skuSearchResponse.ok && skuSearchResponse.status !== 204) {
          const skuData = await skuSearchResponse.json();
          console.log(`  SKU Search found ${skuData.length} products`);
        } else {
          console.log(`  ⚠️ SKU search failed but product exists by ID!`);
        }
        
      } else {
        const errorText = await response.text();
        console.log(`❌ Error: ${errorText}`);
      }
      
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    
  } catch (error) {
    console.error('Error testing product IDs:', error);
  }
}

testProductIds();