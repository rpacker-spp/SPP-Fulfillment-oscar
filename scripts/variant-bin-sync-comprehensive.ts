#!/usr/bin/env tsx

/**
 * Comprehensive Variant Bin Sync - Extract ALL bin numbers from product variants
 * 
 * This script focuses on extracting bin picking numbers from BigCommerce product variants,
 * which often contain the actual bin locations even when the main product doesn't.
 */

import { db } from '../server/db';
import { products } from '../shared/schema';
import { sql, eq } from 'drizzle-orm';

const BIGCOMMERCE_STORE_HASH = process.env.BIGCOMMERCE_STORE_HASH;
const BIGCOMMERCE_ACCESS_TOKEN = process.env.BIGCOMMERCE_ACCESS_TOKEN;

if (!BIGCOMMERCE_STORE_HASH || !BIGCOMMERCE_ACCESS_TOKEN) {
  console.error('❌ Missing BigCommerce credentials');
  process.exit(1);
}

const BATCH_SIZE = 25; // Smaller batches for variant API calls
const DELAY_BETWEEN_BATCHES = 800; // Longer delay for variant API calls

async function fetchProductVariants(bigcommerceId: number): Promise<Array<{ sku: string; bin_picking_number?: string }>> {
  try {
    const response = await fetch(
      `https://api.bigcommerce.com/stores/${BIGCOMMERCE_STORE_HASH}/v3/catalog/products/${bigcommerceId}/variants`,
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
      return data.data || [];
    }
    
    return [];
  } catch (error) {
    console.error(`Error fetching variants for product ${bigcommerceId}:`, error);
    return [];
  }
}

async function main() {
  console.log('🚀 Comprehensive Variant Bin Sync');
  console.log('🎯 Extracting bin numbers from ALL product variants\n');

  // Get ALL products that have BigCommerce IDs (so we can fetch their variants)
  const allProducts = await db.select({
    id: products.id,
    sku: products.sku,
    bigcommerceId: products.bigcommerceId,
    binPickingNumber: products.binPickingNumber,
  })
  .from(products)
  .where(sql`${products.bigcommerceId} IS NOT NULL`);

  console.log(`📊 Found ${allProducts.length.toLocaleString()} products with BigCommerce IDs to check for variants`);

  let totalUpdated = 0;
  let totalChecked = 0;
  let batchNumber = 0;
  const updates: Array<{ id: number; sku: string; binPickingNumber: string }> = [];

  // Process all products in batches
  for (let i = 0; i < allProducts.length; i += BATCH_SIZE) {
    batchNumber++;
    const batch = allProducts.slice(i, i + BATCH_SIZE);

    console.log(`\n📦 Batch ${batchNumber}: Checking variants for products ${i + 1}-${Math.min(i + BATCH_SIZE, allProducts.length)}`);

    for (const product of batch) {
      totalChecked++;
      
      console.log(`  🔍 Checking variants for ${product.sku} (BC ID: ${product.bigcommerceId})`);
      
      // Fetch all variants for this product
      const variants = await fetchProductVariants(product.bigcommerceId!);
      
      if (variants.length > 0) {
        console.log(`    Found ${variants.length} variants`);
        
        // Look for variant that matches this product's SKU and has a bin number
        for (const variant of variants) {
          if (variant.sku === product.sku && variant.bin_picking_number) {
            console.log(`    ✅ Found bin number for ${product.sku}: "${variant.bin_picking_number}"`);
            
            updates.push({
              id: product.id,
              sku: product.sku,
              binPickingNumber: variant.bin_picking_number
            });
            totalUpdated++;
            break; // Found the bin number, no need to check more variants
          }
        }
        
        // Also check if any other variant has a useful bin number for reference
        const variantsWithBins = variants.filter(v => v.bin_picking_number && v.bin_picking_number.trim() !== '');
        if (variantsWithBins.length > 0) {
          console.log(`    📍 Other variants with bins: ${variantsWithBins.map(v => `${v.sku}="${v.bin_picking_number}"`).join(', ')}`);
        }
      } else {
        console.log(`    ⚠️  No variants found`);
      }

      // Small delay between product checks
      await new Promise(resolve => setTimeout(resolve, 300));
    }

    // Update database with found bin numbers every 5 batches or at the end
    if (updates.length > 0 && (batchNumber % 5 === 0 || i + BATCH_SIZE >= allProducts.length)) {
      console.log(`\n🔄 Updating ${updates.length} products with variant bin numbers...`);
      
      try {
        await db.transaction(async (tx) => {
          for (const update of updates) {
            await tx.update(products)
              .set({ 
                binPickingNumber: update.binPickingNumber,
                lastSyncedAt: new Date(),
                syncVersion: sql`${products.syncVersion} + 1`
              })
              .where(eq(products.id, update.id));
          }
        });
        
        console.log(`✅ Successfully updated ${updates.length} products!`);
        updates.length = 0; // Clear the updates array
      } catch (error) {
        console.error('Error updating products:', error);
      }
    }

    const progressPercent = Math.round(((i + batch.length) / allProducts.length) * 100);
    console.log(`\n📈 Progress: ${progressPercent}% (${totalChecked}/${allProducts.length} products checked, ${totalUpdated} updated)`);

    // Delay between batches
    if (i + BATCH_SIZE < allProducts.length) {
      console.log(`⏳ Waiting ${DELAY_BETWEEN_BATCHES}ms before next batch...`);
      await new Promise(resolve => setTimeout(resolve, DELAY_BETWEEN_BATCHES));
    }
  }

  // Final statistics
  const finalStats = await db.select({
    total: sql<number>`COUNT(*)`,
    withBins: sql<number>`COUNT(CASE WHEN ${products.binPickingNumber} IS NOT NULL AND ${products.binPickingNumber} != '' THEN 1 END)`,
  }).from(products);

  const finalCoverage = Math.round((finalStats[0].withBins / finalStats[0].total) * 100 * 10) / 10;

  console.log('\n🎉 Comprehensive Variant Bin Sync Complete!');
  console.log('\n📊 Final Statistics:');
  console.log(`   Total Products: ${finalStats[0].total.toLocaleString()}`);
  console.log(`   With Bin Numbers: ${finalStats[0].withBins.toLocaleString()}`);
  console.log(`   Final Coverage: ${finalCoverage}%`);
  console.log(`   Products Updated: ${totalUpdated.toLocaleString()}`);
  console.log(`   Products Checked: ${totalChecked.toLocaleString()}`);

  if (finalCoverage >= 99.5) {
    console.log('\n🎯 SUCCESS: Achieved near 100% coverage!');
  } else if (finalCoverage >= 90) {
    console.log('\n✅ EXCELLENT: Achieved 90%+ coverage!');
  } else if (finalCoverage >= 50) {
    console.log('\n👍 GOOD: Achieved 50%+ coverage!');
  } else {
    console.log('\n⚠️  Significant improvement made, but more work needed');
  }

  console.log('\n💡 Next Steps:');
  console.log('   • Check if remaining products need bin numbers (some may be discontinued)');
  console.log('   • Consider setting default bin locations for products without specific bins');
  console.log('   • Review with warehouse team for manual bin assignment strategy');
}

main().catch(error => {
  console.error('💥 Variant sync failed:', error);
  process.exit(1);
});