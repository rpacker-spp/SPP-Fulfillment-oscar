#!/usr/bin/env tsx

/**
 * Restore bin picking numbers for products that should have them
 * This fixes any data corruption that may have occurred during sync
 */

import { db } from "../server/db";
import { sql } from "drizzle-orm";

async function restoreBinNumbers() {
  try {
    console.log('🔧 Restoring bin picking numbers from BigCommerce...');
    
    const storeHash = process.env.BIGCOMMERCE_STORE_HASH;
    const accessToken = process.env.BIGCOMMERCE_ACCESS_TOKEN;
    
    const headers = {
      'X-Auth-Token': accessToken!,
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    };

    // Get products that should have bin picking numbers but are missing them
    const productsQuery = `
      SELECT bigcommerce_id, sku, name
      FROM products 
      WHERE bigcommerce_id IS NOT NULL 
        AND bigcommerce_id::int < 10000
        AND (bin_picking_number IS NULL OR bin_picking_number = '')
      ORDER BY bigcommerce_id::int
      LIMIT 100
    `;

    const result = await db.execute(sql.raw(productsQuery));
    const productsToUpdate = result.rows.map((row: any) => ({
      bigcommerceId: row.bigcommerce_id,
      sku: row.sku,
      name: row.name
    }));

    console.log(`Found ${productsToUpdate.length} products missing bin picking numbers`);

    let updated = 0;
    let foundBins = 0;

    for (const product of productsToUpdate) {
      try {
        // Get product data from BigCommerce V2 API (has bin_picking_number field)
        const productResponse = await fetch(
          `https://api.bigcommerce.com/stores/${storeHash}/v2/products/${product.bigcommerceId}`,
          { headers }
        );
        
        if (!productResponse.ok) {
          console.log(`   ⚠️ Product ${product.bigcommerceId} not found in BigCommerce`);
          continue;
        }
        
        const bcProduct = await productResponse.json();
        
        if (bcProduct.bin_picking_number) {
          const escapedBin = bcProduct.bin_picking_number.replace(/'/g, "''");
          const updateQuery = `
            UPDATE products 
            SET bin_picking_number = '${escapedBin}', updated_at = NOW()
            WHERE bigcommerce_id = '${product.bigcommerceId}'
          `;
          
          await db.execute(sql.raw(updateQuery));
          updated++;
          foundBins++;
          console.log(`   ✅ Updated ${product.sku}: "${bcProduct.bin_picking_number}"`);
        } else {
          updated++;
          if (updated % 10 === 0) {
            console.log(`   Processed ${updated} products...`);
          }
        }
        
        // Rate limiting
        await new Promise(resolve => setTimeout(resolve, 200));
        
      } catch (error) {
        console.error(`   ❌ Error updating product ${product.bigcommerceId}:`, error.message || error);
      }
    }
    
    console.log(`\n📊 RESTORE RESULTS:`);
    console.log(`✅ Products processed: ${updated}`);
    console.log(`✅ Bin numbers restored: ${foundBins}`);
    
    // Show updated statistics
    const statsQuery = `
      SELECT 
        COUNT(*) as total_products,
        COUNT(CASE WHEN bin_picking_number IS NOT NULL AND bin_picking_number != '' THEN 1 END) as with_bins,
        ROUND((COUNT(CASE WHEN bin_picking_number IS NOT NULL AND bin_picking_number != '' THEN 1 END)::numeric / COUNT(*)::numeric) * 100, 1) as percentage
      FROM products
    `;
    
    const statsResult = await db.execute(sql.raw(statsQuery));
    const stats = statsResult.rows[0];
    
    console.log(`\n🏢 UPDATED DATABASE STATS:`);
    console.log(`Total products: ${stats.total_products}`);
    console.log(`Products with bins: ${stats.with_bins} (${stats.percentage}%)`);
    
    // Verify our key SKUs
    console.log(`\n🔍 Verifying key SKUs:`);
    const testSKUs = ['195-GEN', '195-HCC', '8744', '1485', '16903', '430163'];
    
    for (const testSku of testSKUs) {
      const testQuery = `SELECT sku, bin_picking_number FROM products WHERE sku = '${testSku}'`;
      const testResult = await db.execute(sql.raw(testQuery));
      
      if (testResult.rows.length > 0) {
        const product = testResult.rows[0];
        console.log(`   ${testSku}: "${product.bin_picking_number || 'NOT SET'}"`);
      } else {
        console.log(`   ${testSku}: NOT FOUND`);
      }
    }
    
  } catch (error) {
    console.error('❌ Restore failed:', error);
  }
}

restoreBinNumbers();