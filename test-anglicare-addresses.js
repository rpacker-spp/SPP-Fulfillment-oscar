// Test script to debug Anglicare address issue
const fetch = require('node-fetch');

async function testAnglicareAddresses() {
  try {
    // First, get all companies to find Anglicare's ID
    console.log('Fetching all companies...');
    const companiesResponse = await fetch('http://localhost:5000/api/b2b-companies', {
      headers: {
        'Cookie': 'connect.sid=your_session_cookie_here'
      }
    });
    
    if (!companiesResponse.ok) {
      console.log('Companies API failed:', companiesResponse.status);
      return;
    }
    
    const companies = await companiesResponse.json();
    console.log(`Found ${companies.length} companies`);
    
    // Find Anglicare companies
    const anglicareCompanies = companies.filter(c => 
      c.name.toLowerCase().includes('anglicare')
    );
    
    console.log('Anglicare companies found:', anglicareCompanies);
    
    if (anglicareCompanies.length === 0) {
      console.log('No Anglicare companies found');
      return;
    }
    
    // Test address loading for each Anglicare company
    for (const company of anglicareCompanies) {
      console.log(`\nTesting addresses for ${company.name} (ID: ${company.id})`);
      
      const addressResponse = await fetch(`http://localhost:5000/api/b2b-companies/${company.id}/addresses`, {
        headers: {
          'Cookie': 'connect.sid=your_session_cookie_here'
        }
      });
      
      if (addressResponse.ok) {
        const addresses = await addressResponse.json();
        console.log(`Found ${addresses.length} addresses for ${company.name}`);
        if (addresses.length > 0) {
          console.log('Sample address:', addresses[0]);
        }
      } else {
        console.log(`Address API failed for ${company.name}:`, addressResponse.status);
      }
    }
    
  } catch (error) {
    console.error('Test failed:', error);
  }
}

testAnglicareAddresses();