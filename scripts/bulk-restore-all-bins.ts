#!/usr/bin/env tsx

/**
 * Bulk restore ALL bin picking numbers from BigCommerce V2 API
 * This will sync all existing products to have their proper bin numbers
 */

import { db } from "../server/db";
import { sql } from "drizzle-orm";

async function bulkRestoreAllBins() {
  try {
    console.log('🔧 Bulk restoring ALL bin picking numbers from BigCommerce...');
    
    const storeHash = process.env.BIGCOMMERCE_STORE_HASH;
    const accessToken = process.env.BIGCOMMERCE_ACCESS_TOKEN;
    
    const headers = {
      'X-Auth-Token': accessToken!,
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    };

    // Get all products that need bin number updates (all products really)
    const productsQuery = `
      SELECT bigcommerce_id, sku, name
      FROM products 
      WHERE bigcommerce_id IS NOT NULL 
      ORDER BY bigcommerce_id::int
    `;

    const result = await db.execute(sql.raw(productsQuery));
    const allProducts = result.rows.map((row: any) => ({
      bigcommerceId: row.bigcommerce_id,
      sku: row.sku,
      name: row.name
    }));

    console.log(`Processing ${allProducts.length} products for bin number updates`);

    let processed = 0;
    let updated = 0;
    let foundBins = 0;
    let batchCount = 0;

    // Process in batches to manage API rate limits
    const batchSize = 50;
    for (let i = 0; i < allProducts.length; i += batchSize) {
      batchCount++;
      const batch = allProducts.slice(i, i + batchSize);
      
      console.log(`\n📦 BATCH ${batchCount}: Processing products ${i + 1}-${Math.min(i + batchSize, allProducts.length)} of ${allProducts.length}`);
      
      let batchUpdated = 0;
      let batchBins = 0;
      
      for (const product of batch) {
        try {
          processed++;
          
          // Get product data from BigCommerce V2 API
          const productResponse = await fetch(
            `https://api.bigcommerce.com/stores/${storeHash}/v2/products/${product.bigcommerceId}`,
            { headers }
          );
          
          if (!productResponse.ok) {
            if (productResponse.status !== 404) {
              console.log(`   ❌ API error for ${product.bigcommerceId}: ${productResponse.status}`);
            }
            continue;
          }
          
          const bcProduct = await productResponse.json();
          
          // Update the product with bin picking number (even if null/empty)
          const binValue = bcProduct.bin_picking_number || null;
          const escapedBin = binValue ? `'${binValue.replace(/'/g, "''")}'` : 'NULL';
          
          const updateQuery = `
            UPDATE products 
            SET bin_picking_number = ${escapedBin}, 
                last_synced_at = NOW(),
                updated_at = NOW()
            WHERE bigcommerce_id = '${product.bigcommerceId}'
          `;
          
          await db.execute(sql.raw(updateQuery));
          updated++;
          batchUpdated++;
          
          if (binValue) {
            foundBins++;
            batchBins++;
            if (batchBins <= 5) { // Show first few per batch
              console.log(`   ✅ ${product.sku}: "${binValue}"`);
            }
          }
          
        } catch (error) {
          console.error(`   ❌ Error updating ${product.bigcommerceId}:`, error.message || error);
        }
      }
      
      console.log(`   Batch ${batchCount}: Updated ${batchUpdated} products (${batchBins} with bins)`);
      
      // Rate limiting between batches
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    
    console.log(`\n📊 BULK RESTORE COMPLETE:`);
    console.log(`✅ Products processed: ${processed}`);
    console.log(`✅ Products updated: ${updated}`);
    console.log(`✅ Bin numbers found: ${foundBins}`);
    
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
    
    console.log(`\n🏢 FINAL DATABASE STATS:`);
    console.log(`Total products: ${stats.total_products}`);
    console.log(`Products with bins: ${stats.with_bins} (${stats.percentage}%)`);
    
    // Test key SKUs to verify restoration
    console.log(`\n🔍 VERIFYING KEY SKUS:`);
    const testSKUs = ['195-GEN', '195-HCC', '8744', '1485', '16903', '430163', '10743', '2257610'];
    
    for (const testSku of testSKUs) {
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
    
    // Show some examples of products with bin numbers
    const examplesQuery = `
      SELECT sku, bin_picking_number
      FROM products 
      WHERE bin_picking_number IS NOT NULL 
        AND bin_picking_number != ''
      ORDER BY updated_at DESC
      LIMIT 15
    `;
    
    const examplesResult = await db.execute(sql.raw(examplesQuery));
    console.log(`\n📋 RECENT BIN NUMBER EXAMPLES:`);
    for (const example of examplesResult.rows) {
      console.log(`   ${example.sku}: "${example.bin_picking_number}"`);
    }
    
  } catch (error) {
    console.error('❌ Bulk restore failed:', error);
  }
}

bulkRestoreAllBins();