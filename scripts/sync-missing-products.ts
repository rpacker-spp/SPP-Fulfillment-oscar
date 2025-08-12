#!/usr/bin/env tsx

/**
 * Script to sync missing products from BigCommerce that appear in partial orders
 * Run with: npx tsx scripts/sync-missing-products.ts
 */

import { db } from "../server/db";
import { sql } from "drizzle-orm";

async function syncMissingProducts() {
  try {
    console.log('🔍 Finding products missing from local database...');
    
    // Query for products that are in partial orders but missing from local database
    const missingProductsQuery = `
      WITH partial_orders AS (
        SELECT DISTINCT order_id
        FROM fulfillment_logs
        WHERE status IN ('partial', 'incomplete')
          AND timestamp >= CURRENT_DATE - INTERVAL '30 days'
      ),
      order_skus AS (
        SELECT DISTINCT
          o.bigcommerce_order_id,
          jsonb_array_elements(o.items::jsonb)->>'sku' as sku,
          jsonb_array_elements(o.items::jsonb)->>'name' as product_name
        FROM orders o
        JOIN partial_orders po ON o.bigcommerce_order_id = po.order_id
        WHERE o.items IS NOT NULL
      )
      SELECT DISTINCT os.sku
      FROM order_skus os
      LEFT JOIN products p ON os.sku = p.sku
      WHERE p.sku IS NULL 
        AND os.sku IS NOT NULL 
        AND os.sku != ''
      LIMIT 50
    `;

    const result = await db.execute(sql.raw(missingProductsQuery));
    const missingSKUs = result.rows.map((row: any) => row.sku);

    if (missingSKUs.length === 0) {
      console.log('✅ No missing products found in partial orders');
      return;
    }

    console.log(`📦 Found ${missingSKUs.length} missing SKUs:`);
    missingSKUs.slice(0, 10).forEach((sku, i) => {
      console.log(`   ${i + 1}. ${sku}`);
    });
    if (missingSKUs.length > 10) {
      console.log(`   ... and ${missingSKUs.length - 10} more`);
    }

    // Import syncService dynamically
    const { syncService } = await import('../server/services/syncService');
    
    console.log('🚀 Starting sync from BigCommerce...');
    const syncResult = await syncService.syncProductsBySku(missingSKUs);

    console.log('\n📊 SYNC RESULTS:');
    console.log(`✅ Successfully synced: ${syncResult.success} products`);
    console.log(`❌ Failed to sync: ${syncResult.failed} products`);
    
    if (syncResult.errors.length > 0) {
      console.log('\n⚠️  ERRORS:');
      syncResult.errors.forEach((error, i) => {
        console.log(`   ${i + 1}. ${error}`);
      });
    }

    console.log('\n✨ Sync completed!');
    
  } catch (error) {
    console.error('❌ Error during sync:', error);
    process.exit(1);
  } finally {
    process.exit(0);
  }
}

// Run the sync
syncMissingProducts();