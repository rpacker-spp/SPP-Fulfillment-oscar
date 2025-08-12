#!/usr/bin/env tsx

/**
 * Targeted sync to find the specific SKUs that appear in orders but don't exist in products
 * This addresses the immediate business need first
 */

import { db } from "../server/db";
import { sql } from "drizzle-orm";

async function syncMissingOrderSKUs() {
  try {
    console.log('🎯 Syncing missing SKUs that appear in orders...');
    
    const storeHash = process.env.BIGCOMMERCE_STORE_HASH;
    const accessToken = process.env.BIGCOMMERCE_ACCESS_TOKEN;
    
    const headers = {
      'X-Auth-Token': accessToken!,
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    };

    // Get all SKUs from orders that don't exist in our products table
    const missingSkusQuery = `
      WITH order_skus AS (
        SELECT DISTINCT
          jsonb_array_elements(o.items::jsonb)->>'sku' as sku,
          (jsonb_array_elements(o.items::jsonb)->>'product_id')::int as product_id,
          jsonb_array_elements(o.items::jsonb)->>'name' as product_name
        FROM orders o
        WHERE o.items IS NOT NULL
      )
      SELECT DISTINCT sku, product_id, product_name
      FROM order_skus
      WHERE sku IS NOT NULL 
        AND sku NOT IN (SELECT sku FROM products WHERE sku IS NOT NULL)
        AND product_id IS NOT NULL
      ORDER BY product_id
      LIMIT 100
    `;

    const result = await db.execute(sql.raw(missingSkusQuery));
    const missingSKUs = result.rows.map((row: any) => ({
      sku: row.sku,
      productId: row.product_id,
      productName: row.product_name
    }));

    console.log(`Found ${missingSKUs.length} missing SKUs from orders`);

    let totalAdded = 0;
    let totalErrors = 0;
    let skusWithBins = 0;

    // Group by product ID to minimize API calls
    const productGroups: { [key: string]: any[] } = {};
    missingSKUs.forEach(item => {
      if (!productGroups[item.productId]) {
        productGroups[item.productId] = [];
      }
      productGroups[item.productId].push(item);
    });

    for (const [productId, items] of Object.entries(productGroups)) {
      try {
        console.log(`\n📦 Processing Product ID: ${productId} (${items.length} missing SKUs)`);
        
        // Get product variations
        const variationsResponse = await fetch(
          `https://api.bigcommerce.com/stores/${storeHash}/v3/catalog/products/${productId}/variants`,
          { headers }
        );
        
        if (!variationsResponse.ok) {
          console.log(`   ❌ Variations error: ${variationsResponse.status}`);
          continue;
        }
        
        const variationsData = await variationsResponse.json();
        const variations = variationsData.data || [];
        
        if (variations.length === 0) {
          console.log(`   No variations found`);
          continue;
        }

        // Get main product for naming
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
          console.log(`   ⚠️ Could not get main product data`);
        }
        
        // Match variations to missing SKUs
        for (const item of items) {
          const matchingVariation = variations.find((v: any) => v.sku === item.sku);
          
          if (!matchingVariation) {
            console.log(`   ⚠️ SKU "${item.sku}" not found in variations`);
            continue;
          }
          
          try {
            // Create variation description
            let variantDescription = 'Variation';
            if (matchingVariation.option_values && matchingVariation.option_values.length > 0) {
              variantDescription = matchingVariation.option_values
                .map((opt: any) => `${opt.option_display_name}: ${opt.label}`)
                .join(', ');
            }
            
            const productName = mainProduct ? mainProduct.name : item.productName;
            const escapedName = `${productName} - ${variantDescription}`.replace(/'/g, "''");
            const escapedSku = matchingVariation.sku.replace(/'/g, "''");
            const binPickingNum = matchingVariation.bin_picking_number ? 
              `'${matchingVariation.bin_picking_number.replace(/'/g, "''")}'` : 'NULL';
            
            // Insert the missing SKU as a product
            const insertQuery = `
              INSERT INTO products (
                bigcommerce_id, name, sku, description, price, sale_price, 
                inventory_level, upc, gtin, bin_picking_number, images, 
                custom_url, variant_options, last_synced_at, 
                bigcommerce_modified_at, is_active, created_at, updated_at
              ) VALUES (
                '${matchingVariation.id}',
                '${escapedName}',
                '${escapedSku}',
                '',
                '${matchingVariation.price?.toString() || '0'}',
                ${matchingVariation.sale_price ? `'${matchingVariation.sale_price.toString()}'` : 'NULL'},
                '${matchingVariation.inventory_level || 0}',
                ${matchingVariation.upc ? `'${matchingVariation.upc.replace(/'/g, "''")}'` : 'NULL'},
                ${matchingVariation.gtin ? `'${matchingVariation.gtin.replace(/'/g, "''")}'` : 'NULL'},
                ${binPickingNum},
                '[]',
                NULL,
                '${JSON.stringify(matchingVariation.option_values || []).replace(/'/g, "''")}',
                NOW(),
                NULL,
                true,
                NOW(),
                NOW()
              )
            `;
            
            await db.execute(sql.raw(insertQuery));
            
            totalAdded++;
            if (matchingVariation.bin_picking_number) {
              skusWithBins++;
              console.log(`   ✅ Added: SKU="${matchingVariation.sku}", Bin="${matchingVariation.bin_picking_number}"`);
            } else {
              console.log(`   ✅ Added: SKU="${matchingVariation.sku}", Bin=NOT SET`);
            }
            
          } catch (error) {
            console.error(`   ❌ Error adding SKU ${item.sku}:`, error.message || error);
            totalErrors++;
          }
        }
        
        // Rate limiting
        await new Promise(resolve => setTimeout(resolve, 400));
        
      } catch (error) {
        console.error(`❌ Error processing product ${productId}:`, error.message || error);
        totalErrors++;
      }
    }
    
    console.log(`\n📊 TARGETED SYNC RESULTS:`);
    console.log(`✅ SKUs added: ${totalAdded}`);
    console.log(`✅ SKUs with bins: ${skusWithBins}`);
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
    
    // Test our target SKUs to see if they're resolved
    console.log(`\n🔍 Testing key missing SKUs:`);
    const testSKUs = ['10743', '2257610', '77400-29', '5164-GE', '1485', '16903'];
    
    for (const testSku of testSKUs) {
      const testQuery = `SELECT sku, bin_picking_number FROM products WHERE sku = '${testSku}'`;
      const testResult = await db.execute(sql.raw(testQuery));
      
      if (testResult.rows.length > 0) {
        const product = testResult.rows[0];
        console.log(`   ✅ ${testSku}: Bin="${product.bin_picking_number || 'NOT SET'}"`);
      } else {
        console.log(`   ❌ Still missing: ${testSku}`);
      }
    }
    
  } catch (error) {
    console.error('❌ Targeted sync failed:', error);
  }
}

syncMissingOrderSKUs();