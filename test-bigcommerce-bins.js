// Test script to check BigCommerce API response for bin picking numbers
import fetch from 'node-fetch';

const testProductIds = [1485, 16903, 21924, 11048, 19934]; // Products that should have bin numbers

async function testBigCommerceAPI() {
  const apiToken = process.env.BIGCOMMERCE_API_TOKEN;
  if (!apiToken) {
    console.error('BIGCOMMERCE_API_TOKEN not found in environment');
    return;
  }

  console.log('Testing BigCommerce API for bin picking numbers...\n');
  
  for (const productId of testProductIds) {
    try {
      const response = await fetch(`https://api.bigcommerce.com/stores/qh3lh7a5ge/v2/products/${productId}`, {
        headers: {
          'X-Auth-Token': apiToken,
          'Accept': 'application/json'
        }
      });

      if (!response.ok) {
        console.log(`❌ Product ${productId}: API Error ${response.status}`);
        continue;
      }

      const product = await response.json();
      
      console.log(`🔍 Product ${productId} (SKU: ${product.sku}):`);
      console.log(`   Name: ${product.name}`);
      console.log(`   bin_picking_number: "${product.bin_picking_number || 'EMPTY'}"`);
      console.log(`   binPickingNumber: "${product.binPickingNumber || 'EMPTY'}"`);
      
      if (product.custom_fields && product.custom_fields.length > 0) {
        const binField = product.custom_fields.find(field => 
          field.name?.toLowerCase().includes('bin') || 
          field.name?.toLowerCase().includes('picking') ||
          field.name?.toLowerCase() === 'location'
        );
        if (binField) {
          console.log(`   Found bin field in custom_fields: ${binField.name} = "${binField.value}"`);
        } else {
          console.log(`   No bin-related custom fields found`);
        }
      } else {
        console.log(`   No custom fields`);
      }
      console.log('');
      
    } catch (error) {
      console.log(`❌ Product ${productId}: Error - ${error.message}\n`);
    }
  }
}

testBigCommerceAPI().catch(console.error);