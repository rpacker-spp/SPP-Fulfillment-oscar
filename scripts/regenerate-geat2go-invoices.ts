import { db } from '../server/db';
import { invoices } from '../shared/schema';
import { eq, isNull, or } from 'drizzle-orm';

async function regenerateGeat2GoInvoices() {
  console.log('🚀 Starting regeneration of geat2go3 invoices without PDFs...\n');
  
  // Get all geat2go3 invoices without PDFs
  const invoicesWithoutPdf = await db.select()
    .from(invoices)
    .where(eq(invoices.billingEmail, 'geat2go3@superpharmacyplus.com.au'));
  
  const toRegenerate = invoicesWithoutPdf.filter(inv => !inv.pdfUrl || !inv.pdfPath);
  
  console.log(`📊 Found ${toRegenerate.length} invoices without PDFs\n`);
  
  if (toRegenerate.length === 0) {
    console.log('✅ No invoices need regeneration!');
    return;
  }
  
  // Import services dynamically to ensure proper initialization
  const { createInvoice, sendInvoice } = await import('../server/services/invoice-service');
  const { storage } = await import('../server/storage');
  
  let successful = 0;
  let failed = 0;
  const errors: { orderId: string; error: string }[] = [];
  
  for (let i = 0; i < toRegenerate.length; i++) {
    const invoice = toRegenerate[i];
    const progress = `[${i + 1}/${toRegenerate.length}]`;
    
    try {
      console.log(`${progress} Processing order ${invoice.orderId}...`);
      
      // Delete existing placeholder invoice
      await storage.deleteInvoice(invoice.id);
      console.log(`  🗑️ Deleted placeholder invoice ${invoice.id}`);
      
      // Regenerate with PDF and send
      const result = await sendInvoice(
        invoice.orderId, 
        invoice.billingEmail, 
        undefined, 
        true, // allowDraft
        'bulk-regenerate', 
        true // manualOverride
      );
      
      if (result.success) {
        console.log(`  ✅ Successfully regenerated and sent`);
        successful++;
      } else {
        console.log(`  ❌ Failed: ${result.message}`);
        failed++;
        errors.push({ orderId: invoice.orderId, error: result.message || 'Unknown error' });
      }
      
      // Small delay to avoid overwhelming the system (PDF generation uses browser)
      await new Promise(resolve => setTimeout(resolve, 2000));
      
    } catch (error: any) {
      console.log(`  ❌ Error: ${error.message}`);
      failed++;
      errors.push({ orderId: invoice.orderId, error: error.message });
    }
  }
  
  console.log('\n' + '='.repeat(50));
  console.log('📊 SUMMARY');
  console.log('='.repeat(50));
  console.log(`✅ Successful: ${successful}`);
  console.log(`❌ Failed: ${failed}`);
  console.log(`📋 Total: ${toRegenerate.length}`);
  
  if (errors.length > 0) {
    console.log('\n❌ ERRORS:');
    errors.forEach(e => console.log(`  - Order ${e.orderId}: ${e.error}`));
  }
  
  console.log('\n✅ Script completed!');
}

regenerateGeat2GoInvoices().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
