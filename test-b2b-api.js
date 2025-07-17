async function testB2BApi() {
  try {
    // First authenticate
    const authResponse = await fetch('http://localhost:5000/api/auth/user', {
      headers: {
        'X-Replit-User-Email': 'online@superpharmacyplus.com.au',
        'X-Replit-User-Id': '3',
        'X-Replit-User-Name': 'Warehouse User'
      }
    });
    
    if (!authResponse.ok) {
      console.error('Authentication failed');
      return;
    }
    
    const cookies = authResponse.headers.get('set-cookie');
    
    // Test B2B API
    const testResponse = await fetch('http://localhost:5000/api/b2b-test', {
      headers: {
        'X-Replit-User-Email': 'online@superpharmacyplus.com.au',
        'X-Replit-User-Id': '3',
        'X-Replit-User-Name': 'Warehouse User',
        'Cookie': cookies
      }
    });
    
    const result = await testResponse.json();
    console.log('B2B API Test Results:');
    console.log(JSON.stringify(result, null, 2));
    
  } catch (error) {
    console.error('Error testing B2B API:', error);
  }
}

testB2BApi();