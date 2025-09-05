// Test script to create invoice for order 460495
// Run this in the browser console while on the invoices page

async function testInvoiceCreation() {
  try {
    console.log('Testing invoice creation for order 460495...');
    
    // First, fetch the order from BigCommerce
    const orderResponse = await fetch('/api/bigcommerce/order/460495');
    if (!orderResponse.ok) {
      throw new Error(`Failed to fetch order: ${orderResponse.status}`);
    }
    const orderData = await orderResponse.json();
    console.log('Order data fetched:', {
      orderId: orderData.id,
      customer: `${orderData.billing_address?.first_name} ${orderData.billing_address?.last_name}`,
      total: orderData.total_inc_tax,
      status: orderData.status
    });
    
    // Create the invoice
    const invoiceResponse = await fetch('/api/invoices', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        orderId: 460495,
        sendEmail: false // Don't send email during test
      })
    });
    
    if (!invoiceResponse.ok) {
      const error = await invoiceResponse.text();
      throw new Error(`Failed to create invoice: ${error}`);
    }
    
    const invoice = await invoiceResponse.json();
    console.log('Invoice created successfully!', {
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoice_number,
      pdfUrl: invoice.pdf_url,
      status: invoice.status
    });
    
    // Fetch the created invoice to verify
    const verifyResponse = await fetch(`/api/invoices/order/460495`);
    if (verifyResponse.ok) {
      const verifiedInvoice = await verifyResponse.json();
      console.log('Invoice verified:', verifiedInvoice);
    }
    
    return invoice;
    
  } catch (error) {
    console.error('Error during invoice test:', error);
    throw error;
  }
}

// Run the test
testInvoiceCreation().then(invoice => {
  console.log('✅ Invoice test completed successfully!');
  console.log('You can view the PDF at:', invoice.pdf_url);
}).catch(error => {
  console.error('❌ Invoice test failed:', error);
});