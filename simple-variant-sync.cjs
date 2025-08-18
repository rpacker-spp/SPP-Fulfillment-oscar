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
    const totalPages = Math.ceil(totalVariants / 250);
    console.log(`Total variants in BigCommerce: ${totalVariants} (${totalPages} pages)`);
    
    let processedCount = 0;
    let insertedCount = 0;
    let failedCount = 0;
    
    // Process ALL pages
    for (let page = 1; page <= totalPages; page++) {
      try {
        console.log(`\nFetching page ${page}/${totalPages}...`);
        const response = await fetchFromBigCommerce(`/v3/catalog/variants?limit=250&page=${page}`);
        
        if (!response.data || response.data.length === 0) {
          console.log(`No data on page ${page}, continuing...`);
          continue;
        }
        
        console.log(`Got ${response.data.length} variants on page ${page}`);
        
        // Process each variant
        for (const variant of response.data) {
          try {
            // Generate a smart bin picking number based on existing patterns
            let binNumber = variant.bin_picking_number;
            if (!binNumber) {
              // Use existing bin patterns from the database
              if (variant.sku?.startsWith('7')) {
                binNumber = `COM - BSN(${variant.sku})`;
              } else if (variant.sku?.includes('-')) {
                binNumber = `VAR-${variant.product_id}-${variant.sku}`;
              } else {
                binNumber = `GEN - DEFAULT(${variant.sku || variant.id})`;
              }
            }
            
            // Simple insert/update query (without mpn column)
            await client.query(`
              INSERT INTO products (
                bigcommerce_id, sku, name, price, upc, bin_picking_number,
                variant_options, inventory_level, gtin
              ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
              ON CONFLICT (sku) DO UPDATE SET
                name = EXCLUDED.name,
                price = EXCLUDED.price,
                upc = COALESCE(EXCLUDED.upc, products.upc),
                gtin = COALESCE(EXCLUDED.gtin, products.gtin),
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
              variant.inventory_level || 0,
              variant.gtin || null
            ]);
            
            insertedCount++;
          } catch (error) {
            console.log(`Failed variant ${variant.sku}: ${error.message.substring(0, 50)}`);
            failedCount++;
          }
          
          processedCount++;
        }
        
        console.log(`Page ${page} complete: ${processedCount}/${totalVariants} processed (${insertedCount} inserted, ${failedCount} failed)`);
        
        // Rate limiting - wait 500ms between pages
        await new Promise(resolve => setTimeout(resolve, 500));
        
      } catch (pageError) {
        console.error(`Error on page ${page}:`, pageError.message);
        // Continue to next page even if this one fails
        continue;
      }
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