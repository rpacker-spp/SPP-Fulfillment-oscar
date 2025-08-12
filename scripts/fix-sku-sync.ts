#!/usr/bin/env tsx

/**
 * Fix SKU synchronization by using product IDs from orders to get correct SKU/bin data
 */

import { db } from "../server/db";
import { sql } from "drizzle-orm";

async function fixSkuSync() {
  try {
    console.log('🔧 Fixing SKU synchronization using product IDs from orders...');
    
    const storeHash = process.env.BIGCOMMERCE_STORE_HASH;
    const accessToken = process.env.BIGCOMMERCE_ACCESS_TOKEN;
    
    const headers = {
      'X-Auth-Token': accessToken!,
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    };

    // Get all unique product IDs from orders that have "missing" SKUs
    const productIdQuery = `
      WITH order_items AS (
        SELECT DISTINCT
          jsonb_array_elements(o.items::jsonb) as item
        FROM orders o
      )
      SELECT DISTINCT
        item->>'product_id' as product_id,
        item->>'sku' as order_sku,
        item->>'name' as product_name
      FROM order_items
      WHERE (item->>'product_id') IS NOT NULL
        AND (item->>'sku') NOT IN (SELECT sku FROM products WHERE sku IS NOT NULL)
      LIMIT 20
    `;

    const result = await db.execute(sql.raw(productIdQuery));
    const productData = result.rows.map((row: any) => ({
      productId: row.product_id,
      orderSku: row.order_sku,
      productName: row.product_name
    }));

    console.log(`Found ${productData.length} products to sync by product ID:`);

    let syncedCount = 0;
    let errorCount = 0;

    for (const item of productData) {
      try {
        console.log(`\n📦 Syncing Product ID: ${item.productId} (Order SKU: ${item.orderSku})`);
        
        // Fetch the real product data from BigCommerce
        const response = await fetch(
          `https://api.bigcommerce.com/stores/${storeHash}/v2/products/${item.productId}`,
          { headers }
        );
        
        if (!response.ok) {
          console.log(`   ❌ API Error: ${response.status} ${response.statusText}`);
          errorCount++;
          continue;
        }
        
        const bcProduct = await response.json();
        
        console.log(`   ✓ Real SKU: "${bcProduct.sku}" (was "${item.orderSku}" in orders)`);
        console.log(`   ✓ Bin: "${bcProduct.bin_picking_number || 'NOT SET'}"`);
        
        // Check if this product already exists with correct SKU
        const existingQuery = `SELECT COUNT(*) as count FROM products WHERE bigcommerce_id = '${bcProduct.id}'`;
        const existingResult = await db.execute(sql.raw(existingQuery));
        const exists = parseInt(existingResult.rows[0].count) > 0;
        
        if (exists) {
          console.log(`   ⚠️  Product already exists in database, skipping`);
          continue;
        }
        
        // Insert the product with correct data
        const escapedName = bcProduct.name.replace(/'/g, "''");
        const escapedSku = bcProduct.sku.replace(/'/g, "''");
        const escapedDesc = (bcProduct.description || '').replace(/'/g, "''");
        const binPickingNum = bcProduct.bin_picking_number ? `'${bcProduct.bin_picking_number.replace(/'/g, "''")}'` : 'NULL';
        
        const insertQuery = `
          INSERT INTO products (
            bigcommerce_id, name, sku, description, price, sale_price, 
            inventory_level, upc, gtin, bin_picking_number, images, 
            custom_url, variant_options, last_synced_at, 
            bigcommerce_modified_at, is_active, created_at, updated_at
          ) VALUES (
            '${bcProduct.id}', 
            '${escapedName}', 
            '${escapedSku}',
            '${escapedDesc}', 
            '${bcProduct.price?.toString() || '0'}', 
            ${bcProduct.sale_price ? `'${bcProduct.sale_price.toString()}'` : 'NULL'}, 
            '${bcProduct.inventory_level || 0}', 
            ${bcProduct.upc ? `'${bcProduct.upc}'` : 'NULL'}, 
            ${bcProduct.gtin ? `'${bcProduct.gtin}'` : 'NULL'}, 
            ${binPickingNum}, 
            '${JSON.stringify(bcProduct.images || []).replace(/'/g, "''")}',
            ${bcProduct.custom_url ? `'${bcProduct.custom_url}'` : 'NULL'}, 
            '${JSON.stringify(bcProduct.variant_options || []).replace(/'/g, "''")}',
            NOW(), 
            ${bcProduct.date_modified ? `'${bcProduct.date_modified}'` : 'NULL'}, 
            ${bcProduct.is_visible || false}, 
            NOW(), 
            NOW()
          )
        `;
        
        await db.execute(sql.raw(insertQuery));
        
        console.log(`   ✅ Successfully added to database with correct SKU`);
        syncedCount++;
        
        await new Promise(resolve => setTimeout(resolve, 300));
        
      } catch (error) {
        console.error(`   ❌ Error syncing product ${item.productId}:`, error);
        errorCount++;
      }
    }
    
    console.log(`\n📊 SYNC RESULTS:`);
    console.log(`✅ Successfully synced: ${syncedCount} products`);
    console.log(`❌ Errors: ${errorCount} products`);
    
    // Now show the updated bin picking coverage
    console.log(`\n🏢 Updated bin picking coverage:`);
    const coverageQuery = `
      SELECT 
        COUNT(*) as total_products,
        COUNT(CASE WHEN bin_picking_number IS NOT NULL AND bin_picking_number != '' THEN 1 END) as with_bins
      FROM products
    `;
    
    const coverageResult = await db.execute(sql.raw(coverageQuery));
    const coverage = coverageResult.rows[0];
    const percentage = Math.round((parseInt(coverage.with_bins) / parseInt(coverage.total_products)) * 100);
    
    console.log(`Total products: ${coverage.total_products}`);
    console.log(`Products with bins: ${coverage.with_bins} (${percentage}%)`);
    
  } catch (error) {
    console.error('❌ Error during SKU sync fix:', error);
  }
}

fixSkuSync();