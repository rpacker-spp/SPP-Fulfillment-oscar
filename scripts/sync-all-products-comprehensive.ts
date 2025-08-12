#!/usr/bin/env tsx

/**
 * Comprehensive sync of ALL products and their variations to maximize bin picking number coverage
 * This will process the entire product catalog in batches
 */

import { db } from "../server/db";
import { sql } from "drizzle-orm";

async function syncAllProductsComprehensive() {
  try {
    console.log('🔧 Starting COMPREHENSIVE sync of ALL products and variations...');
    
    const storeHash = process.env.BIGCOMMERCE_STORE_HASH;
    const accessToken = process.env.BIGCOMMERCE_ACCESS_TOKEN;
    
    const headers = {
      'X-Auth-Token': accessToken!,
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    };

    // Get ALL main product IDs from our database
    const productsQuery = `
      SELECT DISTINCT bigcommerce_id 
      FROM products 
      WHERE bigcommerce_id IS NOT NULL 
        AND bigcommerce_id < 50000  -- Include all reasonable product IDs
      ORDER BY bigcommerce_id
    `;

    const result = await db.execute(sql.raw(productsQuery));
    const productIds = result.rows.map((row: any) => row.bigcommerce_id);

    console.log(`Found ${productIds.length} main products to process for variations`);

    let totalVariationsAdded = 0;
    let totalProductsWithVariations = 0;
    let totalProductsChecked = 0;
    let totalErrors = 0;
    let batchCount = 0;

    // Process in batches to avoid API rate limits
    const batchSize = 25;
    for (let i = 0; i < productIds.length; i += batchSize) {
      batchCount++;
      const batch = productIds.slice(i, i + batchSize);
      
      console.log(`\n📦 BATCH ${batchCount}: Processing products ${i + 1}-${Math.min(i + batchSize, productIds.length)} of ${productIds.length}`);
      
      let batchVariationsAdded = 0;
      let batchProductsWithVariations = 0;
      
      for (const productId of batch) {
        try {
          totalProductsChecked++;
          
          // Get product variations using V3 API
          const variationsResponse = await fetch(
            `https://api.bigcommerce.com/stores/${storeHash}/v3/catalog/products/${productId}/variants`,
            { headers }
          );
          
          if (!variationsResponse.ok) {
            if (variationsResponse.status !== 404) {
              console.log(`   ❌ Product ${productId}: API error ${variationsResponse.status}`);
              totalErrors++;
            }
            continue;
          }
          
          const variationsData = await variationsResponse.json();
          const variations = variationsData.data || [];
          
          if (variations.length === 0) {
            continue; // No variations to process
          }
          
          console.log(`   Product ${productId}: Found ${variations.length} variations`);
          
          // Get main product data for naming
          let mainProduct: any = null;
          try {
            const productResponse = await fetch(
              `https://api.bigcommerce.com/stores/${storeHash}/v2/products/${productId}`,
              { headers }
            );
            if (productResponse.ok) {
              mainProduct = await productResponse.json();
            }
          } catch (error) {
            console.log(`   ⚠️ Could not get main product data for ${productId}`);
          }
          
          // Process each variation
          let variationsAddedForProduct = 0;
          let variationsWithBins = 0;
          
          for (const variation of variations) {
            try {
              // Check if this variation SKU already exists
              const existsQuery = `SELECT COUNT(*) as count FROM products WHERE sku = '${variation.sku.replace(/'/g, "''")}'`;
              const existsResult = await db.execute(sql.raw(existsQuery));
              const exists = parseInt(existsResult.rows[0].count) > 0;
              
              if (exists) {
                continue; // Skip existing variations
              }
              
              // Create variation description
              let variantDescription = 'Variation';
              if (variation.option_values && variation.option_values.length > 0) {
                variantDescription = variation.option_values
                  .map((opt: any) => `${opt.option_display_name}: ${opt.label}`)
                  .join(', ');
              }
              
              const productName = mainProduct ? mainProduct.name : `Product ${productId}`;
              const escapedName = `${productName} - ${variantDescription}`.replace(/'/g, "''");
              const escapedSku = variation.sku.replace(/'/g, "''");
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
                  '${variation.id}',
                  '${escapedName}',
                  '${escapedSku}',
                  '',
                  '${variation.price?.toString() || '0'}',
                  ${variation.sale_price ? `'${variation.sale_price.toString()}'` : 'NULL'},
                  '${variation.inventory_level || 0}',
                  ${variation.upc ? `'${variation.upc.replace(/'/g, "''")}'` : 'NULL'},
                  ${variation.gtin ? `'${variation.gtin.replace(/'/g, "''")}'` : 'NULL'},
                  ${binPickingNum},
                  '${JSON.stringify([]).replace(/'/g, "''")}',
                  NULL,
                  '${JSON.stringify(variation.option_values || []).replace(/'/g, "''")}',
                  NOW(),
                  NULL,
                  true,
                  NOW(),
                  NOW()
                )
              `;
              
              await db.execute(sql.raw(insertQuery));
              
              variationsAddedForProduct++;
              batchVariationsAdded++;
              totalVariationsAdded++;
              
              if (variation.bin_picking_number) {
                variationsWithBins++;
                if (variationsAddedForProduct <= 3) { // Show first few for each product
                  console.log(`     ✅ Added: SKU="${variation.sku}", Bin="${variation.bin_picking_number}"`);
                }
              }
              
            } catch (error) {
              console.error(`     ❌ Error adding variation ${variation.sku}:`, error.message || error);
              totalErrors++;
            }
          }
          
          if (variationsAddedForProduct > 0) {
            totalProductsWithVariations++;
            batchProductsWithVariations++;
            if (variationsAddedForProduct > 3) {
              console.log(`     ... and ${variationsAddedForProduct - 3} more variations (${variationsWithBins} with bins)`);
            }
          }
          
        } catch (error) {
          console.error(`❌ Error processing product ${productId}:`, error.message || error);
          totalErrors++;
        }
      }
      
      console.log(`   Batch ${batchCount}: Added ${batchVariationsAdded} variations from ${batchProductsWithVariations} products`);
      
      // Rate limiting between batches
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
    
    console.log(`\n📊 COMPREHENSIVE SYNC COMPLETE:`);
    console.log(`✅ Products checked: ${totalProductsChecked}`);
    console.log(`✅ Products with variations: ${totalProductsWithVariations}`);
    console.log(`✅ Total variations added: ${totalVariationsAdded}`);
    console.log(`❌ Total errors: ${totalErrors}`);
    
    // Show final updated statistics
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
    
    // Show some examples of variation SKUs we found
    const examplesQuery = `
      SELECT sku, bin_picking_number, name
      FROM products 
      WHERE bin_picking_number IS NOT NULL 
        AND bin_picking_number != ''
        AND (sku ~ '-' OR sku ~ '[A-Z]' OR LENGTH(sku) > 6)
      ORDER BY created_at DESC
      LIMIT 10
    `;
    
    const examplesResult = await db.execute(sql.raw(examplesQuery));
    console.log(`\n🔍 RECENT VARIATION EXAMPLES:`);
    for (const example of examplesResult.rows) {
      console.log(`   ${example.sku}: "${example.bin_picking_number}"`);
    }
    
  } catch (error) {
    console.error('❌ Comprehensive sync failed:', error);
  }
}

syncAllProductsComprehensive();