#!/usr/bin/env tsx

/**
 * Comprehensive Product Variant Sync Script
 * 
 * This script specifically targets BigCommerce products with variants
 * and extracts all variant SKUs to ensure complete coverage for bin picking.
 * 
 * Focus: Capture variant SKUs like SM6630 that are missing from local database
 */

import { syncService } from '../server/services/syncService';

async function syncProductVariants() {
  console.log('🔄 Starting comprehensive product variant sync...');
  console.log('📋 Target: Extract ALL variant SKUs from BigCommerce products');
  
  try {
    // Force full product sync to capture all variants
    console.log('⚡ Running full product sync with variant extraction...');
    
    const result = await syncService.syncProducts(true); // Force full sync
    
    console.log('✅ Variant sync completed!');
    console.log(`📊 Sync Status: ${result.status}`);
    console.log(`📈 Records Synced: ${result.recordsSynced || 0}`);
    console.log(`❌ Records Failed: ${result.recordsFailed || 0}`);
    
    if (result.errorMessage) {
      console.log(`⚠️  Error Message: ${result.errorMessage}`);
    }
    
    // Test if SM6630 was found
    console.log('\n🔍 Testing for previously missing SKU: SM6630');
    try {
      const response = await fetch('http://localhost:5000/api/products/batch-lookup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          skus: ['SM6630']
        })
      });
      
      const data = await response.json();
      
      if (data.SM6630 && data.SM6630.binPickingNumber) {
        console.log(`🎉 SUCCESS! Found SM6630 with bin picking number: ${data.SM6630.binPickingNumber}`);
      } else if (data.SM6630) {
        console.log(`✅ Found SM6630 but no bin picking number assigned`);
      } else {
        console.log(`❌ SM6630 still not found - may not exist in BigCommerce`);
      }
    } catch (error) {
      console.log(`⚠️  Could not test SM6630 lookup: ${error}`);
    }
    
    console.log('\n🏁 Variant sync script completed successfully!');
    
  } catch (error) {
    console.error('💥 Error during variant sync:', error);
    process.exit(1);
  }
}

// Execute immediately
syncProductVariants()
  .then(() => {
    console.log('🎯 All variant synchronization tasks completed!');
    process.exit(0);
  })
  .catch((error) => {
    console.error('💥 Fatal error in variant sync:', error);
    process.exit(1);
  });

export { syncProductVariants };