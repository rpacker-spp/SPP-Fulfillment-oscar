#!/usr/bin/env tsx

/**
 * Comprehensive sync of ALL product variations to capture missing bin picking numbers
 * This will fix the root cause: variation SKUs not being synced with bin picking data
 */

import { db } from "../server/db";
import { sql } from "drizzle-orm";

async function syncAllVariations() {
  try {
    console.log('🔧 Starting comprehensive variation sync for ALL products...');
    
    const storeHash = process.env.BIGCOMMERCE_STORE_HASH;
    const accessToken = process.env.BIGCOMMERCE_ACCESS_TOKEN;
    
    const headers = {
      'X-Auth-Token': accessToken!,
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    };

    // Get all main product IDs from our database to check their variations
    const productsQuery = `
      SELECT DISTINCT bigcommerce_id 
      FROM products 
      WHERE bigcommerce_id IS NOT NULL 
        AND bigcommerce_id < 10000  -- Only main products (variations have higher IDs)
      ORDER BY bigcommerce_id
      LIMIT 100  -- Process more products
    `;

    const result = await db.execute(sql.raw(productsQuery));
    const productIds = result.rows.map((row: any) => row.bigcommerce_id);

    console.log(`Found ${productIds.length} main products to check for variations`);

    let totalVariationsAdded = 0;
    let totalProductsChecked = 0;
    let totalErrors = 0;

    for (const productId of productIds) {
      try {
        totalProductsChecked++;
        console.log(`\n[${totalProductsChecked}/${productIds.length}] Checking Product ID: ${productId}`);
        
        // Get product variations using V3 API
        const variationsResponse = await fetch(
          `https://api.bigcommerce.com/stores/${storeHash}/v3/catalog/products/${productId}/variants`,
          { headers }
        );
        
        if (!variationsResponse.ok) {
          if (variationsResponse.status !== 404) {
            console.log(`   ❌ API error: ${variationsResponse.status}`);
            totalErrors++;
          }
          continue;
        }
        
        const variationsData = await variationsResponse.json();
        const variations = variationsData.data || [];
        
        if (variations.length === 0) {
          console.log(`   No variations found`);
          continue;
        }
        
        console.log(`   Found ${variations.length} variations`);
        
        // Get main product data for naming
        const productResponse = await fetch(
          `https://api.bigcommerce.com/stores/${storeHash}/v2/products/${productId}`,
          { headers }
        );
        
        let mainProduct: any = null;
        if (productResponse.ok) {
          mainProduct = await productResponse.json();
        }
        
        // Process each variation
        let variationsAddedForProduct = 0;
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
            
            if (variation.bin_picking_number) {
              console.log(`     ✅ Added variation: SKU="${variation.sku}", Bin="${variation.bin_picking_number}"`);
            }
            
            totalVariationsAdded++;
            variationsAddedForProduct++;
            
          } catch (error) {
            console.error(`     ❌ Error adding variation ${variation.sku}:`, error);
            totalErrors++;
          }
        }
        
        if (variationsAddedForProduct > 0) {
          console.log(`   Added ${variationsAddedForProduct} new variations`);
        }
        
        // Rate limiting
        await new Promise(resolve => setTimeout(resolve, 300));
        
      } catch (error) {
        console.error(`❌ Error processing product ${productId}:`, error);
        totalErrors++;
      }
    }
    
    console.log(`\n📊 VARIATION SYNC COMPLETE:`);
    console.log(`✅ Products checked: ${totalProductsChecked}`);
    console.log(`✅ Variations added: ${totalVariationsAdded}`);
    console.log(`❌ Errors: ${totalErrors}`);
    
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
    
  } catch (error) {
    console.error('❌ Variation sync failed:', error);
  }
}

syncAllVariations();