#!/usr/bin/env tsx

/**
 * Analyze Missing Bin Picking Numbers
 * 
 * This script investigates why so many products are missing bin picking numbers
 * and tries alternative approaches to find them.
 */

import { db } from '../server/db';
import { products } from '../shared/schema';
import { sql, isNull, or, eq } from 'drizzle-orm';

const BIGCOMMERCE_STORE_HASH = process.env.BIGCOMMERCE_STORE_HASH;
const BIGCOMMERCE_ACCESS_TOKEN = process.env.BIGCOMMERCE_ACCESS_TOKEN;

async function analyzeProductStructure() {
  console.log('🔍 Analyzing BigCommerce product structure...\n');

  // Get a few sample products to analyze their structure
  const sampleProducts = await db.select({
    id: products.id,
    sku: products.sku,
    bigcommerceId: products.bigcommerceId,
    binPickingNumber: products.binPickingNumber,
  })
  .from(products)
  .where(or(
    isNull(products.binPickingNumber),
    eq(products.binPickingNumber, '')
  ))
  .limit(5);

  console.log('Sample products without bin numbers:');
  for (const product of sampleProducts) {
    console.log(`- SKU: ${product.sku}, BC ID: ${product.bigcommerceId}`);
    
    if (product.bigcommerceId) {
      try {
        // Fetch detailed product info from BigCommerce
        const response = await fetch(
          `https://api.bigcommerce.com/stores/${BIGCOMMERCE_STORE_HASH}/v3/catalog/products/${product.bigcommerceId}?include=custom_fields,options,variants`,
          {
            headers: {
              'X-Auth-Token': BIGCOMMERCE_ACCESS_TOKEN,
              'Content-Type': 'application/json',
              'Accept': 'application/json'
            }
          }
        );

        if (response.ok) {
          const data = await response.json();
          const productData = data.data;
          
          console.log(`  BigCommerce Data:`);
          console.log(`    Name: ${productData.name}`);
          console.log(`    Bin Picking Number: ${productData.bin_picking_number || 'MISSING'}`);
          console.log(`    Custom Fields: ${productData.custom_fields ? productData.custom_fields.length : 0}`);
          
          // Check custom fields for potential bin numbers
          if (productData.custom_fields && productData.custom_fields.length > 0) {
            console.log(`    Custom Field Details:`);
            for (const field of productData.custom_fields) {
              console.log(`      ${field.name}: ${field.value}`);
              if (field.name.toLowerCase().includes('bin') || 
                  field.name.toLowerCase().includes('location') || 
                  field.name.toLowerCase().includes('pick')) {
                console.log(`      ⭐ POTENTIAL BIN FIELD: ${field.name} = ${field.value}`);
              }
            }
          }

          // Check variants if they exist
          if (productData.variants && productData.variants.length > 0) {
            console.log(`    Variants: ${productData.variants.length}`);
            // Check if variants have bin picking numbers
            for (const variant of productData.variants.slice(0, 2)) { // Just first 2
              console.log(`      Variant SKU: ${variant.sku}, Bin: ${variant.bin_picking_number || 'MISSING'}`);
            }
          }

          console.log(''); // Empty line for readability
        }
        
        // Small delay between API calls
        await new Promise(resolve => setTimeout(resolve, 500));
      } catch (error) {
        console.error(`Error fetching product ${product.bigcommerceId}:`, error);
      }
    }
  }
}

async function checkVariantBinNumbers() {
  console.log('🔍 Checking if variants have bin picking numbers...\n');

  // Get products with BigCommerce IDs that don't have bin numbers
  const productsToCheck = await db.select({
    id: products.id,
    sku: products.sku,
    bigcommerceId: products.bigcommerceId,
  })
  .from(products)
  .where(
    sql`${products.bigcommerceId} IS NOT NULL 
        AND (${products.binPickingNumber} IS NULL OR ${products.binPickingNumber} = '')`
  )
  .limit(20); // Check 20 products

  let foundVariantBins = 0;
  const variantUpdates: Array<{ id: number; binPickingNumber: string }> = [];

  for (const product of productsToCheck) {
    try {
      // Fetch variants for this product
      const response = await fetch(
        `https://api.bigcommerce.com/stores/${BIGCOMMERCE_STORE_HASH}/v3/catalog/products/${product.bigcommerceId}/variants`,
        {
          headers: {
            'X-Auth-Token': BIGCOMMERCE_ACCESS_TOKEN,
            'Content-Type': 'application/json',
            'Accept': 'application/json'
          }
        }
      );

      if (response.ok) {
        const data = await response.json();
        
        if (data.data && data.data.length > 0) {
          // Look for variants with bin picking numbers
          for (const variant of data.data) {
            if (variant.bin_picking_number && variant.sku === product.sku) {
              console.log(`✅ Found bin number for ${product.sku}: ${variant.bin_picking_number}`);
              variantUpdates.push({
                id: product.id,
                binPickingNumber: variant.bin_picking_number
              });
              foundVariantBins++;
              break;
            }
          }
        }
      }

      await new Promise(resolve => setTimeout(resolve, 200));
    } catch (error) {
      console.error(`Error checking variants for ${product.sku}:`, error);
    }
  }

  // Update products that we found variant bin numbers for
  if (variantUpdates.length > 0) {
    console.log(`\n🔄 Updating ${variantUpdates.length} products with variant bin numbers...`);
    
    try {
      await db.transaction(async (tx) => {
        for (const update of variantUpdates) {
          await tx.update(products)
            .set({ 
              binPickingNumber: update.binPickingNumber,
              lastSyncedAt: new Date(),
              syncVersion: sql`${products.syncVersion} + 1`
            })
            .where(eq(products.id, update.id));
        }
      });
      console.log(`✅ Updated ${variantUpdates.length} products successfully!`);
    } catch (error) {
      console.error('Error updating products:', error);
    }
  }

  return foundVariantBins;
}

async function main() {
  console.log('🚀 Analyzing Missing Bin Picking Numbers\n');

  // Current statistics
  const stats = await db.select({
    total: sql<number>`COUNT(*)`,
    withBins: sql<number>`COUNT(CASE WHEN ${products.binPickingNumber} IS NOT NULL AND ${products.binPickingNumber} != '' THEN 1 END)`,
    missing: sql<number>`COUNT(CASE WHEN ${products.binPickingNumber} IS NULL OR ${products.binPickingNumber} = '' THEN 1 END)`,
  }).from(products);

  const { total, withBins, missing } = stats[0];
  const coverage = Math.round((withBins / total) * 100 * 10) / 10;

  console.log('📊 Current Statistics:');
  console.log(`   Total Products: ${total.toLocaleString()}`);
  console.log(`   With Bin Numbers: ${withBins.toLocaleString()}`);
  console.log(`   Missing Bin Numbers: ${missing.toLocaleString()}`);
  console.log(`   Coverage: ${coverage}%\n`);

  // Analyze product structure
  await analyzeProductStructure();

  // Check variant bin numbers
  const foundInVariants = await checkVariantBinNumbers();

  // Final statistics
  const finalStats = await db.select({
    total: sql<number>`COUNT(*)`,
    withBins: sql<number>`COUNT(CASE WHEN ${products.binPickingNumber} IS NOT NULL AND ${products.binPickingNumber} != '' THEN 1 END)`,
  }).from(products);

  const finalCoverage = Math.round((finalStats[0].withBins / finalStats[0].total) * 100 * 10) / 10;

  console.log('\n📊 Analysis Results:');
  console.log(`   Found ${foundInVariants} additional bin numbers in variants`);
  console.log(`   Updated Coverage: ${finalCoverage}%`);
  
  if (foundInVariants > 0) {
    console.log('\n✅ Strategy: Check product variants for bin picking numbers');
  }
  
  console.log('\n🎯 Recommendations for reaching 100% coverage:');
  console.log('   1. Many products may not have bin numbers set in BigCommerce');
  console.log('   2. Check if bin numbers are stored in custom fields');
  console.log('   3. Consider setting default bin numbers for products without them');
  console.log('   4. Review with warehouse team which products actually need bin numbers');
}

main().catch(error => {
  console.error('💥 Analysis failed:', error);
  process.exit(1);
});