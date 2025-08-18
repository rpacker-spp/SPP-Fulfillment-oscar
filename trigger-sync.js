const fs = require('fs');
const path = require('path');

// Load environment variables
require('dotenv').config();

// Import the sync service directly
const { syncService } = require('./server/services/syncService');

async function runFullVariantSync() {
  console.log('Starting comprehensive variant sync...');
  console.log('BigCommerce Store:', process.env.BIGCOMMERCE_STORE_HASH ? 'Configured' : 'Missing');
  
  try {
    // Force a full sync
    const result = await syncService.syncProducts(true);
    console.log('Sync completed:', result);
  } catch (error) {
    console.error('Sync failed:', error.message);
  }
}

runFullVariantSync();
