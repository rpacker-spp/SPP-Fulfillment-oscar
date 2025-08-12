#!/usr/bin/env tsx

/**
 * Script to test BigCommerce API connectivity and search functionality
 * Run with: npx tsx scripts/test-bigcommerce-api.ts
 */

async function testBigCommerceAPI() {
  try {
    const clientId = process.env.BIGCOMMERCE_CLIENT_ID;
    const accessToken = process.env.BIGCOMMERCE_ACCESS_TOKEN;
    const storeHash = process.env.BIGCOMMERCE_STORE_HASH;
    
    console.log('🔧 BigCommerce API Configuration:');
    console.log(`Store Hash: ${storeHash ? '✓ Set' : '❌ Missing'}`);
    console.log(`Client ID: ${clientId ? '✓ Set' : '❌ Missing'}`);
    console.log(`Access Token: ${accessToken ? '✓ Set' : '❌ Missing'}`);
    
    if (!storeHash || !accessToken) {
      console.log('❌ Missing required BigCommerce credentials');
      return;
    }

    console.log('\n🌐 Testing BigCommerce API connectivity...');
    
    // Test basic API connectivity
    const headers = {
      'X-Auth-Token': accessToken,
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    };

    console.log('Testing V2 API - Get first 5 products...');
    const v2Response = await fetch(
      `https://api.bigcommerce.com/stores/${storeHash}/v2/products?limit=5`,
      { headers }
    );
    
    console.log(`V2 API Status: ${v2Response.status} ${v2Response.statusText}`);
    
    if (v2Response.ok) {
      const v2Data = await v2Response.json();
      console.log(`V2 API: Found ${v2Data.length} products`);
      if (v2Data.length > 0) {
        const firstProduct = v2Data[0];
        console.log(`Sample product: SKU="${firstProduct.sku}", Name="${firstProduct.name}", Bin="${firstProduct.bin_picking_number}"`);
      }
    } else {
      const errorText = await v2Response.text();
      console.log(`V2 API Error: ${errorText}`);
    }

    console.log('\n🔍 Testing specific SKU searches...');
    
    // Test search for specific SKUs from our missing list
    const testSKUs = ['195-GEN', '10743', '2257610', '77400-29', '5164-GE'];
    
    console.log('\n🔍 Also testing partial/wildcard searches...');
    
    // Try partial searches to see if these are variants or have different naming
    const partialSearches = ['195', '10743', '2257610', '77400', '5164'];
    
    for (const sku of testSKUs) {
      console.log(`\nSearching for SKU: ${sku}`);
      
      // Try V2 API search by SKU
      const skuSearchResponse = await fetch(
        `https://api.bigcommerce.com/stores/${storeHash}/v2/products?sku=${encodeURIComponent(sku)}`,
        { headers }
      );
      
      console.log(`  V2 SKU Search Status: ${skuSearchResponse.status}`);
      
      if (skuSearchResponse.ok) {
        if (skuSearchResponse.status === 204) {
          console.log(`  V2 Found 0 products for SKU ${sku} (No Content)`);
        } else {
          const skuData = await skuSearchResponse.json();
          console.log(`  V2 Found ${skuData.length} products for SKU ${sku}`);
          if (skuData.length > 0) {
            console.log(`  ✓ Product found: "${skuData[0].name}"`);
          }
        }
      } else {
        const errorText = await skuSearchResponse.text();
        console.log(`  V2 SKU Search Error: ${errorText.substring(0, 200)}`);
      }
      
      // Also try V3 API search
      const v3Headers = {
        ...headers,
        'X-Auth-Client': clientId || ''
      };
      
      const v3SearchResponse = await fetch(
        `https://api.bigcommerce.com/stores/${storeHash}/v3/catalog/products?sku=${encodeURIComponent(sku)}`,
        { headers: v3Headers }
      );
      
      console.log(`  V3 SKU Search Status: ${v3SearchResponse.status}`);
      
      if (v3SearchResponse.ok) {
        if (v3SearchResponse.status === 204) {
          console.log(`  V3 Found 0 products for SKU ${sku} (No Content)`);
        } else {
          const v3Data = await v3SearchResponse.json();
          console.log(`  V3 Found ${v3Data.data?.length || 0} products for SKU ${sku}`);
          if (v3Data.data && v3Data.data.length > 0) {
            console.log(`  ✓ V3 Product found: "${v3Data.data[0].name}"`);
          }
        }
      } else {
        const errorText = await v3SearchResponse.text();
        console.log(`  V3 SKU Search Error: ${errorText.substring(0, 200)}`);
      }
      
      // Add delay to avoid rate limiting
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    
    // Try broader searches for partial SKU matches
    for (const partialSku of partialSearches) {
      console.log(`\n🔍 Searching for products containing: ${partialSku}`);
      
      // Search with keyword parameter
      const keywordSearchResponse = await fetch(
        `https://api.bigcommerce.com/stores/${storeHash}/v2/products?keyword=${encodeURIComponent(partialSku)}&limit=5`,
        { headers }
      );
      
      console.log(`  Keyword Search Status: ${keywordSearchResponse.status}`);
      
      if (keywordSearchResponse.ok && keywordSearchResponse.status !== 204) {
        const keywordData = await keywordSearchResponse.json();
        console.log(`  Found ${keywordData.length} products containing '${partialSku}'`);
        keywordData.forEach((product: any) => {
          console.log(`    - SKU: ${product.sku} | Name: ${product.name.substring(0, 50)}...`);
        });
      }
      
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    
    console.log('\n📊 Checking if products might be inactive/archived...');
    
    // Check if we can find products by searching for similar patterns in names
    const productNameSearches = ['Contour Next', 'Conni', 'JOBST', 'Accu-Chek'];
    
    for (const nameSearch of productNameSearches) {
      console.log(`\nSearching for products named like: ${nameSearch}`);
      
      const nameSearchResponse = await fetch(
        `https://api.bigcommerce.com/stores/${storeHash}/v2/products?keyword=${encodeURIComponent(nameSearch)}&limit=3`,
        { headers }
      );
      
      if (nameSearchResponse.ok && nameSearchResponse.status !== 204) {
        const nameData = await nameSearchResponse.json();
        console.log(`  Found ${nameData.length} products with '${nameSearch}' in name:`);
        nameData.forEach((product: any) => {
          console.log(`    - SKU: ${product.sku} | Name: ${product.name}`);
        });
      }
      
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    
  } catch (error) {
    console.error('❌ Error testing BigCommerce API:', error);
  }
}

testBigCommerceAPI();