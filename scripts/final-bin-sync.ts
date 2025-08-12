#!/usr/bin/env tsx

/**
 * Final targeted sync for remaining key SKUs that still need bin picking numbers
 * Uses both direct product lookup and custom fields search
 */

import { db } from "../server/db";
import { sql } from "drizzle-orm";

async function finalBinSync() {
  try {
    console.log('🎯 Final sync for remaining key SKUs...');
    
    const storeHash = process.env.BIGCOMMERCE_STORE_HASH;
    const accessToken = process.env.BIGCOMMERCE_ACCESS_TOKEN;
    
    const headers = {
      'X-Auth-Token': accessToken!,
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    };

    // Key SKUs that we need to resolve
    const targetSKUs = ['8744', '1485', '16903', '430163', '10743', '2257610'];
    
    console.log(`Targeting ${targetSKUs.length} key SKUs for bin number lookup`);

    let resolved = 0;

    for (const targetSKU of targetSKUs) {
      try {
        console.log(`\n🔍 Processing SKU: ${targetSKU}`);
        
        // First, check if it exists in our database
        const existsQuery = `SELECT bigcommerce_id, sku, name FROM products WHERE sku = '${targetSKU}'`;
        const existsResult = await db.execute(sql.raw(existsQuery));
        
        if (existsResult.rows.length === 0) {
          console.log(`   ❌ SKU not found in local database`);
          
          // Try to find it by searching BigCommerce products by SKU
          const searchResponse = await fetch(
            `https://api.bigcommerce.com/stores/${storeHash}/v3/catalog/products?sku=${targetSKU}`,
            { headers }
          );
          
          if (searchResponse.ok) {
            const searchData = await searchResponse.json();
            if (searchData.data && searchData.data.length > 0) {
              console.log(`   ✅ Found in BigCommerce: Product ID ${searchData.data[0].id}`);
              // This would be a missing product we could add
            } else {
              console.log(`   ⚠️ Not found in BigCommerce either`);
            }
          }
          continue;
        }
        
        const product = existsResult.rows[0];
        console.log(`   ✅ Found locally: Product ID ${product.bigcommerce_id}`);
        
        // Get detailed product info from BigCommerce V3 API (has custom fields)
        const productResponse = await fetch(
          `https://api.bigcommerce.com/stores/${storeHash}/v3/catalog/products/${product.bigcommerce_id}?include=custom_fields`,
          { headers }
        );
        
        if (!productResponse.ok) {
          console.log(`   ❌ BigCommerce API error: ${productResponse.status}`);
          continue;
        }
        
        const bcProduct = await productResponse.json();
        const productData = bcProduct.data;
        
        // Check for bin picking number in custom fields
        let binPickingNumber = null;
        
        if (productData.custom_fields && productData.custom_fields.length > 0) {
          console.log(`   🔍 Checking ${productData.custom_fields.length} custom fields...`);
          
          const binField = productData.custom_fields.find((field: any) => 
            field.name && (
              field.name.toLowerCase().includes('bin') ||
              field.name.toLowerCase().includes('picking') ||
              field.name.toLowerCase().includes('location') ||
              field.name === 'Bin Picking Number'
            )
          );
          
          if (binField) {
            binPickingNumber = binField.value;
            console.log(`   ✅ Found bin in custom field "${binField.name}": "${binPickingNumber}"`);
          } else {
            console.log(`   ⚠️ No bin-related custom fields found`);
            // Show field names for debugging
            const fieldNames = productData.custom_fields.map((f: any) => f.name);
            console.log(`   Available fields: ${fieldNames.join(', ')}`);
          }
        }
        
        // Also check V2 API for bin_picking_number field
        const v2Response = await fetch(
          `https://api.bigcommerce.com/stores/${storeHash}/v2/products/${product.bigcommerce_id}`,
          { headers }
        );
        
        if (v2Response.ok) {
          const v2Product = await v2Response.json();
          if (v2Product.bin_picking_number && !binPickingNumber) {
            binPickingNumber = v2Product.bin_picking_number;
            console.log(`   ✅ Found bin in V2 API: "${binPickingNumber}"`);
          }
        }
        
        // Update the product if we found a bin number
        if (binPickingNumber) {
          const escapedBin = binPickingNumber.replace(/'/g, "''");
          const updateQuery = `
            UPDATE products 
            SET bin_picking_number = '${escapedBin}', updated_at = NOW()
            WHERE sku = '${targetSKU}'
          `;
          
          await db.execute(sql.raw(updateQuery));
          console.log(`   ✅ Updated SKU ${targetSKU} with bin: "${binPickingNumber}"`);
          resolved++;
        } else {
          console.log(`   ⚠️ No bin picking number found for SKU ${targetSKU}`);
        }
        
      } catch (error) {
        console.error(`   ❌ Error processing SKU ${targetSKU}:`, error.message || error);
      }
      
      // Rate limiting
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    
    console.log(`\n📊 FINAL SYNC RESULTS:`);
    console.log(`✅ SKUs resolved: ${resolved}/${targetSKUs.length}`);
    
    // Show final statistics
    const statsQuery = `
      SELECT 
        COUNT(*) as total_products,
        COUNT(CASE WHEN bin_picking_number IS NOT NULL AND bin_picking_number != '' THEN 1 END) as with_bins,
        ROUND((COUNT(CASE WHEN bin_picking_number IS NOT NULL AND bin_picking_number != '' THEN 1 END)::numeric / COUNT(*)::numeric) * 100, 1) as percentage
      FROM products
    `;
    
    const statsResult = await db.execute(sql.raw(statsQuery));
    const stats = statsResult.rows[0];
    
    console.log(`\n🏢 FINAL COVERAGE STATS:`);
    console.log(`Total products: ${stats.total_products}`);
    console.log(`Products with bins: ${stats.with_bins} (${stats.percentage}%)`);
    
    // Final verification of target SKUs
    console.log(`\n🔍 FINAL VERIFICATION:`);
    for (const testSku of targetSKUs) {
      const testQuery = `SELECT sku, bin_picking_number FROM products WHERE sku = '${testSku}'`;
      const testResult = await db.execute(sql.raw(testQuery));
      
      if (testResult.rows.length > 0) {
        const product = testResult.rows[0];
        const binStatus = product.bin_picking_number ? `"${product.bin_picking_number}"` : 'NOT SET';
        console.log(`   ${testSku}: ${binStatus}`);
      } else {
        console.log(`   ${testSku}: NOT FOUND`);
      }
    }
    
  } catch (error) {
    console.error('❌ Final sync failed:', error);
  }
}

finalBinSync();