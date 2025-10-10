/**
 * Australian GST Calculator Utilities
 * 
 * Handles GST calculations for the Australian tax system where:
 * - GST rate is 10% (0.10)
 * - Product prices are GST-inclusive 
 * - Shipping ALWAYS includes 10% GST
 * - Need to extract GST component for BigCommerce B2B API
 */

export const GST_RATE = 0.10; // 10% GST for Australia

export interface GstCalculation {
  priceExGst: number;
  priceIncGst: number;
  gstAmount: number;
  gstRate: number;
}

export interface ProductGstData {
  sku: string;
  name: string;
  quantity: number;
  unitPriceIncGst: number;
  unitPriceExGst: number;
  unitGstAmount: number;
  totalPriceIncGst: number;
  totalPriceExGst: number;
  totalGstAmount: number;
  isGstExempt: boolean;
  taxClassId: number;
}

export interface QuoteTaxSummary {
  productSubtotalExGst: number;
  productSubtotalIncGst: number;
  productGstTotal: number;
  shippingExGst: number;
  shippingIncGst: number;
  shippingGstAmount: number;
  totalExGst: number;
  totalIncGst: number;
  totalGstAmount: number;
}

/**
 * Calculate GST component from GST-inclusive price
 * Formula: GST Amount = (inclusive_price × GST_RATE) ÷ (1 + GST_RATE)
 */
export function calculateGstFromInclusive(priceIncGst: number, gstRate: number = GST_RATE): GstCalculation {
  const gstAmount = (priceIncGst * gstRate) / (1 + gstRate);
  const priceExGst = priceIncGst - gstAmount;
  
  return {
    priceExGst: parseFloat(priceExGst.toFixed(2)),
    priceIncGst: parseFloat(priceIncGst.toFixed(2)),
    gstAmount: parseFloat(gstAmount.toFixed(2)),
    gstRate
  };
}

/**
 * Calculate GST-inclusive price from GST-exclusive price
 * Formula: Inclusive Price = exclusive_price × (1 + GST_RATE)
 */
export function calculateGstInclusive(priceExGst: number, gstRate: number = GST_RATE): GstCalculation {
  const gstAmount = priceExGst * gstRate;
  const priceIncGst = priceExGst + gstAmount;
  
  return {
    priceExGst: parseFloat(priceExGst.toFixed(2)),
    priceIncGst: parseFloat(priceIncGst.toFixed(2)),
    gstAmount: parseFloat(gstAmount.toFixed(2)),
    gstRate
  };
}

/**
 * Calculate GST for a single product line item
 */
export function calculateProductGst(
  sku: string,
  name: string,
  quantity: number,
  unitPriceIncGst: number,
  taxClassId: number = 0,
  isGstExempt: boolean = false
): ProductGstData {
  
  // GST-exempt products (tax_class_id = 1 typically)
  if (isGstExempt || taxClassId === 1) {
    return {
      sku,
      name,
      quantity,
      unitPriceIncGst,
      unitPriceExGst: unitPriceIncGst, // No GST to remove
      unitGstAmount: 0,
      totalPriceIncGst: unitPriceIncGst * quantity,
      totalPriceExGst: unitPriceIncGst * quantity,
      totalGstAmount: 0,
      isGstExempt: true,
      taxClassId
    };
  }
  
  // Standard GST calculation for taxable products
  const unitCalc = calculateGstFromInclusive(unitPriceIncGst);
  const totalPriceIncGst = unitPriceIncGst * quantity;
  const totalPriceExGst = unitCalc.priceExGst * quantity;
  const totalGstAmount = unitCalc.gstAmount * quantity;
  
  return {
    sku,
    name,
    quantity,
    unitPriceIncGst,
    unitPriceExGst: unitCalc.priceExGst,
    unitGstAmount: unitCalc.gstAmount,
    totalPriceIncGst: parseFloat(totalPriceIncGst.toFixed(2)),
    totalPriceExGst: parseFloat(totalPriceExGst.toFixed(2)),
    totalGstAmount: parseFloat(totalGstAmount.toFixed(2)),
    isGstExempt: false,
    taxClassId
  };
}

/**
 * Calculate shipping GST (shipping ALWAYS includes 10% GST in Australia)
 */
export function calculateShippingGst(shippingIncGst: number): GstCalculation {
  return calculateGstFromInclusive(shippingIncGst, GST_RATE);
}

/**
 * Calculate complete quote tax summary for BigCommerce B2B API
 */
export function calculateQuoteTaxSummary(
  products: ProductGstData[],
  shippingIncGst: number
): QuoteTaxSummary {
  
  // Sum all product totals
  const productSubtotalExGst = products.reduce((sum, p) => sum + p.totalPriceExGst, 0);
  const productSubtotalIncGst = products.reduce((sum, p) => sum + p.totalPriceIncGst, 0);
  const productGstTotal = products.reduce((sum, p) => sum + p.totalGstAmount, 0);
  
  // Calculate shipping GST
  const shippingCalc = calculateShippingGst(shippingIncGst);
  
  // Calculate overall totals
  const totalExGst = productSubtotalExGst + shippingCalc.priceExGst;
  const totalIncGst = productSubtotalIncGst + shippingIncGst;
  const totalGstAmount = productGstTotal + shippingCalc.gstAmount;
  
  return {
    productSubtotalExGst: parseFloat(productSubtotalExGst.toFixed(2)),
    productSubtotalIncGst: parseFloat(productSubtotalIncGst.toFixed(2)),
    productGstTotal: parseFloat(productGstTotal.toFixed(2)),
    shippingExGst: shippingCalc.priceExGst,
    shippingIncGst,
    shippingGstAmount: shippingCalc.gstAmount,
    totalExGst: parseFloat(totalExGst.toFixed(2)),
    totalIncGst: parseFloat(totalIncGst.toFixed(2)),
    totalGstAmount: parseFloat(totalGstAmount.toFixed(2))
  };
}

/**
 * Format GST calculations for BigCommerce B2B API
 * 
 * CRITICAL: For Australian GST-inclusive pricing:
 * - Send GST-inclusive prices (customers see final prices)
 * - DO NOT send taxTotal field (causes BigCommerce to add tax on top)
 * - BigCommerce B2B will display prices as-is
 * 
 * BigCommerce B2B API fields:
 * - subtotal: Product total INC-GST (final price customers see)
 * - grandTotal: Product total INC-GST after discount
 * - totalAmount: Complete total INC-GST including shipping
 * - shippingTotal: Shipping INC-GST
 * - NO taxTotal field (omitted for GST-inclusive pricing)
 */
export function formatForBigCommerceB2bApi(
  taxSummary: QuoteTaxSummary,
  discount: number = 0
): {
  subtotal: number;
  grandTotal: number;
  totalAmount: number;
  shippingTotal: number;
  taxTotal?: number; // Optional, only for GST breakdown in our system
} {
  // ✅ CRITICAL FIX: Send INC-GST prices, do NOT include taxTotal field
  // Round all values to 2 decimal places to avoid precision errors
  const subtotal = parseFloat(taxSummary.productSubtotalIncGst.toFixed(2));
  const grandTotal = parseFloat((taxSummary.productSubtotalIncGst - discount).toFixed(2));
  const totalAmount = parseFloat((taxSummary.totalIncGst - discount).toFixed(2));
  const shippingTotal = parseFloat(taxSummary.shippingIncGst.toFixed(2));
  
  // Calculate tax for reference but DON'T include in return for B2B API
  const taxTotal = parseFloat(taxSummary.totalGstAmount.toFixed(2));
  
  return {
    subtotal, // Products INC-GST
    grandTotal, // Products INC-GST after discount
    totalAmount, // Complete total INC-GST
    shippingTotal // Shipping INC-GST
    // taxTotal intentionally omitted - prevents BigCommerce from adding tax on top
  };
}