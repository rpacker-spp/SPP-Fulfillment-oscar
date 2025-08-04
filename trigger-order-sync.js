// Script to trigger full order sync to update price data
async function triggerOrderSync() {
  try {
    console.log('Triggering full order sync to update price data...');
    
    const response = await fetch('http://localhost:5000/api/admin/sync/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        // You'll need to add authentication headers if required
      },
      body: JSON.stringify({
        forceFullSync: true // Force full sync to update all orders
      })
    });
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const result = await response.json();
    console.log('Sync triggered:', result);
    
    // Check sync status
    let syncComplete = false;
    while (!syncComplete) {
      await new Promise(resolve => setTimeout(resolve, 5000)); // Wait 5 seconds
      
      const statusResponse = await fetch('http://localhost:5000/api/admin/sync/status', {
        headers: {
          // Add authentication headers if required
        }
      });
      
      if (statusResponse.ok) {
        const status = await statusResponse.json();
        console.log('Sync status:', status);
        
        if (status.status === 'completed' || status.status === 'failed') {
          syncComplete = true;
          console.log('Sync finished with status:', status.status);
        }
      }
    }
  } catch (error) {
    console.error('Error triggering sync:', error);
  }
}

// Note: This script requires authentication. You may need to:
// 1. Add authentication headers
// 2. Or run it from within the application context
// 3. Or manually trigger the sync from the admin interface

console.log(`
To trigger order sync manually:

1. Use curl with authentication:
   curl -X POST http://localhost:5000/api/admin/sync/orders \\
     -H "Content-Type: application/json" \\
     -H "Cookie: YOUR_AUTH_COOKIE" \\
     -d '{"forceFullSync": true}'

2. Or implement this in the admin interface for easier access

The sync will update all orders with price data from BigCommerce.
`);