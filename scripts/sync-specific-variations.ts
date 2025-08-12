#!/usr/bin/env tsx

/**
 * Focused sync for specific known working variations
 * Target: Product ID 746 (Contour Next) which we know has variations 195-GEN and 195-HCC
 */

import { db } from "../server/db";
import { sql } from "drizzle-orm";

async function syncSpecificVariations() {
  try {
    console.log('🎯 Syncing specific known variations...');
    
    const storeHash = process.env.BIGCOMMERCE_STORE_HASH;
    const accessToken = process.env.BIGCOMMERCE_ACCESS_TOKEN;
    
    const headers = {
      'X-Auth-Token': accessToken!,
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    };

    // Known working products with variations
    const targetProducts = [
      { id: 746, expectedVariations: ['195-GEN', '195-HCC'] },
      { id: 2729, expectedVariations: ['11083'] }, 
      { id: 5880, expectedVariations: ['11966'] }
    ];

    let totalAdded = 0;

    for (const target of targetProducts) {
      console.log(`\n📦 Processing Product ID: ${target.id}`);
      
      // Get main product
      const productResponse = await fetch(
        `https://api.bigcommerce.com/stores/${storeHash}/v2/products/${target.id}`,
        { headers }
      );
      
      if (!productResponse.ok) {
        console.log(`   ❌ Product not found: ${productResponse.status}`);
        continue;
      }
      
      const mainProduct = await productResponse.json();
      console.log(`   ✓ Main Product: "${mainProduct.name}"`);
      
      // Get variations
      const variationsResponse = await fetch(
        `https://api.bigcommerce.com/stores/${storeHash}/v3/catalog/products/${target.id}/variants`,
        { headers }
      );
      
      if (!variationsResponse.ok) {
        console.log(`   ❌ Variations error: ${variationsResponse.status}`);
        continue;
      }
      
      const variationsData = await variationsResponse.json();
      const variations = variationsData.data || [];
      
      console.log(`   Found ${variations.length} variations:`);
      
      for (const variation of variations) {
        try {
          // Check if already exists
          const existsQuery = `SELECT COUNT(*) as count FROM products WHERE sku = '${variation.sku.replace(/'/g, "''")}'`;
          const existsResult = await db.execute(sql.raw(existsQuery));
          const exists = parseInt(existsResult.rows[0].count) > 0;
          
          if (exists) {
            console.log(`     ⚠️ SKU "${variation.sku}" already exists`);
            continue;
          }
          
          // Create variation description
          let variantDescription = 'Variation';
          if (variation.option_values && variation.option_values.length > 0) {
            variantDescription = variation.option_values
              .map((opt: any) => `${opt.option_display_name}: ${opt.label}`)
              .join(', ');
          }
          
          // Use a simple integer for bigcommerce_id (just the variation ID)
          const bigcommerceId = variation.id.toString();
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
              '${bigcommerceId}',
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
          
          console.log(`     ✅ Added: SKU="${variation.sku}", Bin="${variation.bin_picking_number || 'NOT SET'}"`);
          totalAdded++;
          
        } catch (error) {
          console.error(`     ❌ Error adding variation ${variation.sku}:`, error);
        }
      }
      
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    
    console.log(`\n📊 Results: ${totalAdded} variations added successfully`);
    
    // Test our target SKUs
    console.log(`\n🔍 Testing target SKUs:`);
    for (const testSku of ['195-GEN', '195-HCC', '11083', '11966']) {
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
    console.error('❌ Sync failed:', error);
  }
}

syncSpecificVariations();