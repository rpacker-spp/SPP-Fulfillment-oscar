// Simple sync trigger script
import fetch from 'node-fetch';

async function triggerSync() {
  try {
    console.log('Triggering product sync...');
    
    // First login to get session
    const loginResponse = await fetch('http://localhost:5000/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        username: 'admin@example.com',
        password: 'admin123'
      })
    });
    
    if (!loginResponse.ok) {
      console.log('Login failed, trying direct sync...');
      // Try to import and run sync directly
      process.env.NODE_ENV = 'development';
      
      const { syncService } = await import('./server/services/syncService.js');
      console.log('Starting manual full product sync...');
      const result = await syncService.syncProducts(true);
      console.log('Sync completed:', result);
      return;
    }
    
    // Get cookies from login
    const cookies = loginResponse.headers.get('set-cookie');
    
    // Trigger sync
    const syncResponse = await fetch('http://localhost:5000/api/admin/sync/products', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Cookie': cookies
      },
      body: JSON.stringify({ forceFullSync: true })
    });
    
    const result = await syncResponse.text();
    console.log('Sync trigger result:', result);
    
  } catch (error) {
    console.error('Error triggering sync:', error);
  }
}

triggerSync();