// Focused bin picking number sync
import fetch from 'node-fetch';
import { Pool } from '@neondatabase/serverless';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const BIGCOMMERCE_API_URL = `https://api.bigcommerce.com/stores/${process.env.BIGCOMMERCE_STORE_HASH}/v2`;
const BIGCOMMERCE_TOKEN = process.env.BIGCOMMERCE_ACCESS_TOKEN;

async function fetchFromBigCommerce(endpoint) {
  const url = `${BIGCOMMERCE_API_URL}/${endpoint}`;
  console.log(`Fetching: ${url}`);
  
  const response = await fetch(url, {
    headers: {
      'X-Auth-Token': BIGCOMMERCE_TOKEN,
      'Accept': 'application/json'
    }
  });
  
  if (!response.ok) {
    throw new Error(`BigCommerce API error: ${response.status} ${response.statusText}`);
  }
  
  return response.json();
}

async function updateProductBin(sku, binPickingNumber) {
  const client = await pool.connect();
  try {
    const result = await client.query(
      'UPDATE products SET bin_picking_number = $1, updated_at = NOW() WHERE sku = $2',
      [binPickingNumber, sku]
    );
    return result.rowCount;
  } finally {
    client.release();
  }
}

async function syncBinPickingNumbers() {
  console.log('Starting focused bin picking number sync...');
  
  let page = 1;
  let totalUpdated = 0;
  let totalProcessed = 0;
  const limit = 50;
  
  while (page <= 20) { // Process first 1000 products
    try {
      console.log(`Processing page ${page}...`);
      
      const products = await fetchFromBigCommerce(`products?limit=${limit}&page=${page}`);
      
      if (!Array.isArray(products) || products.length === 0) {
        console.log('No more products to process');
        break;
      }
      
      for (const product of products) {
        totalProcessed++;
        
        if (product.bin_picking_number && product.bin_picking_number.trim() !== '') {
          const updated = await updateProductBin(product.sku, product.bin_picking_number.trim());
          if (updated > 0) {
            totalUpdated++;
            console.log(`Updated ${product.sku}: ${product.bin_picking_number}`);
          }
        }
      }
      
      // Rate limiting
      await new Promise(resolve => setTimeout(resolve, 200));
      page++;
      
    } catch (error) {
      console.error(`Error processing page ${page}:`, error);
      break;
    }
  }
  
  console.log(`Sync completed. Processed: ${totalProcessed}, Updated: ${totalUpdated}`);
  process.exit(0);
}

syncBinPickingNumbers().catch(error => {
  console.error('Sync failed:', error);
  process.exit(1);
});