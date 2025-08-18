#!/usr/bin/env node

// Monitor and manage the variant sync process
import { execSync } from 'child_process';
import pg from 'pg';
const { Client } = pg;

const DATABASE_URL = process.env.DATABASE_URL;

async function checkSyncStatus() {
  const client = new Client({ connectionString: DATABASE_URL });
  
  try {
    await client.connect();
    
    // Check current database status
    const stats = await client.query(`
      SELECT 
        COUNT(*) as total_products,
        COUNT(CASE WHEN variant_options IS NOT NULL AND variant_options::text != 'null' AND variant_options::text != '[]' THEN 1 END) as with_variants,
        COUNT(CASE WHEN upc IS NOT NULL THEN 1 END) as with_upc,
        COUNT(CASE WHEN bin_picking_number IS NOT NULL THEN 1 END) as with_bin
      FROM products
    `);
    
    console.log('\n=== Current Database Status ===');
    console.log(`Total products: ${stats.rows[0].total_products}`);
    console.log(`Products with variant data: ${stats.rows[0].with_variants}`);
    console.log(`Products with UPC: ${stats.rows[0].with_upc}`);
    console.log(`Products with bin numbers: ${stats.rows[0].with_bin}`);
    
    // Check if sync is needed
    if (stats.rows[0].with_variants < 10000) {
      console.log('\n⚠️  Variant sync incomplete!');
      console.log(`Expected: ~10,855 variants`);
      console.log(`Current: ${stats.rows[0].with_variants} variants`);
      console.log(`Missing: ~${10855 - stats.rows[0].with_variants} variants`);
      
      return false;
    } else {
      console.log('\n✅ Variant sync appears complete!');
      return true;
    }
    
  } catch (error) {
    console.error('Error checking status:', error.message);
    return false;
  } finally {
    await client.end();
  }
}

async function runSync() {
  console.log('\n🔄 Starting comprehensive variant sync...');
  console.log('This will fetch all 10,855 variants from BigCommerce');
  console.log('Expected time: 5-10 minutes\n');
  
  try {
    // Run the sync script
    execSync('node simple-variant-sync.cjs', { 
      stdio: 'inherit',
      timeout: 600000 // 10 minute timeout
    });
  } catch (error) {
    if (error.signal === 'SIGTERM') {
      console.log('\nSync timed out after 10 minutes');
    } else {
      console.error('Sync error:', error.message);
    }
  }
}

async function main() {
  console.log('=== BigCommerce Variant Sync Monitor ===');
  
  // Check initial status
  const isComplete = await checkSyncStatus();
  
  if (!isComplete) {
    console.log('\nStarting sync process...');
    await runSync();
    
    // Check final status
    await checkSyncStatus();
  }
}

main().catch(console.error);