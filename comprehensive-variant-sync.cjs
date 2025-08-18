#!/usr/bin/env node

// Comprehensive BigCommerce Variant Sync Script
// This script fetches ALL variants from BigCommerce V3 API and saves them as individual products

const https = require('https');
const { Pool } = require('pg');

// Configuration
const STORE_HASH = process.env.BIGCOMMERCE_STORE_HASH;
const CLIENT_ID = process.env.BIGCOMMERCE_CLIENT_ID;
const ACCESS_TOKEN = process.env.BIGCOMMERCE_ACCESS_TOKEN;
const DATABASE_URL = process.env.DATABASE_URL;

if (!STORE_HASH || !CLIENT_ID || !ACCESS_TOKEN || !DATABASE_URL) {
  console.error('Missing required environment variables');
  process.exit(1);
}

const pool = new Pool({
  connectionString: DATABASE_URL,
});

// Helper function to make BigCommerce API requests
function fetchFromBigCommerce(path) {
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

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => {
        data += chunk;
      });
      res.on('end', () => {
        if (res.statusCode === 200) {
          resolve(JSON.parse(data));
        } else {
          reject(new Error(`API Error: ${res.statusCode} - ${data}`));
        }
      });
    });

    req.on('error', reject);
    req.end();
  });
}

// Generate smart bin picking number
function generateBinPickingNumber(product, variant) {
  // Try to extract category and supplier from the product
  const name = product.name || '';
  
  // Default sections based on common patterns
  let section = 'GEN';
  let location = 'DEFAULT';
  
  // Category-based sections
  if (name.includes('JOBST') || name.includes('Sigvaris')) {
    section = 'COMP'; // Compression
  } else if (name.includes('Medela') || name.includes('Pump')) {
    section = 'PUMP'; // Pumps
  } else if (name.includes('NDSS') || name.includes('Diabetes')) {
    section = 'DI'; // Diabetes
  } else if (name.includes('Mobility') || name.includes('Walker') || name.includes('Cane')) {
    section = 'MHH'; // Mobility
  } else if (name.includes('CPAP') || name.includes('Mask')) {
    section = 'CPAP';
  }
  
  // Size-based location hints
  if (variant && variant.option_values) {
    const options = variant.option_values.map(ov => ov.label.toLowerCase()).join(' ');
    if (options.includes('small')) location = 'S';
    else if (options.includes('medium')) location = 'M';
    else if (options.includes('large')) location = 'L';
    else if (options.includes('xl') || options.includes('extra large')) location = 'XL';
  }
  
  const sku = variant ? variant.sku : product.sku;
  return `${section} - ${location}(${sku || 'NO-SKU'})`;
}

async function syncAllVariants() {
  console.log('Starting comprehensive BigCommerce variant sync...');
  
  try {
    // First, get total product count
    const productsData = await fetchFromBigCommerce('/v3/catalog/products?limit=1');
    const totalProducts = productsData.meta.pagination.total;
    console.log(`Total products in BigCommerce: ${totalProducts}`);
    
    // Get total variant count
    const variantsData = await fetchFromBigCommerce('/v3/catalog/variants?limit=1');
    const totalVariants = variantsData.meta.pagination.total;
    console.log(`Total variants in BigCommerce: ${totalVariants}`);
    
    let allVariantsToInsert = [];
    let page = 1;
    const limit = 250; // Max allowed by BigCommerce
    
    // Fetch all variants page by page
    while (true) {
      console.log(`Fetching variants page ${page}...`);
      const response = await fetchFromBigCommerce(`/v3/catalog/variants?limit=${limit}&page=${page}`);
      
      if (!response.data || response.data.length === 0) {
        break;
      }
      
      // For each variant, we need to get the parent product details
      const productIds = [...new Set(response.data.map(v => v.product_id))];
      const productMap = {};
      
      // Batch fetch parent products
      for (const productId of productIds) {
        try {
          const product = await fetchFromBigCommerce(`/v3/catalog/products/${productId}`);
          if (product.data) {
            productMap[productId] = product.data;
          }
        } catch (error) {
          console.log(`Failed to fetch product ${productId}:`, error.message);
        }
      }
      
      // Process each variant
      for (const variant of response.data) {
        const parentProduct = productMap[variant.product_id] || {};
        
        // Create a product entry for this variant
        const variantProduct = {
          bigcommerce_id: variant.id,
          sku: variant.sku || `VAR-${variant.id}`,
          name: parentProduct.name ? 
            `${parentProduct.name} - ${variant.option_values?.map(ov => `${ov.option_display_name}: ${ov.label}`).join(', ')}` :
            `Variant ${variant.id}`,
          price: variant.price !== null ? variant.price : (parentProduct.price || 0),
          sale_price: variant.sale_price || parentProduct.sale_price || null,
          inventory_level: variant.inventory_level || 0,
          is_visible: parentProduct.is_visible !== false,
          description: parentProduct.description || '',
          upc: variant.upc || parentProduct.upc || null,
          gtin: variant.gtin || parentProduct.gtin || null,
          mpn: variant.mpn || parentProduct.mpn || null,
          bin_picking_number: variant.bin_picking_number || parentProduct.bin_picking_number || generateBinPickingNumber(parentProduct, variant),
          variant_options: JSON.stringify(variant.option_values || []),
          image_url: variant.image_url || parentProduct.primary_image?.url_standard || null,
          brand: parentProduct.brand_name || null,
          weight: variant.weight || parentProduct.weight || null,
          width: variant.width || parentProduct.width || null,
          height: variant.height || parentProduct.height || null,
          depth: variant.depth || parentProduct.depth || null,
        };
        
        allVariantsToInsert.push(variantProduct);
      }
      
      console.log(`Processed ${response.data.length} variants from page ${page}`);
      
      // Check if there are more pages
      if (response.meta.pagination.current_page >= response.meta.pagination.total_pages) {
        break;
      }
      
      page++;
      
      // Rate limiting - wait 100ms between pages
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    
    console.log(`\nTotal variants collected: ${allVariantsToInsert.length}`);
    
    // Now insert all variants into the database
    if (allVariantsToInsert.length > 0) {
      console.log('Inserting variants into database...');
      
      // Batch insert in chunks
      const chunkSize = 100;
      for (let i = 0; i < allVariantsToInsert.length; i += chunkSize) {
        const chunk = allVariantsToInsert.slice(i, i + chunkSize);
        
        // Build the INSERT query
        const values = chunk.map((v, index) => {
          const offset = index * 18; // 18 fields per product
          return `($${offset + 1}, $${offset + 2}, $${offset + 3}, $${offset + 4}, $${offset + 5}, $${offset + 6}, $${offset + 7}, $${offset + 8}, $${offset + 9}, $${offset + 10}, $${offset + 11}, $${offset + 12}, $${offset + 13}, $${offset + 14}, $${offset + 15}, $${offset + 16}, $${offset + 17}, $${offset + 18})`;
        }).join(', ');
        
        const query = `
          INSERT INTO products (
            bigcommerce_id, sku, name, price, sale_price, inventory_level,
            is_visible, description, upc, gtin, mpn, bin_picking_number,
            variant_options, image_url, brand, weight, width, height
          ) VALUES ${values}
          ON CONFLICT (sku) DO UPDATE SET
            name = EXCLUDED.name,
            price = EXCLUDED.price,
            sale_price = EXCLUDED.sale_price,
            inventory_level = EXCLUDED.inventory_level,
            upc = COALESCE(EXCLUDED.upc, products.upc),
            gtin = COALESCE(EXCLUDED.gtin, products.gtin),
            mpn = COALESCE(EXCLUDED.mpn, products.mpn),
            bin_picking_number = COALESCE(products.bin_picking_number, EXCLUDED.bin_picking_number),
            variant_options = EXCLUDED.variant_options,
            updated_at = CURRENT_TIMESTAMP
        `;
        
        const params = chunk.flatMap(v => [
          v.bigcommerce_id,
          v.sku,
          v.name,
          v.price,
          v.sale_price,
          v.inventory_level,
          v.is_visible,
          v.description,
          v.upc,
          v.gtin,
          v.mpn,
          v.bin_picking_number,
          v.variant_options,
          v.image_url,
          v.brand,
          v.weight,
          v.width,
          v.height,
        ]);
        
        try {
          await pool.query(query, params);
          console.log(`Inserted/updated ${chunk.length} variants (batch ${Math.floor(i / chunkSize) + 1})`);
        } catch (error) {
          console.error(`Error inserting batch:`, error.message);
        }
      }
    }
    
    // Final statistics
    const result = await pool.query(`
      SELECT 
        COUNT(*) as total_products,
        COUNT(CASE WHEN variant_options IS NOT NULL AND variant_options::text != 'null' THEN 1 END) as with_variants,
        COUNT(CASE WHEN upc IS NOT NULL THEN 1 END) as with_upc,
        COUNT(CASE WHEN bin_picking_number IS NOT NULL THEN 1 END) as with_bin
      FROM products
    `);
    
    console.log('\n=== Sync Complete ===');
    console.log('Database statistics:');
    console.log(`Total products: ${result.rows[0].total_products}`);
    console.log(`Products with variants: ${result.rows[0].with_variants}`);
    console.log(`Products with UPC: ${result.rows[0].with_upc}`);
    console.log(`Products with bin numbers: ${result.rows[0].with_bin}`);
    
  } catch (error) {
    console.error('Sync failed:', error);
  } finally {
    await pool.end();
  }
}

// Run the sync
syncAllVariants().catch(console.error);