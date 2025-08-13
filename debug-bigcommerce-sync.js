// Debug script to test actual BigCommerce sync behavior
const storage = require('./server/storage.ts');

async function debugSync() {
  console.log('🔍 Debugging BigCommerce Sync Issue...\n');
  
  // Test API configuration
  console.log('API Configuration:');
  console.log('Store Hash:', process.env.BIGCOMMERCE_STORE_HASH?.substring(0, 8) + '...');
  console.log('Access Token:', process.env.BIGCOMMERCE_ACCESS_TOKEN ? 'Present' : 'Missing');
  console.log('Client ID:', process.env.BIGCOMMERCE_CLIENT_ID || 'Not set');
  
  // Test a specific product that should have bin numbers
  const testSku = '21924';
  console.log(`\n🔍 Testing product SKU: ${testSku}`);
  
  try {
    // Test direct BigCommerce API call
    const response = await fetch(`https://api.bigcommerce.com/stores/${process.env.BIGCOMMERCE_STORE_HASH}/v2/products?sku=${testSku}`, {
      headers: {
        'X-Auth-Token': process.env.BIGCOMMERCE_ACCESS_TOKEN,
        'Accept': 'application/json'
      }
    });
    
    if (response.ok) {
      const products = await response.json();
      console.log('✅ BigCommerce API Response:');
      if (products.length > 0) {
        const product = products[0];
        console.log('Product ID:', product.id);
        console.log('SKU:', product.sku);
        console.log('Name:', product.name);
        console.log('bin_picking_number:', JSON.stringify(product.bin_picking_number));
        console.log('Has custom_fields:', Array.isArray(product.custom_fields));
        if (product.custom_fields) {
          const binFields = product.custom_fields.filter(f => 
            f.name?.toLowerCase().includes('bin') || 
            f.name?.toLowerCase().includes('picking')
          );
          console.log('Bin-related custom fields:', binFields);
        }
      } else {
        console.log('❌ No products found for SKU:', testSku);
      }
    } else {
      console.log('❌ API Error:', response.status, response.statusText);
      const text = await response.text();
      console.log('Response:', text.substring(0, 200));
    }
    
  } catch (error) {
    console.error('❌ Error:', error.message);
  }
}

debugSync().catch(console.error);