const fetch = require('node-fetch');

async function login() {
  try {
    // Try to log in as superpharmacyplus@gmail.com
    const response = await fetch('http://localhost:5000/api/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: 'superpharmacyplus@gmail.com',
        password: 'test123' // This might not be the right password
      })
    });

    const text = await response.text();
    console.log('Response status:', response.status);
    console.log('Response:', text);
    
    // Extract session cookie
    const cookies = response.headers.get('set-cookie');
    if (cookies) {
      const sessionMatch = cookies.match(/session=([^;]+)/);
      if (sessionMatch) {
        console.log('Session cookie:', sessionMatch[1]);
        // Save to cookies.txt
        require('fs').writeFileSync('cookies.txt', sessionMatch[1]);
      }
    }
  } catch (error) {
    console.error('Error:', error);
  }
}

login();
