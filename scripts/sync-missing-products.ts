#!/usr/bin/env tsx

/**
 * Comprehensive sync for missing products including variations
 * This addresses the root cause: variation SKUs not being synced
 */

import { db } from "../server/db";
import { sql } from "drizzle-orm";

async function syncMissingProducts() {
  try {
    console.log('🔧 Starting comprehensive product variation sync...');
    
    const storeHash = process.env.BIGCOMMERCE_STORE_HASH;
    const accessToken = process.env.BIGCOMMERCE_ACCESS_TOKEN;
    
    const headers = {
      'X-Auth-Token': accessToken!,
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    };

    // Get all unique product IDs from orders where SKUs are not found in our products table
    const missingProductsQuery = `
      WITH order_items AS (
        SELECT DISTINCT
          (jsonb_array_elements(o.items::jsonb)->>'product_id')::int as product_id,
          jsonb_array_elements(o.items::jsonb)->>'sku' as order_sku,
          jsonb_array_elements(o.items::jsonb)->>'name' as product_name
        FROM orders o
        WHERE o.items IS NOT NULL
      )
      SELECT DISTINCT
        product_id,
        order_sku,
        product_name
      FROM order_items
      WHERE product_id IS NOT NULL
        AND order_sku NOT IN (SELECT sku FROM products WHERE sku IS NOT NULL)
      ORDER BY product_id
      LIMIT 50
    `;

    const result = await db.execute(sql.raw(missingProductsQuery));
    const missingProducts = result.rows.map((row: any) => ({
      productId: row.product_id,
      orderSku: row.order_sku,
      productName: row.product_name
    }));

    console.log(`Found ${missingProducts.length} products with missing variation SKUs`);

    let totalVariationsAdded = 0;
    let totalErrors = 0;

    for (const item of missingProducts) {
      try {
        console.log(`\n📦 Processing Product ID: ${item.productId} (Missing SKU: ${item.orderSku})`);
        
        // First, get the main product
        const productResponse = await fetch(
          `https://api.bigcommerce.com/stores/${storeHash}/v2/products/${item.productId}`,
          { headers }
        );
        
        if (!productResponse.ok) {
          console.log(`   ❌ Product not found: ${productResponse.status}`);
          totalErrors++;
          continue;
        }
        
        const mainProduct = await productResponse.json();
        console.log(`   ✓ Main Product: "${mainProduct.name}", SKU: "${mainProduct.sku}"`);
        
        // Get product variations using V3 API
        const variationsResponse = await fetch(
          `https://api.bigcommerce.com/stores/${storeHash}/v3/catalog/products/${item.productId}/variants`,
          { headers }
        );
        
        if (!variationsResponse.ok) {
          console.log(`   ❌ Variations API error: ${variationsResponse.status}`);
          totalErrors++;
          continue;
        }
        
        const variationsData = await variationsResponse.json();
        const variations = variationsData.data || [];
        
        console.log(`   Found ${variations.length} variations`);
        
        // Process each variation
        for (const variation of variations) {
          try {
            // Check if this variation SKU already exists in our database
            const existsQuery = `SELECT COUNT(*) as count FROM products WHERE sku = '${variation.sku.replace(/'/g, "''")}'`;
            const existsResult = await db.execute(sql.raw(existsQuery));
            const exists = parseInt(existsResult.rows[0].count) > 0;
            
            if (exists) {
              console.log(`     ⚠️ Variation SKU "${variation.sku}" already exists, skipping`);
              continue;
            }
            
            // Create variation description
            let variantDescription = 'Variation';
            if (variation.option_values && variation.option_values.length > 0) {
              variantDescription = variation.option_values
                .map((opt: any) => `${opt.option_display_name}: ${opt.label}`)
                .join(', ');
            }
            
            // Escape strings for SQL
            const escapedName = `${mainProduct.name} - ${variantDescription}`.replace(/'/g, "''");
            const escapedSku = variation.sku.replace(/'/g, "''");
            const escapedDesc = (mainProduct.description || '').replace(/'/g, "''");
            const binPickingNum = variation.bin_picking_number ? 
              `'${variation.bin_picking_number.replace(/'/g, "''")}'` : 'NULL';
            
            // Insert variation as a product
            const insertQuery = `
              INSERT INTO products (
                bigcommerce_id, name, sku, description, price, sale_price, 
                inventory_level, upc, gtin, bin_picking_number, images, 
                custom_url, variant_options, last_synced_at, 
                bigcommerce_modified_at, is_active, created_at, updated_at
              ) VALUES (
                '${item.productId}_var_${variation.id}',
                '${escapedName}',
                '${escapedSku}',
                '${escapedDesc}',
                '${variation.price?.toString() || '0'}',
                ${variation.sale_price ? `'${variation.sale_price.toString()}'` : 'NULL'},
                '${variation.inventory_level || 0}',
                ${variation.upc ? `'${variation.upc.replace(/'/g, "''")}'` : 'NULL'},
                ${variation.gtin ? `'${variation.gtin.replace(/'/g, "''")}'` : 'NULL'},
                ${binPickingNum},
                '${JSON.stringify(variation.image_url ? [{ url_standard: variation.image_url }] : []).replace(/'/g, "''")}',
                NULL,
                '${JSON.stringify(variation.option_values || []).replace(/'/g, "''")}',
                NOW(),
                ${variation.date_modified ? `'${variation.date_modified}'` : 'NULL'},
                true,
                NOW(),
                NOW()
              )
            `;
            
            await db.execute(sql.raw(insertQuery));
            
            console.log(`     ✅ Added variation: SKU="${variation.sku}", Bin="${variation.bin_picking_number || 'NOT SET'}"`);
            totalVariationsAdded++;
            
          } catch (error) {
            console.error(`     ❌ Error adding variation ${variation.sku}:`, error);
            totalErrors++;
          }
        }
        
        // Add delay to respect API rate limits
        await new Promise(resolve => setTimeout(resolve, 500));
        
      } catch (error) {
        console.error(`❌ Error processing product ${item.productId}:`, error);
        totalErrors++;
      }
    }
    
    console.log(`\n📊 SYNC COMPLETE:`);
    console.log(`✅ Variations added: ${totalVariationsAdded}`);
    console.log(`❌ Errors: ${totalErrors}`);
    
    // Show updated statistics
    const statsQuery = `
      SELECT 
        COUNT(*) as total_products,
        COUNT(CASE WHEN bin_picking_number IS NOT NULL AND bin_picking_number != '' THEN 1 END) as with_bins,
        COUNT(CASE WHEN sku ~ '^[0-9]+-[A-Z]+$' OR sku ~ '^[A-Z]+-' THEN 1 END) as variation_skus
      FROM products
    `;
    
    const statsResult = await db.execute(sql.raw(statsQuery));
    const stats = statsResult.rows[0];
    const binPercentage = Math.round((parseInt(stats.with_bins) / parseInt(stats.total_products)) * 100);
    
    console.log(`\n🏢 UPDATED DATABASE STATS:`);
    console.log(`Total products: ${stats.total_products}`);
    console.log(`Products with bins: ${stats.with_bins} (${binPercentage}%)`);
    console.log(`Variation SKUs: ${stats.variation_skus}`);
    
    // Test if our missing SKUs are now found
    console.log(`\n🔍 Testing if missing SKUs are now found:`);
    const testSKUs = ['195-GEN', '195-HCC', '10743', '2257610'];
    
    for (const testSku of testSKUs) {
      const testQuery = `SELECT sku, bin_picking_number FROM products WHERE sku = '${testSku}'`;
      const testResult = await db.execute(sql.raw(testQuery));
      
      if (testResult.rows.length > 0) {
        const product = testResult.rows[0];
        console.log(`   ✅ Found ${testSku}: Bin="${product.bin_picking_number || 'NOT SET'}"`);
      } else {
        console.log(`   ❌ Still missing: ${testSku}`);
      }
    }
    
  } catch (error) {
    console.error('❌ Sync failed:', error);
  }
}

syncMissingProducts();