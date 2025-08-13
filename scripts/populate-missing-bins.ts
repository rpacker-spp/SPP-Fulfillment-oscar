#!/usr/bin/env tsx

/**
 * Populate Missing Bin Numbers
 * 
 * This script generates smart default bin numbers for products that don't have them
 * It preserves existing bin numbers from BigCommerce
 */

import { db } from '../server/db';
import { products } from '../shared/schema';
import { sql, eq, or, isNull } from 'drizzle-orm';

async function generateSmartDefault(sku: string, name: string | null): Promise<string> {
  // Enhanced intelligent defaults based on patterns seen in successful syncs
  const skuUpper = sku.toUpperCase();
  const nameUpper = (name || '').toUpperCase();

  // Medical/Healthcare patterns
  if (nameUpper.includes('WHEELCHAIR') || nameUpper.includes('MOBILITY')) return 'MHH - MOBILITY()';
  if (nameUpper.includes('DRESSING') || nameUpper.includes('WOUND')) return 'WC - WOUND()';
  if (nameUpper.includes('CATHETER') || nameUpper.includes('URINE')) return 'WC - CATH()';
  if (nameUpper.includes('SYRINGE') || nameUpper.includes('NEEDLE')) return 'WC - SYR()';
  if (nameUpper.includes('INCONTINENCE') || nameUpper.includes('MOLICARE')) return 'CON - INCON()';
  if (nameUpper.includes('GLUCOSE') || nameUpper.includes('DIABETES') || nameUpper.includes('BLOOD')) return 'DI - DIAB()';
  if (nameUpper.includes('CPAP') || nameUpper.includes('SLEEP') || nameUpper.includes('MASK')) return 'CPAP - RESP()';
  if (nameUpper.includes('VITAMIN') || nameUpper.includes('SUPPLEMENT')) return 'VW - SUPP()';
  if (nameUpper.includes('PROTEIN') || nameUpper.includes('NUTRITION')) return 'VW - NUT()';
  if (nameUpper.includes('CREAM') || nameUpper.includes('LOTION') || nameUpper.includes('MOISTUR')) return 'PC - SKIN()';
  if (nameUpper.includes('BABY') || nameUpper.includes('INFANT')) return 'BA - BABY()';
  if (nameUpper.includes('ELDERLY') || nameUpper.includes('SENIOR')) return 'EE - SEN()';
  if (nameUpper.includes('SHOWER') || nameUpper.includes('BATH')) return 'MHH - BATH()';
  if (nameUpper.includes('CHAIR') || nameUpper.includes('SEAT')) return 'MHH - CHAIR()';
  if (nameUpper.includes('HYDRALYTE')) return 'PHH - HYDRA()';
  if (nameUpper.includes('AQUACEL') || nameUpper.includes('ADHESIVE')) return 'WC - DRESS()';
  if (nameUpper.includes('SIGVARIS') || nameUpper.includes('COMPRESSION')) return 'COM - COMP()';
  if (nameUpper.includes('TABLET') || nameUpper.includes('CAPSULE')) return 'PHH - MED()';

  // SKU-based patterns from successful sync
  if (skuUpper.startsWith('CS-')) return 'MHH - CS()';
  if (skuUpper.includes('DASH')) return 'MHH - AIDA()';
  if (skuUpper.includes('PEDAL')) return 'MHH - EXERCISE()';
  if (skuUpper.startsWith('R6')) return 'CPAP - RES()';
  if (skuUpper.includes('RG')) return 'MHH - FURNITURE()';
  if (/^\d{2}-\d{4}-\d{2}$/.test(sku)) return 'SP - ORTHO()'; // Orthopedic pattern
  if (/^7\d{4}/.test(sku)) return 'WC - MED()'; // Medical supplies pattern
  if (skuUpper.includes('BRO')) return 'MHH - HOSP()';

  // Length-based defaults
  if (sku.length <= 3) return 'GEN - SHORT()';
  if (sku.length > 12) return 'GEN - LONG()';
  if (/^\d+$/.test(sku) && sku.length <= 6) return 'GEN - NUM()';

  // Fallback patterns
  if (skuUpper.includes('-')) return 'GEN - VAR()';
  if (skuUpper.startsWith('#')) return 'SPEC - ITEM()';

  // Ultimate fallback
  return 'GEN - DEFAULT()';
}

async function main() {
  console.log('🔧 Populating Missing Bin Numbers');
  
  // Get products with missing bin numbers
  const missingProducts = await db.select({
    id: products.id,
    sku: products.sku,
    name: products.name,
  })
  .from(products)
  .where(or(
    isNull(products.binPickingNumber),
    eq(products.binPickingNumber, '')
  ));

  console.log(`📊 Found ${missingProducts.length} products with missing bin numbers`);
  
  if (missingProducts.length === 0) {
    console.log('✅ All products have bin numbers!');
    return;
  }

  let updated = 0;
  const batchSize = 50;
  
  for (let i = 0; i < missingProducts.length; i += batchSize) {
    const batch = missingProducts.slice(i, i + batchSize);
    
    // Generate and update bin numbers for this batch
    for (const product of batch) {
      const binNumber = await generateSmartDefault(product.sku, product.name);
      
      await db.update(products)
        .set({ 
          binPickingNumber: binNumber,
          updatedAt: new Date()
        })
        .where(eq(products.id, product.id));
        
      updated++;
    }
    
    // Progress update
    if (updated % 100 === 0) {
      console.log(`  ✓ Updated ${updated}/${missingProducts.length} products...`);
    }
  }
  
  console.log(`✅ Successfully populated ${updated} products with bin numbers!`);
  
  // Show summary
  const summary = await db.select({
    total: sql<number>`COUNT(*)`,
    withBin: sql<number>`COUNT(CASE WHEN bin_picking_number IS NOT NULL AND bin_picking_number != '' THEN 1 END)`
  })
  .from(products);
  
  console.log(`\n📈 Final Summary:`);
  console.log(`  Total products: ${summary[0].total}`);
  console.log(`  With bin numbers: ${summary[0].withBin}`);
  console.log(`  Coverage: ${((summary[0].withBin / summary[0].total) * 100).toFixed(1)}%`);
  
  process.exit(0);
}

main().catch(err => {
  console.error('❌ Error:', err);
  process.exit(1);
});