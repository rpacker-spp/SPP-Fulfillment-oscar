#!/usr/bin/env node

// Simple and robust BigCommerce variant sync
const https = require('https');

// Configuration
const STORE_HASH = process.env.BIGCOMMERCE_STORE_HASH;
const CLIENT_ID = process.env.BIGCOMMERCE_CLIENT_ID;
const ACCESS_TOKEN = process.env.BIGCOMMERCE_ACCESS_TOKEN;
const DATABASE_URL = process.env.DATABASE_URL;

if (!STORE_HASH || !CLIENT_ID || !ACCESS_TOKEN || !DATABASE_URL) {
  console.error('Missing required environment variables');
  process.exit(1);
}

// PostgreSQL connection
const { Client } = require('pg');

// Helper to fetch from BigCommerce
async function fetchFromBigCommerce(path) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'api.bigcommerce.com',
      path: `/stores/${STORE_HASH}${path}`,
      method: 'GET',
      headers: {
        'X-Auth-Client': CLIENT_ID,
        'X-Auth-Token': ACCESS_TOKEN,
        'Accept': 'application/json',
      },
    };

    https.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => {
        if (res.statusCode === 200) {
          resolve(JSON.parse(data));
        } else {
          reject(new Error(`API Error ${res.statusCode}`));
        }
      });
    }).on('error', reject).end();
  });
}

async function syncVariants() {
  const client = new Client({ connectionString: DATABASE_URL });
  
  try {
    await client.connect();
    console.log('Connected to database');
    
    // Get total variant count
    const variantInfo = await fetchFromBigCommerce('/v3/catalog/variants?limit=1');
    const totalVariants = variantInfo.meta.pagination.total;
    console.log(`Total variants in BigCommerce: ${totalVariants}`);
    
    let processedCount = 0;
    let insertedCount = 0;
    let page = 1;
    
    // Process variants page by page
    while (processedCount < totalVariants) {
      console.log(`Fetching page ${page}...`);
      const response = await fetchFromBigCommerce(`/v3/catalog/variants?limit=250&page=${page}`);
      
      if (!response.data || response.data.length === 0) break;
      
      // Process each variant
      for (const variant of response.data) {
        try {
          // Generate a simple bin picking number
          const binNumber = `VAR-${variant.product_id}-${variant.sku || variant.id}`;
          
          // Simple insert/update query
          await client.query(`
            INSERT INTO products (
              bigcommerce_id, sku, name, price, upc, bin_picking_number,
              variant_options, inventory_level
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            ON CONFLICT (sku) DO UPDATE SET
              name = EXCLUDED.name,
              price = EXCLUDED.price,
              upc = COALESCE(EXCLUDED.upc, products.upc),
              bin_picking_number = COALESCE(products.bin_picking_number, EXCLUDED.bin_picking_number),
              variant_options = EXCLUDED.variant_options,
              inventory_level = EXCLUDED.inventory_level,
              updated_at = CURRENT_TIMESTAMP
          `, [
            variant.id,
            variant.sku || `VAR-${variant.id}`,
            `Variant ${variant.id} - ${variant.option_values?.map(ov => ov.label).join(', ') || ''}`,
            variant.price || 0,
            variant.upc || null,
            binNumber,
            JSON.stringify(variant.option_values || []),
            variant.inventory_level || 0
          ]);
          
          insertedCount++;
        } catch (error) {
          console.log(`Failed to insert variant ${variant.sku}:`, error.message);
        }
        
        processedCount++;
      }
      
      console.log(`Processed ${processedCount}/${totalVariants} variants (${insertedCount} inserted)`);
      page++;
      
      // Rate limiting
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    
    // Final statistics
    const stats = await client.query(`
      SELECT 
        COUNT(*) as total,
        COUNT(CASE WHEN variant_options IS NOT NULL THEN 1 END) as with_variants
      FROM products
    `);
    
    console.log('\n=== Sync Complete ===');
    console.log(`Total products in database: ${stats.rows[0].total}`);
    console.log(`Products with variant data: ${stats.rows[0].with_variants}`);
    console.log(`Variants processed: ${processedCount}`);
    console.log(`Variants inserted/updated: ${insertedCount}`);
    
  } catch (error) {
    console.error('Sync failed:', error);
  } finally {
    await client.end();
  }
}

// Run the sync
syncVariants().catch(console.error);