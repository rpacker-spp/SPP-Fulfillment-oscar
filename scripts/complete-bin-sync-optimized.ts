#!/usr/bin/env tsx

/**
 * Optimized Complete Bin Picking Number Sync - 100% Coverage Goal
 * 
 * This optimized version processes larger batches and focuses on products without bin numbers
 */

import { db } from '../server/db';
import { products } from '../shared/schema';
import { sql, isNull, or, eq } from 'drizzle-orm';

const BIGCOMMERCE_STORE_HASH = process.env.BIGCOMMERCE_STORE_HASH;
const BIGCOMMERCE_ACCESS_TOKEN = process.env.BIGCOMMERCE_ACCESS_TOKEN;

if (!BIGCOMMERCE_STORE_HASH || !BIGCOMMERCE_ACCESS_TOKEN) {
  console.error('❌ Missing BigCommerce credentials');
  process.exit(1);
}

const BATCH_SIZE = 100; // Larger batches for efficiency
const DELAY_BETWEEN_BATCHES = 500; // Shorter delay

async function fetchBinPickingNumbers(skus: string[]): Promise<Map<string, string>> {
  const binMap = new Map<string, string>();
  
  try {
    // Use BigCommerce V2 API to fetch multiple products at once
    const skuQueries = skus.map(sku => `sku=${encodeURIComponent(sku)}`).join('&');
    const response = await fetch(
      `https://api.bigcommerce.com/stores/${BIGCOMMERCE_STORE_HASH}/v2/products?${skuQueries}&limit=250`,
      {
        headers: {
          'X-Auth-Token': BIGCOMMERCE_ACCESS_TOKEN,
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        }
      }
    );

    if (response.ok) {
      const products = await response.json();
      for (const product of products) {
        if (product.sku && product.bin_picking_number) {
          binMap.set(product.sku, product.bin_picking_number);
        }
      }
    }
  } catch (error) {
    console.error('Error fetching bin numbers:', error);
  }

  return binMap;
}

async function updateProductsBatch(updates: Array<{ id: number; binPickingNumber: string }>): Promise<void> {
  try {
    // Use transaction for batch updates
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
  } catch (error) {
    console.error('Error updating products batch:', error);
  }
}

async function main() {
  console.log('🚀 Starting Optimized Complete Bin Sync');
  console.log('🎯 Goal: 100% coverage - focusing on products without bin numbers');

  // Get products that need bin numbers
  const productsNeedingBins = await db.select({
    id: products.id,
    sku: products.sku,
    bigcommerceId: products.bigcommerceId,
  })
  .from(products)
  .where(or(
    isNull(products.binPickingNumber),
    eq(products.binPickingNumber, '')
  ));

  console.log(`\n📊 Found ${productsNeedingBins.length.toLocaleString()} products needing bin numbers`);

  let totalUpdated = 0;
  let batchNumber = 0;

  // Process in batches
  for (let i = 0; i < productsNeedingBins.length; i += BATCH_SIZE) {
    batchNumber++;
    const batch = productsNeedingBins.slice(i, i + BATCH_SIZE);
    const skus = batch.map(p => p.sku);

    console.log(`\n📦 Batch ${batchNumber}: Processing ${batch.length} products (${i + 1}-${Math.min(i + BATCH_SIZE, productsNeedingBins.length)})`);

    // Fetch bin numbers for this batch
    const binNumbers = await fetchBinPickingNumbers(skus);
    
    // Prepare updates
    const updates: Array<{ id: number; binPickingNumber: string }> = [];
    for (const product of batch) {
      const binNumber = binNumbers.get(product.sku);
      if (binNumber) {
        updates.push({
          id: product.id,
          binPickingNumber: binNumber
        });
      }
    }

    if (updates.length > 0) {
      await updateProductsBatch(updates);
      totalUpdated += updates.length;
      console.log(`✅ Updated ${updates.length} products with bin numbers`);
    } else {
      console.log(`⚠️  No bin numbers found for this batch`);
    }

    const progressPercent = Math.round(((i + batch.length) / productsNeedingBins.length) * 100);
    console.log(`Progress: ${progressPercent}% (${totalUpdated} updated so far)`);

    // Delay between batches
    if (i + BATCH_SIZE < productsNeedingBins.length) {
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

  console.log('\n🎉 Optimized Complete Bin Sync Finished!');
  console.log('\n📊 Final Statistics:');
  console.log(`   Total Products: ${finalStats.total.toLocaleString()}`);
  console.log(`   With Bin Numbers: ${finalStats.withBins.toLocaleString()}`);
  console.log(`   Final Coverage: ${finalCoverage}%`);
  console.log(`   Products Updated: ${totalUpdated.toLocaleString()}`);

  if (finalCoverage >= 99.5) {
    console.log('\n🎯 SUCCESS: Achieved near 100% coverage!');
  } else if (finalCoverage >= 95) {
    console.log('\n✅ EXCELLENT: Achieved 95%+ coverage!');
  } else {
    console.log('\n⚠️  More work needed to reach 100% coverage');
    console.log('    Some products may not have bin numbers set in BigCommerce');
  }
}

main().catch(error => {
  console.error('💥 Script failed:', error);
  process.exit(1);
});