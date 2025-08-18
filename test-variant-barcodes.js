// Test script to check variant barcode data from BigCommerce
const https = require('https');

const STORE_HASH = process.env.BIGCOMMERCE_STORE_HASH;
const ACCESS_TOKEN = process.env.BIGCOMMERCE_ACCESS_TOKEN;

async function fetchFromBigCommerce(endpoint) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'api.bigcommerce.com',
      path: `/stores/${STORE_HASH}/v2/${endpoint}`,
      method: 'GET',
      headers: {
        'X-Auth-Token': ACCESS_TOKEN,
        'Content-Type': 'application/json'
      }
    };

    https.get(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          resolve([]);
        }
      });
    }).on('error', reject);
  });
}

async function testVariantBarcodes() {
  console.log('Testing variant barcode capture from BigCommerce...\n');
  
  // Get first few products with variants
  const products = await fetchFromBigCommerce('products?limit=5');
  
  for (const product of products) {
    if (product.has_options) {
      console.log(`\nProduct: ${product.name} (${product.sku})`);
      console.log(`  Parent UPC: ${product.upc || 'none'}`);
      console.log(`  Parent GTIN: ${product.gtin || 'none'}`);
      console.log(`  Parent MPN: ${product.mpn || 'none'}`);
      
      // Fetch variants
      const variants = await fetchFromBigCommerce(`products/${product.id}/variants`);
      
      if (variants.length > 0) {
        console.log(`  Variants (${variants.length}):`);
        for (const variant of variants.slice(0, 3)) { // Show first 3 variants
          console.log(`    - SKU: ${variant.sku}`);
          console.log(`      UPC: ${variant.upc || 'none'}`);
          console.log(`      GTIN: ${variant.gtin || 'none'}`);
          console.log(`      MPN: ${variant.mpn || 'none'}`);
          
          // Show all fields to see what's available
          const barcodeFields = Object.keys(variant).filter(k => 
            k.toLowerCase().includes('upc') || 
            k.toLowerCase().includes('gtin') || 
            k.toLowerCase().includes('ean') ||
            k.toLowerCase().includes('barcode')
          );
          if (barcodeFields.length > 0) {
            console.log(`      Other barcode fields: ${barcodeFields.join(', ')}`);
          }
        }
      }
      
      // Only test first product with variants
      break;
    }
  }
  
  // Now test searching for a specific barcode
  console.log('\n\nTesting barcode search for 0670875293090...');
  
  // Try V3 API for more comprehensive search
  const v3Options = {
    hostname: 'api.bigcommerce.com',
    path: `/stores/${STORE_HASH}/v3/catalog/variants?upc=0670875293090`,
    method: 'GET',
    headers: {
      'X-Auth-Token': ACCESS_TOKEN,
      'Content-Type': 'application/json'
    }
  };
  
  https.get(v3Options, (res) => {
    let data = '';
    res.on('data', chunk => data += chunk);
    res.on('end', () => {
      try {
        const result = JSON.parse(data);
        if (result.data && result.data.length > 0) {
          console.log('Found variant with this UPC!');
          console.log(JSON.stringify(result.data[0], null, 2));
        } else {
          console.log('No variant found with UPC 0670875293090');
        }
      } catch (e) {
        console.log('V3 API search failed:', e.message);
      }
    });
  });
}

testVariantBarcodes();