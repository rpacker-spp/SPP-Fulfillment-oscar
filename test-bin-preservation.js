#!/usr/bin/env node

// Test script to verify bin picking number preservation during sync

async function testBinPreservation() {
  console.log('🔍 Testing Bin Picking Number Preservation\n');
  
  // First, check current state
  const response = await fetch('http://localhost:5000/api/sync/status', {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json'
    }
  });
  
  if (response.ok) {
    const data = await response.json();
    console.log('Current sync status:', data);
  }
  
  // Get sample of products with bin numbers
  const productsResponse = await fetch('http://localhost:5000/api/products/batch', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      skus: ['726672', '18155', '479206', '21924']
    })
  });
  
  if (productsResponse.ok) {
    const products = await productsResponse.json();
    console.log('\n📦 Sample Products Before Sync:');
    products.forEach(p => {
      console.log(`SKU: ${p.sku}, Bin: ${p.binPickingNumber || 'EMPTY'}`);
    });
  }
  
  console.log('\n⚠️  To test preservation:');
  console.log('1. Run the fix-sku-sync.ts script to populate bin numbers');
  console.log('2. Trigger a sync manually');
  console.log('3. Check if bin numbers are preserved');
}

testBinPreservation().catch(console.error);