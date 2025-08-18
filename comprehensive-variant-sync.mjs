import fetch from 'node:fetch';

const STORE_HASH = process.env.BIGCOMMERCE_STORE_HASH;
const CLIENT_ID = process.env.BIGCOMMERCE_CLIENT_ID;
const ACCESS_TOKEN = process.env.BIGCOMMERCE_ACCESS_TOKEN;
const DATABASE_URL = process.env.DATABASE_URL;

console.log('Starting comprehensive variant sync...');
console.log(`Store: ${STORE_HASH ? 'Configured' : 'Missing'}`);

// Test fetching variants directly
async function testVariantFetch() {
  try {
    const response = await fetch(
      `https://api.bigcommerce.com/stores/${STORE_HASH}/v3/catalog/variants?limit=5`,
      {
        headers: {
          'X-Auth-Client': CLIENT_ID,
          'X-Auth-Token': ACCESS_TOKEN,
          'Accept': 'application/json'
        }
      }
    );
    
    if (response.ok) {
      const data = await response.json();
      console.log(`BigCommerce has ${data.meta.pagination.total} total variants`);
      console.log('Sample variants:', data.data.map(v => v.sku).slice(0, 5));
      return data.meta.pagination.total;
    } else {
      console.error('Failed to fetch variants:', response.status);
    }
  } catch (error) {
    console.error('Error:', error.message);
  }
}

testVariantFetch();
