import { sendInvoice } from '../server/services/invoice-service';

async function resendCorrectedInvoices() {
  console.log('=== Resending Corrected Invoices ===\n');
  
  // Order 479365 - BlueCare
  console.log('📧 Sending invoice for order 479365 (BlueCare)...');
  try {
    const result1 = await sendInvoice('479365', 'invoices@bluecare.org.au', undefined, true, 'admin-correction', true);
    console.log(`   Result: ${result1.success ? '✅ Success' : '❌ Failed'} - ${result1.message}`);
  } catch (err: any) {
    console.log(`   ❌ Error: ${err.message}`);
  }
  
  // Order 479370 - Anglicare
  console.log('\n📧 Sending invoice for order 479370 (Anglicare)...');
  try {
    const result2 = await sendInvoice('479370', 'invoices@anglicaresq.org.au', undefined, true, 'admin-correction', true);
    console.log(`   Result: ${result2.success ? '✅ Success' : '❌ Failed'} - ${result2.message}`);
  } catch (err: any) {
    console.log(`   ❌ Error: ${err.message}`);
  }
  
  console.log('\n=== Done ===');
}

resendCorrectedInvoices().catch(console.error);
