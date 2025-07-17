import fetch from 'node-fetch';
import fs from 'fs';

async function login() {
  try {
    const response = await fetch('http://localhost:5000/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: 'online@superpharmacyplus.com.au',
        password: 'password123' // This is a test - you may need to use the correct password
      })
    });

    const data = await response.json();
    console.log('Login response:', response.status, data);
    
    const cookies = response.headers.get('set-cookie');
    if (cookies) {
      const sessionMatch = cookies.match(/session=([^;]+)/);
      if (sessionMatch) {
        console.log('Session cookie saved to cookies.txt');
        fs.writeFileSync('cookies.txt', sessionMatch[1]);
      }
    }
  } catch (error) {
    console.error('Error:', error);
  }
}

login();