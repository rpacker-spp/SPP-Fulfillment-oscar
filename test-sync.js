const fetch = require('node-fetch');

async function testSync() {
  const baseUrl = 'http://localhost:5000';
  
  // First login to get a session
  console.log('Logging in...');
  const loginResponse = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email: 'rpacker@gmail.com',
      password: 'test' // You'll need to provide the correct password
    }),
  });

  if (!loginResponse.ok) {
    console.error('Login failed:', await loginResponse.text());
    return;
  }

  const cookies = loginResponse.headers.get('set-cookie');
  console.log('Login successful');

  // Test sync status
  console.log('\nChecking sync status...');
  const statusResponse = await fetch(`${baseUrl}/api/admin/sync/status`, {
    headers: {
      'Cookie': cookies
    }
  });

  if (statusResponse.ok) {
    const status = await statusResponse.json();
    console.log('Sync status:', JSON.stringify(status, null, 2));
  } else {
    console.error('Failed to get sync status:', await statusResponse.text());
  }

  // Trigger product sync
  console.log('\nTriggering product sync...');
  const syncResponse = await fetch(`${baseUrl}/api/admin/sync/products`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Cookie': cookies
    },
    body: JSON.stringify({ forceFullSync: false })
  });

  if (syncResponse.ok) {
    const result = await syncResponse.json();
    console.log('Sync started:', JSON.stringify(result, null, 2));
  } else {
    console.error('Failed to start sync:', await syncResponse.text());
  }
}

testSync().catch(console.error);