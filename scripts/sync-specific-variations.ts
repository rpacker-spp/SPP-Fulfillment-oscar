#!/usr/bin/env tsx

/**
 * Focused sync for specific known working variations
 * Target: Product ID 746 (Contour Next) which we know has variations 195-GEN and 195-HCC
 */

import { db } from "../server/db";
import { products } from "../shared/schema";
import { eq, sql } from "drizzle-orm";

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
          // Check if already exists using Drizzle query builder
          const existingProducts = await db
            .select({ count: sql<number>`count(*)` })
            .from(products)
            .where(eq(products.sku, variation.sku));
          
          const exists = existingProducts[0]?.count > 0;
          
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
          
          // Insert variation as a product using Drizzle query builder
          await db.insert(products).values({
            bigcommerceId: variation.id,
            name: `${mainProduct.name} - ${variantDescription}`,
            sku: variation.sku,
            description: mainProduct.description || '',
            price: variation.price?.toString() || '0',
            salePrice: variation.sale_price?.toString() || null,
            inventoryLevel: variation.inventory_level || 0,
            upc: variation.upc || null,
            gtin: variation.gtin || null,
            binPickingNumber: variation.bin_picking_number || null,
            images: variation.image_url ? [{ url_standard: variation.image_url }] : [],
            customUrl: null,
            variantOptions: variation.option_values || [],
            lastSyncedAt: new Date(),
            bigcommerceModifiedAt: variation.date_modified ? new Date(variation.date_modified) : null,
            isActive: true,
            createdAt: new Date(),
            updatedAt: new Date(),
          });
          
          console.log(`     ✅ Added: SKU="${variation.sku}", Bin="${variation.bin_picking_number || 'NOT SET'}"`);
          totalAdded++;
          
        } catch (error) {
          console.error(`     ❌ Error adding variation ${variation.sku}:`, error);
        }
      }
      
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    
    console.log(`\n📊 Results: ${totalAdded} variations added successfully`);
    
    // Test our target SKUs using Drizzle query builder
    console.log(`\n🔍 Testing target SKUs:`);
    for (const testSku of ['195-GEN', '195-HCC', '11083', '11966']) {
      const testResult = await db
        .select({ sku: products.sku, binPickingNumber: products.binPickingNumber })
        .from(products)
        .where(eq(products.sku, testSku));
      
      if (testResult.length > 0) {
        const product = testResult[0];
        console.log(`   ✅ ${testSku}: Bin="${product.binPickingNumber || 'NOT SET'}"`);
      } else {
        console.log(`   ❌ Still missing: ${testSku}`);
      }
    }
    
  } catch (error) {
    console.error('❌ Sync failed:', error);
  }
}

syncSpecificVariations();
