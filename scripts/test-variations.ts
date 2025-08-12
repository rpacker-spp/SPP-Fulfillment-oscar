#!/usr/bin/env tsx

/**
 * Test BigCommerce product variations to see if "missing" SKUs are actually variations
 */

async function testVariations() {
  try {
    const storeHash = process.env.BIGCOMMERCE_STORE_HASH;
    const accessToken = process.env.BIGCOMMERCE_ACCESS_TOKEN;
    
    const headers = {
      'X-Auth-Token': accessToken!,
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    };

    console.log('🔍 Testing BigCommerce product variations...');
    
    // Let's test some of the "missing" SKUs that we know exist as products
    const testProductIds = ['746', '2729', '5880']; // Products we confirmed exist
    
    for (const productId of testProductIds) {
      console.log(`\n📦 Checking variations for Product ID: ${productId}`);
      
      // Get the main product first
      const productResponse = await fetch(
        `https://api.bigcommerce.com/stores/${storeHash}/v2/products/${productId}`,
        { headers }
      );
      
      if (productResponse.ok) {
        const product = await productResponse.json();
        console.log(`Main Product: SKU="${product.sku}", Name="${product.name}"`);
        
        // Now check for variations using V3 API
        const variationsResponse = await fetch(
          `https://api.bigcommerce.com/stores/${storeHash}/v3/catalog/products/${productId}/variants`,
          { headers }
        );
        
        console.log(`Variations API Status: ${variationsResponse.status}`);
        
        if (variationsResponse.ok) {
          const variationsData = await variationsResponse.json();
          console.log(`Found ${variationsData.data?.length || 0} variations:`);
          
          if (variationsData.data && variationsData.data.length > 0) {
            variationsData.data.forEach((variant: any, index: number) => {
              console.log(`  Variation ${index + 1}:`);
              console.log(`    SKU: "${variant.sku}"`);
              console.log(`    UPC: "${variant.upc || 'N/A'}"`);
              console.log(`    Price: $${variant.price || 'N/A'}`);
              console.log(`    Inventory: ${variant.inventory_level || 0}`);
              console.log(`    Bin Picking: "${variant.bin_picking_number || 'NOT SET'}"`);
              
              // Check option values (size, color, etc.)
              if (variant.option_values && variant.option_values.length > 0) {
                console.log(`    Options: ${variant.option_values.map((ov: any) => `${ov.option_display_name}=${ov.label}`).join(', ')}`);
              }
            });
          }
        } else {
          console.log(`  ❌ Error getting variations: ${variationsResponse.status}`);
        }
        
        // Also try the V2 variations endpoint
        const v2VariationsResponse = await fetch(
          `https://api.bigcommerce.com/stores/${storeHash}/v2/products/${productId}/skus`,
          { headers }
        );
        
        console.log(`V2 SKUs API Status: ${v2VariationsResponse.status}`);
        
        if (v2VariationsResponse.ok) {
          const v2VariationsData = await v2VariationsResponse.json();
          console.log(`V2 Found ${v2VariationsData.length || 0} SKUs:`);
          
          if (v2VariationsData && v2VariationsData.length > 0) {
            v2VariationsData.forEach((sku: any, index: number) => {
              console.log(`  V2 SKU ${index + 1}:`);
              console.log(`    SKU: "${sku.sku}"`);
              console.log(`    UPC: "${sku.upc || 'N/A'}"`);
              console.log(`    Price: $${sku.price || 'N/A'}`);
              console.log(`    Inventory: ${sku.inventory_level || 0}`);
              console.log(`    Bin Picking: "${sku.bin_picking_number || 'NOT SET'}"`);
            });
          }
        }
        
      } else {
        console.log(`❌ Error getting product ${productId}: ${productResponse.status}`);
      }
      
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    
    console.log('\n🔍 Now testing specific "missing" SKUs against variations...');
    
    // Test if our "missing" SKUs might be variations
    const missingSKUs = ['195-GEN', '10743', '2257610'];
    
    for (const sku of missingSKUs) {
      console.log(`\nSearching all variations for SKU: ${sku}`);
      
      // Search across all products and their variations
      // Using V3 API with include parameter
      const searchResponse = await fetch(
        `https://api.bigcommerce.com/stores/${storeHash}/v3/catalog/products?sku=${encodeURIComponent(sku)}&include=variants`,
        { headers }
      );
      
      console.log(`V3 Search Status: ${searchResponse.status}`);
      
      if (searchResponse.ok && searchResponse.status !== 204) {
        const searchData = await searchResponse.json();
        console.log(`Found ${searchData.data?.length || 0} products with this SKU`);
        
        if (searchData.data && searchData.data.length > 0) {
          searchData.data.forEach((product: any) => {
            console.log(`  Product: ${product.name} (ID: ${product.id})`);
            console.log(`  Main SKU: ${product.sku}`);
            
            if (product.variants && product.variants.length > 0) {
              console.log(`  Has ${product.variants.length} variations:`);
              product.variants.forEach((variant: any, index: number) => {
                if (variant.sku === sku) {
                  console.log(`    ✅ FOUND MATCH - Variation ${index + 1}: SKU="${variant.sku}"`);
                  console.log(`       Bin Picking: "${variant.bin_picking_number || 'NOT SET'}"`);
                } else {
                  console.log(`    Variation ${index + 1}: SKU="${variant.sku}"`);
                }
              });
            }
          });
        }
      }
      
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    
  } catch (error) {
    console.error('Error testing variations:', error);
  }
}

testVariations();