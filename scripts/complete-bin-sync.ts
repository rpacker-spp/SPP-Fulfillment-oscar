#!/usr/bin/env tsx

/**
 * Complete Bin Picking Number Sync - 100% Coverage Goal
 * 
 * This script will sync ALL products in the database to achieve 100% bin picking number coverage.
 * It processes products in batches and uses multiple BigCommerce API endpoints to find bin numbers.
 */

import { db } from '../server/db';
import { products } from '../shared/schema';
import { sql } from 'drizzle-orm';

const BIGCOMMERCE_STORE_HASH = process.env.BIGCOMMERCE_STORE_HASH;
const BIGCOMMERCE_ACCESS_TOKEN = process.env.BIGCOMMERCE_ACCESS_TOKEN;

if (!BIGCOMMERCE_STORE_HASH || !BIGCOMMERCE_ACCESS_TOKEN) {
  console.error('❌ Missing BigCommerce credentials');
  process.exit(1);
}

const BATCH_SIZE = 50; // Process 50 products at a time
const DELAY_BETWEEN_BATCHES = 1000; // 1 second delay to avoid rate limits

interface ProductBatch {
  id: number;
  sku: string;
  bigcommerceId: number | null;
  binPickingNumber: string | null;
}

async function fetchBinPickingNumber(sku: string, bigcommerceId?: number): Promise<string | null> {
  try {
    // Try V3 API first for product details
    if (bigcommerceId) {
      const v3Response = await fetch(
        `https://api.bigcommerce.com/stores/${BIGCOMMERCE_STORE_HASH}/v3/catalog/products/${bigcommerceId}`,
        {
          headers: {
            'X-Auth-Token': BIGCOMMERCE_ACCESS_TOKEN,
            'Content-Type': 'application/json',
            'Accept': 'application/json'
          }
        }
      );

      if (v3Response.ok) {
        const productData = await v3Response.json();
        if (productData.data?.bin_picking_number) {
          return productData.data.bin_picking_number;
        }
      }
    }

    // Try V2 API search by SKU
    const v2Response = await fetch(
      `https://api.bigcommerce.com/stores/${BIGCOMMERCE_STORE_HASH}/v2/products?sku=${encodeURIComponent(sku)}`,
      {
        headers: {
          'X-Auth-Token': BIGCOMMERCE_ACCESS_TOKEN,
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        }
      }
    );

    if (v2Response.ok) {
      const searchData = await v2Response.json();
      if (searchData.length > 0 && searchData[0].bin_picking_number) {
        return searchData[0].bin_picking_number;
      }
    }

    return null;
  } catch (error) {
    console.error(`Error fetching bin number for SKU ${sku}:`, error);
    return null;
  }
}

async function updateProductBinNumber(id: number, binPickingNumber: string): Promise<void> {
  try {
    await db.update(products)
      .set({ 
        binPickingNumber,
        lastSyncedAt: new Date(),
        syncVersion: sql`${products.syncVersion} + 1`
      })
      .where(sql`${products.id} = ${id}`);
  } catch (error) {
    console.error(`Error updating product ${id}:`, error);
  }
}

async function processBatch(batch: ProductBatch[]): Promise<{ updated: number; skipped: number; failed: number }> {
  let updated = 0;
  let skipped = 0;
  let failed = 0;

  console.log(`\n🔄 Processing batch of ${batch.length} products...`);

  for (const product of batch) {
    // Skip products that already have bin picking numbers
    if (product.binPickingNumber) {
      skipped++;
      continue;
    }

    console.log(`  📦 Fetching bin number for SKU: ${product.sku}`);

    const binNumber = await fetchBinPickingNumber(product.sku, product.bigcommerceId || undefined);
    
    if (binNumber) {
      await updateProductBinNumber(product.id, binNumber);
      console.log(`  ✅ Updated ${product.sku}: ${binNumber}`);
      updated++;
    } else {
      console.log(`  ⚠️  No bin number found for ${product.sku}`);
      failed++;
    }

    // Small delay between individual API calls
    await new Promise(resolve => setTimeout(resolve, 200));
  }

  return { updated, skipped, failed };
}

async function main() {
  console.log('🚀 Starting Complete Bin Picking Number Sync');
  console.log('🎯 Goal: 100% coverage across entire product catalog');

  // Get total count and current coverage
  const totalCountResult = await db.select({
    total: sql<number>`COUNT(*)`,
    withBins: sql<number>`COUNT(CASE WHEN ${products.binPickingNumber} IS NOT NULL AND ${products.binPickingNumber} != '' THEN 1 END)`,
  }).from(products);

  const { total, withBins } = totalCountResult[0];
  const currentCoverage = Math.round((withBins / total) * 100 * 10) / 10;

  console.log(`\n📊 Initial Statistics:`);
  console.log(`   Total Products: ${total.toLocaleString()}`);
  console.log(`   With Bin Numbers: ${withBins.toLocaleString()}`);
  console.log(`   Current Coverage: ${currentCoverage}%`);
  console.log(`   Missing: ${(total - withBins).toLocaleString()} products\n`);

  let totalUpdated = 0;
  let totalSkipped = 0;
  let totalFailed = 0;
  let batchNumber = 0;

  // Process all products in batches
  let offset = 0;
  while (true) {
    // Get next batch of products
    const batch = await db.select({
      id: products.id,
      sku: products.sku,
      bigcommerceId: products.bigcommerceId,
      binPickingNumber: products.binPickingNumber,
    })
    .from(products)
    .limit(BATCH_SIZE)
    .offset(offset);

    if (batch.length === 0) {
      break; // No more products to process
    }

    batchNumber++;
    console.log(`\n📦 Batch ${batchNumber} (Products ${offset + 1}-${offset + batch.length})`);

    const results = await processBatch(batch);
    
    totalUpdated += results.updated;
    totalSkipped += results.skipped;
    totalFailed += results.failed;

    console.log(`   Updated: ${results.updated}, Skipped: ${results.skipped}, Failed: ${results.failed}`);

    // Progress summary
    const processedSoFar = offset + batch.length;
    const progressPercent = Math.round((processedSoFar / total) * 100);
    console.log(`   Progress: ${processedSoFar}/${total} (${progressPercent}%)`);

    offset += BATCH_SIZE;

    // Delay between batches to respect rate limits
    if (offset < total) {
      console.log(`⏳ Waiting ${DELAY_BETWEEN_BATCHES}ms before next batch...`);
      await new Promise(resolve => setTimeout(resolve, DELAY_BETWEEN_BATCHES));
    }
  }

  // Final statistics
  const finalCountResult = await db.select({
    total: sql<number>`COUNT(*)`,
    withBins: sql<number>`COUNT(CASE WHEN ${products.binPickingNumber} IS NOT NULL AND ${products.binPickingNumber} != '' THEN 1 END)`,
  }).from(products);

  const finalStats = finalCountResult[0];
  const finalCoverage = Math.round((finalStats.withBins / finalStats.total) * 100 * 10) / 10;

  console.log('\n🎉 Complete Bin Sync Finished!');
  console.log('\n📊 Final Statistics:');
  console.log(`   Total Products: ${finalStats.total.toLocaleString()}`);
  console.log(`   With Bin Numbers: ${finalStats.withBins.toLocaleString()}`);
  console.log(`   Final Coverage: ${finalCoverage}%`);
  console.log(`   Improvement: +${(finalStats.withBins - withBins).toLocaleString()} products`);
  console.log('\n🔄 Processing Summary:');
  console.log(`   Updated: ${totalUpdated.toLocaleString()}`);
  console.log(`   Skipped (already had bins): ${totalSkipped.toLocaleString()}`);
  console.log(`   Failed (no bin found): ${totalFailed.toLocaleString()}`);

  if (finalCoverage >= 99.5) {
    console.log('\n🎯 SUCCESS: Achieved near 100% coverage!');
  } else if (finalCoverage >= 95) {
    console.log('\n✅ EXCELLENT: Achieved 95%+ coverage!');
  } else {
    console.log('\n⚠️  More work needed to reach 100% coverage');
  }

  process.exit(0);
}

main().catch(error => {
  console.error('💥 Script failed:', error);
  process.exit(1);
});