// Quick test script to test V3 API sync changes
import https from 'https';

const BIGCOMMERCE_API_TOKEN = process.env.BIGCOMMERCE_ACCESS_TOKEN;
const STORE_HASH = 'js3ghti4c3';

async function fetchV3Product() {
  const options = {
    hostname: 'api.bigcommerce.com',
    path: `/stores/${STORE_HASH}/v3/catalog/products?include=images,variants&limit=1&sku=726672`,
    method: 'GET',
    headers: {
      'X-Auth-Token': BIGCOMMERCE_API_TOKEN,
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    }
  };

  return new Promise((resolve, reject) => {
    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          resolve(parsed);
        } catch (e) {
          reject(e);
        }
      });
    });
    req.on('error', reject);
    req.end();
  });
}

async function main() {
  try {
    console.log('Testing V3 API for SKU 726672...');
    const result = await fetchV3Product();
    
    if (result.data && result.data.length > 0) {
      const product = result.data[0];
      console.log('\n=== Product Data ===');
      console.log(`SKU: ${product.sku}`);
      console.log(`Name: ${product.name}`);
      console.log(`ID: ${product.id}`);
      console.log(`Images: ${product.images ? product.images.length : 0}`);
      console.log(`Variants: ${product.variants ? product.variants.length : 0}`);
      
      if (product.images && product.images.length > 0) {
        console.log('\n=== First Image ===');
        const img = product.images[0];
        console.log(`Image ID: ${img.id}`);
        console.log(`Zoom URL: ${img.url_zoom}`);
        console.log(`Thumbnail URL: ${img.url_thumbnail}`);
        console.log(`Is Thumbnail: ${img.is_thumbnail}`);
      }
      
      if (product.variants && product.variants.length > 0) {
        console.log('\n=== First Variant ===');
        const variant = product.variants[0];
        console.log(`Variant ID: ${variant.id}`);
        console.log(`Variant SKU: ${variant.sku}`);
        console.log(`UPC: ${variant.upc || 'none'}`);
        console.log(`GTIN: ${variant.gtin || 'none'}`);
      }
    } else {
      console.log('No product found with SKU 726672');
    }
  } catch (error) {
    console.error('Error:', error.message);
  }
}

main();