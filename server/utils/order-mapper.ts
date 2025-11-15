import type { InsertOrder } from '@shared/schema';

/**
 * Maps a BigCommerce order to the local database format (InsertOrder)
 * This is shared between webhook handler and sync service to ensure consistency
 */
export function mapBigCommerceOrderToLocal(
  bcOrder: any,
  orderItems: any[] = [],
  shippingMethod: string = '',
  trackingNumber: string | null = null,
  carrier: string | null = null,
  dateShipped: Date | null = null
): InsertOrder {
  // Extract customer name
  const customerName = bcOrder.billing_address 
    ? `${bcOrder.billing_address.first_name || ''} ${bcOrder.billing_address.last_name || ''}`.trim()
    : 'Unknown Customer';
  
  // Extract customer email
  const customerEmail = bcOrder.billing_address?.email || bcOrder.customer_email || '';
  
  // Extract shipping address - first try shipping_addresses array, then fall back to billing
  const shippingAddress = bcOrder.shipping_addresses?.[0] || bcOrder.billing_address || {};
  
  return {
    bigcommerceOrderId: bcOrder.id.toString(),
    customerName,
    customerEmail,
    items: orderItems,
    communicationStatus: 'Not Contacted',
    lastSyncedAt: new Date(),
    bigcommerceModifiedAt: bcOrder.date_modified ? new Date(bcOrder.date_modified) : null,
    orderStatus: bcOrder.status,
    orderTotal: bcOrder.total_inc_tax?.toString(),
    shippingMethod,
    paymentMethod: bcOrder.payment_method || null,
    // Financial details
    subtotalExTax: bcOrder.subtotal_ex_tax?.toString(),
    subtotalIncTax: bcOrder.subtotal_inc_tax?.toString(),
    totalExTax: bcOrder.total_ex_tax?.toString(),
    totalIncTax: bcOrder.total_inc_tax?.toString(),
    shippingCostExTax: bcOrder.shipping_cost_ex_tax?.toString(),
    shippingCostIncTax: bcOrder.shipping_cost_inc_tax?.toString(),
    // Billing address
    billingFirstName: bcOrder.billing_address?.first_name || null,
    billingLastName: bcOrder.billing_address?.last_name || null,
    billingCompany: bcOrder.billing_address?.company || null,
    billingStreet1: bcOrder.billing_address?.street_1 || null,
    billingStreet2: bcOrder.billing_address?.street_2 || null,
    billingCity: bcOrder.billing_address?.city || null,
    billingState: bcOrder.billing_address?.state || null,
    billingZip: bcOrder.billing_address?.zip || null,
    billingCountry: bcOrder.billing_address?.country || null,
    billingPhone: bcOrder.billing_address?.phone || null,
    // Shipping address (from shipping_addresses or fall back to billing)
    shippingFirstName: shippingAddress.first_name || null,
    shippingLastName: shippingAddress.last_name || null,
    shippingCompany: shippingAddress.company || null,
    shippingStreet1: shippingAddress.street_1 || shippingAddress.street1 || null,
    shippingStreet2: shippingAddress.street_2 || shippingAddress.street2 || null,
    shippingCity: shippingAddress.city || null,
    shippingState: shippingAddress.state || null,
    shippingZip: shippingAddress.zip || null,
    shippingCountry: shippingAddress.country || null,
    shippingPhone: shippingAddress.phone || null,
    // Tracking info
    trackingNumber,
    carrier,
    dateShipped,
    // Order dates
    dateCreated: bcOrder.date_created ? new Date(bcOrder.date_created) : null,
    dateModified: bcOrder.date_modified ? new Date(bcOrder.date_modified) : null
  };
}

/**
 * Maps BigCommerce order products to local format with bin picking numbers
 */
export async function mapOrderProducts(
  products: any[],
  storage: any
): Promise<any[]> {
  return await Promise.all(products.map(async (product: any) => {
    // Look up bin picking number from our products table
    let binPickingNumber = null;
    const localProduct = await storage.getProductBySku(product.sku);
    if (localProduct) {
      binPickingNumber = localProduct.binPickingNumber;
    }
    
    return {
      product_id: product.product_id || product.id,
      name: product.name,
      sku: product.sku,
      quantity: product.quantity,
      base_price: product.base_price,
      price_inc_tax: product.price_inc_tax,
      price_ex_tax: product.price_ex_tax,
      total_inc_tax: product.total_inc_tax,
      total_ex_tax: product.total_ex_tax,
      binPickingNumber
    };
  }));
}