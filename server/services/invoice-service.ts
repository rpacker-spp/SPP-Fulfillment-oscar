import { storage } from "../storage";
import { getPaymentStatusString } from "../utils/payment-status";
import { generateInvoicePDF, saveInvoicePDF, InvoiceData } from "./invoice-pdf";
import { sendInvoiceEmail } from "./invoice-email";
import { nanoid } from "nanoid";
import * as path from "path";
import * as fs from "fs/promises";
import { db } from "../db";
import { sql } from "drizzle-orm";

// Helper function to check if email is from eBay
function isEbayEmail(email: string): boolean {
  if (!email) return false;
  return email.toLowerCase().includes('@ebay.com');
}

interface BigCommerceOrder {
  id: number;
  date_created: string;
  status?: string;
  shipping_method?: string;
  shipping_description?: string;
  customer_message?: string;
  staff_notes?: string;
  consignments?: Array<{
    shipping_description?: string;
  }>;
  billing_address: {
    first_name: string;
    last_name: string;
    company?: string;
    street_1: string;
    street_2?: string;
    city: string;
    state: string;
    zip: string;
    country: string;
    phone?: string;
    email: string;
  };
  shipping_addresses?: Array<{
    first_name: string;
    last_name: string;
    company?: string;
    street_1: string;
    street_2?: string;
    city: string;
    state: string;
    zip: string;
    country: string;
    phone?: string;
    shipping_method?: string;
  }>;
  products: Array<{
    sku: string;
    name: string;
    quantity: number;
    price_ex_tax: string;
    price_inc_tax: string;
    total_ex_tax: string;
    total_inc_tax: string;
  }>;
  subtotal_ex_tax: string;
  subtotal_inc_tax: string;
  subtotal_excl_tax?: string;
  subtotal_tax_incl?: string;
  shipping_cost_ex_tax: string;
  shipping_cost_inc_tax: string;
  shipping_cost_excl_tax?: string;
  shipping_cost_tax_incl?: string;
  shipping_cost?: string;
  base_shipping_cost?: string;
  discount_amount?: string;
  coupon_discount?: string;
  total_tax: string;
  total_inc_tax: string;
  payment_method: string;
  payment_status?: string;
}

export async function fetchBigCommerceOrder(orderId: string): Promise<BigCommerceOrder> {
  // Prevent fetching BigCommerce orders for SHOPIFY orders
  if (orderId.startsWith('SHOPIFY-')) {
    throw new Error('Cannot fetch BigCommerce data for SHOPIFY orders');
  }
  
  const storeHash = process.env.BIGCOMMERCE_STORE_HASH;
  const accessToken = process.env.BIGCOMMERCE_ACCESS_TOKEN;
  
  if (!storeHash || !accessToken) {
    throw new Error('BigCommerce API credentials not configured');
  }
  
  // Validate order ID format
  if (!orderId || orderId.trim() === '') {
    throw new Error('Invalid order ID: empty or null');
  }
  
  // Fetch order details
  const orderResponse = await fetch(
    `https://api.bigcommerce.com/stores/${storeHash}/v2/orders/${orderId}`,
    {
      headers: {
        'X-Auth-Token': accessToken,
        'Accept': 'application/json'
      }
    }
  );
  
  if (!orderResponse.ok) {
    // Handle specific error cases with detailed logging
    if (orderResponse.status === 404) {
      console.log(`⚠️ Order ${orderId} not found in BigCommerce (404) - likely deleted or invalid`);
      throw new Error(`Order ${orderId} not found`);
    }
    if (orderResponse.status === 400) {
      console.log(`⚠️ Bad request for order ${orderId} (400) - invalid order ID format`);
      throw new Error(`Invalid order ID format: ${orderId}`);
    }
    if (orderResponse.status === 401 || orderResponse.status === 403) {
      console.error(`❌ Authentication error for order ${orderId} (${orderResponse.status}) - check API credentials`);
      throw new Error(`Authentication failed: ${orderResponse.statusText}`);
    }
    
    // Log the full error response for debugging other statuses
    const errorText = await orderResponse.text();
    console.error(`❌ BigCommerce API error for order ${orderId}: ${orderResponse.status} ${orderResponse.statusText}`, errorText);
    throw new Error(`Failed to fetch order: ${orderResponse.statusText}`);
  }
  
  const order = await orderResponse.json();
  
  // Fetch order products
  const productsResponse = await fetch(
    `https://api.bigcommerce.com/stores/${storeHash}/v2/orders/${orderId}/products`,
    {
      headers: {
        'X-Auth-Token': accessToken,
        'Accept': 'application/json'
      }
    }
  );
  
  if (!productsResponse.ok) {
    // Handle specific error cases for products fetch
    if (productsResponse.status === 404) {
      console.log(`⚠️ Products for order ${orderId} not found (404)`);
      throw new Error(`Products for order ${orderId} not found`);
    }
    if (productsResponse.status === 400) {
      console.log(`⚠️ Bad request fetching products for order ${orderId} (400)`);
      throw new Error(`Invalid request for order products: ${orderId}`);
    }
    const errorText = await productsResponse.text();
    console.error(`❌ Failed to fetch order products for ${orderId}: ${productsResponse.status}`, errorText);
    throw new Error(`Failed to fetch order products: ${productsResponse.statusText}`);
  }
  
  const products = await productsResponse.json();
  
  // Debugging removed - GST issue resolved ✅
  // Item 21965 confirmed GST-free, tax comes from shipping (correct)
  
  // Fetch shipping addresses
  const shippingResponse = await fetch(
    `https://api.bigcommerce.com/stores/${storeHash}/v2/orders/${orderId}/shipping_addresses`,
    {
      headers: {
        'X-Auth-Token': accessToken,
        'Accept': 'application/json'
      }
    }
  );
  
  const shipping_addresses = shippingResponse.ok ? await shippingResponse.json() : [];
  
  // Debugging completed - shipping method fields identified

  return {
    ...order,
    products,
    shipping_addresses
  };
}

export async function createInvoice(orderId: string, manualEmail?: string, allowDraft = false) {
  try {
    // Prevent invoice creation for SHOPIFY orders
    if (orderId.startsWith('SHOPIFY-')) {
      return {
        success: false,
        message: 'SHOPIFY orders are excluded from invoicing'
      };
    }
    
    // Check if invoice already exists
    const existingInvoice = await storage.getInvoiceByOrderId(orderId);
    
    if (existingInvoice) {
      // CRITICAL: Always fetch fresh order data to get current payment status
      // Payment method may have changed since draft was created (e.g., Pending → paid)
      console.log(`🔄 Fetching fresh order data to update payment status for order ${orderId}`);
      const order = await fetchBigCommerceOrder(orderId);
      
      // Update payment status using latest data from BigCommerce
      const billingEmail = manualEmail || order.billing_address.email;
      const currentPaymentStatus = getPaymentStatusString(order.payment_method, billingEmail);
      const isPaid = currentPaymentStatus === 'paid';
      
      // Check if payment status has changed
      let paymentStatusChanged = false;
      if (currentPaymentStatus !== existingInvoice.paymentStatus || order.payment_method !== existingInvoice.paymentMethod) {
        console.log(`⚠️ Payment status changed for order ${orderId}: ${existingInvoice.paymentMethod} (${existingInvoice.paymentStatus}) → ${order.payment_method} (${currentPaymentStatus})`);
        paymentStatusChanged = true;
        
        // Update invoice in database with new payment status
        await storage.updateInvoice(existingInvoice.id, {
          paymentMethod: order.payment_method,
          paymentStatus: currentPaymentStatus,
          amountPaid: isPaid ? existingInvoice.totals.grandTotal.toString() : '0',
          amountOwing: isPaid ? '0' : existingInvoice.totals.grandTotal.toString()
        });
        
        // Update existingInvoice object for PDF regeneration
        existingInvoice.paymentMethod = order.payment_method;
        existingInvoice.paymentStatus = currentPaymentStatus;
        existingInvoice.amountPaid = isPaid ? existingInvoice.totals.grandTotal.toString() : '0';
        existingInvoice.amountOwing = isPaid ? '0' : existingInvoice.totals.grandTotal.toString();
      }
      
      let pdfBuffer: Buffer | null = null;
      
      // If payment status changed, ALWAYS regenerate PDF - don't use cached version
      if (paymentStatusChanged) {
        console.log(`🔄 Regenerating PDF for order ${orderId} due to payment status change`);
        
        const invoiceData: InvoiceData = {
          orderId: order.id.toString(),
          orderDate: new Date(order.date_created),
          billingDetails: existingInvoice.billingDetails,
          shippingDetails: existingInvoice.shippingDetails,
          lineItems: existingInvoice.lineItems,
          totals: {
            subtotalExTax: existingInvoice.totals.subtotalExTax,
            subtotalIncTax: existingInvoice.totals.subtotalIncTax,
            shippingExTax: existingInvoice.totals.shippingExTax,
            shippingIncTax: existingInvoice.totals.shippingIncTax,
            discountAmount: (existingInvoice.totals as any).discountAmount || 0,
            taxTotal: existingInvoice.totals.taxTotal,
            grandTotal: existingInvoice.totals.grandTotal
          },
          shippingMethod: order.shipping_method || order.shipping_description,
          paymentMethod: existingInvoice.paymentMethod,  // Already updated above
          paymentStatus: existingInvoice.paymentStatus || undefined,  // Already updated above
          amountPaid: existingInvoice.amountPaid ? parseFloat(existingInvoice.amountPaid) : 0,
          amountOwing: existingInvoice.amountOwing ? parseFloat(existingInvoice.amountOwing) : 0,
          comments: order.customer_message?.trim() || undefined
        };
        
        const { pdfBuffer: newPdfBuffer } = await generateInvoicePDF(invoiceData);
        pdfBuffer = newPdfBuffer;
      }
      
      // For existing invoices, try to load PDF from App Storage first (only if payment status didn't change)
      if (!pdfBuffer) {
        console.log(`📄 Loading existing PDF for order ${orderId}, path: ${existingInvoice.pdfPath}`);
      
      try {
        // Check if PDF is stored in App Storage (paths starting with /objects/)
        if (existingInvoice.pdfPath && existingInvoice.pdfPath.startsWith('/objects/')) {
          console.log(`📦 Loading PDF from App Storage: ${existingInvoice.pdfPath}`);
          const { ObjectStorageService } = await import('../objectStorage');
          const objectStorageService = new ObjectStorageService();
          
          // Extract filename from the path /objects/invoices/filename.pdf
          const fileName = existingInvoice.pdfPath.split('/').pop();
          if (fileName) {
            pdfBuffer = await objectStorageService.getInvoicePDFBuffer(fileName);
            console.log(`✅ PDF loaded from App Storage, size: ${pdfBuffer.length} bytes`);
          }
        } else if (existingInvoice.pdfPath) {
          // Try to load from local filesystem (for older invoices)
          console.log(`📁 Loading PDF from local filesystem: ${existingInvoice.pdfPath}`);
          const fs = await import('fs/promises');
          const path = await import('path');
          
          const pdfPath = path.join(process.cwd(), existingInvoice.pdfPath);
          pdfBuffer = await fs.readFile(pdfPath);
          console.log(`✅ PDF loaded from filesystem, size: ${pdfBuffer.length} bytes`);
        }
      } catch (storageError) {
        console.warn(`⚠️ Failed to load existing PDF for order ${orderId}:`, storageError);
        // Will regenerate PDF below
      }
      
      // If PDF couldn't be loaded from storage, regenerate it
      if (!pdfBuffer) {
        console.log(`🔄 Regenerating PDF for order ${orderId} (original not accessible)`);
        
        // Fetch the order data to recreate the invoice data
        const order = await fetchBigCommerceOrder(orderId);
        
        const invoiceData: InvoiceData = {
          orderId: order.id.toString(),
          orderDate: new Date(order.date_created),
          billingDetails: existingInvoice.billingDetails,
          shippingDetails: existingInvoice.shippingDetails,
          lineItems: existingInvoice.lineItems,
          totals: {
            subtotalExTax: existingInvoice.totals.subtotalExTax,
            subtotalIncTax: existingInvoice.totals.subtotalIncTax,
            shippingExTax: existingInvoice.totals.shippingExTax,
            shippingIncTax: existingInvoice.totals.shippingIncTax,
            discountAmount: (existingInvoice.totals as any).discountAmount || 0,
            taxTotal: existingInvoice.totals.taxTotal,
            grandTotal: existingInvoice.totals.grandTotal
          },
          shippingMethod: order.shipping_method || order.shipping_description,
          paymentMethod: existingInvoice.paymentMethod,
          paymentStatus: existingInvoice.paymentStatus || undefined,
          amountPaid: existingInvoice.amountPaid ? parseFloat(existingInvoice.amountPaid) : 0,
          amountOwing: existingInvoice.amountOwing ? parseFloat(existingInvoice.amountOwing) : 0,
          comments: order.customer_message?.trim() || undefined
        };
        
        // Generate PDF buffer for email attachment
        const { pdfBuffer: newPdfBuffer } = await generateInvoicePDF(invoiceData);
        pdfBuffer = newPdfBuffer;
      }
      
      return {
        success: true,
        invoice: existingInvoice,
        pdfBuffer,
        message: 'Invoice already exists'
      };
    }
    
    // Fetch order from BigCommerce
    const order = await fetchBigCommerceOrder(orderId);
    
    // Check for eBay orders - exclude from invoicing
    if (isEbayEmail(order.billing_address.email)) {
      console.log(`🚫 EBAY ORDER EXCLUDED: Order ${orderId} has eBay email ${order.billing_address.email} - skipping invoice creation`);
      return {
        success: false,
        message: `eBay orders are excluded from invoicing (email: ${order.billing_address.email})`
      };
    }
    
    // ✅ SIMPLIFIED STATUS VALIDATION: Allow all valid order statuses
    // Block only: Declined, Cancelled, Disputed
    // Allow Pending (for draft creation), Incomplete (with allowDraft flag)
    const invalidStatuses = ['Declined', 'Cancelled', 'Disputed'];
    
    if (order.status && invalidStatuses.includes(order.status)) {
      return {
        success: false,
        message: `Cannot generate invoice for order ${orderId}. Order status is "${order.status}". Only valid orders can have invoices generated.`
      };
    }
    
    // Handle incomplete orders - require allowDraft flag
    if (order.status === 'Incomplete') {
      if (!allowDraft) {
        return {
          success: false,
          message: `Cannot generate invoice for order ${orderId}. Order status is "Incomplete". Use allowDraft=true to create draft invoices for incomplete orders.`
        };
      }
      console.log(`📝 Creating draft invoice for incomplete order ${orderId}`);
    }
    
    // ✅ ALLOW ALL OTHER VALID STATUSES: Awaiting Payment, Awaiting Fulfillment, Awaiting Shipment, Order Confirmed, Shipped, Completed
    // No additional restrictions needed - let the sweep service and webhook handler control which orders get invoices
    
    // Prepare invoice data - prioritize saved edits over original order data
    console.log(`🔍 REGENERATION DEBUG for order ${orderId}:`, {
      hasExistingInvoice: false,
      existingBillingDetails: undefined,
      orderBillingAddress: {
        firstName: order.billing_address.first_name,
        lastName: order.billing_address.last_name,
        company: order.billing_address.company,
        street1: order.billing_address.street_1,
        city: order.billing_address.city
      }
    });
    
    const invoiceData: InvoiceData = {
      orderId: order.id.toString(),
      orderDate: new Date(order.date_created),
      billingDetails: {
        firstName: order.billing_address.first_name,
        lastName: order.billing_address.last_name,
        company: order.billing_address.company,
        street1: order.billing_address.street_1,
        street2: order.billing_address.street_2,
        city: order.billing_address.city,
        state: order.billing_address.state,
        zipCode: order.billing_address.zip,
        country: order.billing_address.country || 'Australia',
        phone: order.billing_address.phone
      },
      shippingDetails: (order.shipping_addresses?.[0] ? {
        firstName: order.shipping_addresses[0].first_name,
        lastName: order.shipping_addresses[0].last_name,
        company: order.shipping_addresses[0].company,
        street1: order.shipping_addresses[0].street_1,
        street2: order.shipping_addresses[0].street_2,
        city: order.shipping_addresses[0].city,
        state: order.shipping_addresses[0].state,
        zipCode: order.shipping_addresses[0].zip,
        country: order.shipping_addresses[0].country || 'Australia',
        phone: order.shipping_addresses[0].phone
      } : {
        firstName: order.billing_address.first_name,
        lastName: order.billing_address.last_name,
        company: order.billing_address.company,
        street1: order.billing_address.street_1,
        street2: order.billing_address.street_2,
        city: order.billing_address.city,
        state: order.billing_address.state,
        zipCode: order.billing_address.zip,
        country: order.billing_address.country || 'Australia',
        phone: order.billing_address.phone
      }),
      lineItems: order.products.map(product => ({
        sku: product.sku,
        name: product.name,
        quantity: product.quantity,
        priceExTax: parseFloat(product.price_ex_tax),
        priceIncTax: parseFloat(product.price_inc_tax),
        totalExTax: parseFloat(product.total_ex_tax),
        totalIncTax: parseFloat(product.total_inc_tax)
      })),
      totals: {
        subtotalExTax: parseFloat(order.subtotal_ex_tax || order.subtotal_excl_tax || '0'),
        subtotalIncTax: parseFloat(order.subtotal_inc_tax || order.subtotal_tax_incl || '0'),
        shippingExTax: parseFloat(order.shipping_cost_ex_tax || order.shipping_cost_excl_tax || order.base_shipping_cost || '0'),
        shippingIncTax: parseFloat(order.shipping_cost_inc_tax || order.shipping_cost_tax_incl || order.shipping_cost || '0'),
        discountAmount: parseFloat(order.discount_amount || order.coupon_discount || '0'),
        taxTotal: parseFloat(order.total_tax || '0'),
        grandTotal: parseFloat(order.total_inc_tax || '0')
      },
      shippingMethod: (() => {
        const method = order.shipping_method || order.shipping_description || 
                      (order.consignments && order.consignments[0]?.shipping_description) ||
                      (order.shipping_addresses && order.shipping_addresses[0]?.shipping_method) || 
                      'Standard Shipping';
        // Replace "No Shipping Method" with "Shipping"
        return method === 'No Shipping Method' ? 'Shipping' : method;
      })(),
      paymentMethod: order.payment_method,
      paymentStatus: order.payment_status,
      comments: order.customer_message?.trim() || undefined
    };
    
    // Determine payment status using centralized logic
    // Geat2Go accounts (geat2go3@) are always marked as UNPAID
    const billingEmail = manualEmail || order.billing_address.email;
    const paymentStatus = getPaymentStatusString(invoiceData.paymentMethod, billingEmail);
    const isPaid = paymentStatus === 'paid';
    
    invoiceData.paymentStatus = paymentStatus;
    if (isPaid) {
      invoiceData.amountPaid = invoiceData.totals.grandTotal;
      invoiceData.amountOwing = 0;
    } else {
      invoiceData.amountOwing = invoiceData.totals.grandTotal;
      invoiceData.amountPaid = 0;
    }
    
    // Generate PDF
    const { pdfBuffer, fileName } = await generateInvoicePDF(invoiceData);
    
    // Save PDF to disk
    const { path: pdfPath, token } = await saveInvoicePDF(pdfBuffer, fileName);
    
    // Generate public URL - use relative URL for better compatibility
    const baseUrl = process.env.BASE_URL || '';
    const pdfUrl = baseUrl ? `${baseUrl}/api/invoices/pdf/${token}` : `/api/invoices/pdf/${token}`;
    
    // Save invoice in database with duplicate handling
    let invoice;
    try {
      invoice = await storage.createInvoice({
          orderId,
          billingEmail: manualEmail || order.billing_address.email,
          billingDetails: invoiceData.billingDetails,
          shippingDetails: invoiceData.shippingDetails,
          lineItems: invoiceData.lineItems,
          totals: invoiceData.totals,
          paymentMethod: invoiceData.paymentMethod,
          paymentStatus: invoiceData.paymentStatus || 'pending',
          amountPaid: invoiceData.amountPaid ? String(invoiceData.amountPaid) : '0',
          amountOwing: invoiceData.amountOwing ? String(invoiceData.amountOwing) : (invoiceData.totals?.grandTotal ? String(invoiceData.totals.grandTotal) : '0'),
          pdfUrl,
          pdfPath,
          pdfToken: token,
          externalPdfUrl: pdfUrl
        });
    } catch (error: any) {
      // Handle duplicate key constraint violation gracefully
      if (error.code === '23505' && error.constraint === 'invoices_order_id_unique') {
        console.log(`⚠️ Invoice already exists for order ${orderId} - retrieving existing invoice`);
        const existingInvoice = await storage.getInvoiceByOrderId(orderId);
        if (existingInvoice) {
          return {
            success: true,
            invoice: existingInvoice,
            pdfUrl: existingInvoice.pdfUrl || pdfUrl,
            pdfBuffer
          };
        }
      }
      // Re-throw other errors
      throw error;
    }
    
    // Record history
    await storage.createInvoiceHistory({
      invoiceId: invoice.id,
      action: 'generated',
      performedBy: 'system'
    });
    
    return {
      success: true,
      invoice,
      pdfUrl,
      pdfBuffer
    };
  } catch (error: any) {
    console.error('Error creating invoice:', error);
    throw error;
  }
}

export async function sendInvoice(
  orderId: string, 
  toEmail?: string,
  ccEmail?: string,
  allowDraft = false,
  performedBy?: string,
  manualOverride = false
) {
  let invoiceResult: Awaited<ReturnType<typeof createInvoice>> | undefined;
  
  try {
    // Prevent invoice sending for SHOPIFY orders (expected exclusion - no notification)
    if (orderId.startsWith('SHOPIFY-')) {
      return {
        success: false,
        message: 'SHOPIFY orders are excluded from invoicing',
        expectedFailure: true // Flag to skip error notifications
      };
    }
    
    // CRITICAL SAFETY CHECK: Prevent sending invoices for orders older than 14 days (unless manual override or allowDraft)
    // Note: allowDraft bypasses age check (used by sweep service for backfill)
    if (!manualOverride && !allowDraft) {
      try {
        let order = await storage.getOrderByBigCommerceId(orderId);
        
        // If order not in local database, fetch from BigCommerce
        if (!order) {
          console.log(`📡 Order ${orderId} not in local database, fetching from BigCommerce for age verification...`);
          const bcOrder = await fetchBigCommerceOrder(orderId);
          const orderDate = new Date(bcOrder.date_created);
          const daysSinceOrder = Math.floor((Date.now() - orderDate.getTime()) / (1000 * 60 * 60 * 24));
          
          if (daysSinceOrder > 14) {
            console.log(`🚫 BLOCKED INVOICE EMAIL: Order ${orderId} is ${daysSinceOrder} days old (limit: 14 days) - order date: ${orderDate.toISOString()}`);
            return {
              success: false,
              message: `Cannot send invoice for order older than 14 days (${daysSinceOrder} days old)`,
              expectedFailure: true // Age limit is a safety check, not an error
            };
          }
        } else if (order.dateCreated) {
          const orderDate = new Date(order.dateCreated);
          const daysSinceOrder = Math.floor((Date.now() - orderDate.getTime()) / (1000 * 60 * 60 * 24));
          if (daysSinceOrder > 14) {
            console.log(`🚫 BLOCKED INVOICE EMAIL: Order ${orderId} is ${daysSinceOrder} days old (limit: 14 days) - order date: ${orderDate.toISOString()}`);
            return {
              success: false,
              message: `Cannot send invoice for order older than 14 days (${daysSinceOrder} days old)`,
              expectedFailure: true // Age limit is a safety check, not an error
            };
          }
        }
      } catch (ageCheckError: any) {
        console.warn(`⚠️ Could not verify order age for ${orderId}, blocking as safety measure:`, ageCheckError);
        // Send error notification - this is an unexpected failure
        const { sendErrorNotification } = await import('./invoice-email');
        await sendErrorNotification(
          orderId,
          toEmail || 'unknown',
          `Age verification failed: ${ageCheckError.message}`,
          'AGE_CHECK_FAILED',
          undefined,
          performedBy || 'system',
          'age_verification'
        );
        return {
          success: false,
          message: 'Cannot verify order age - blocked as safety measure'
        };
      }
    } else if (allowDraft) {
      console.log(`🔓 ALLOW DRAFT: Bypassing 14-day age restriction for order ${orderId} (used by sweep service)`);
    } else {
      console.log(`🔓 MANUAL OVERRIDE: Bypassing 14-day age restriction for order ${orderId}`);
    }
    
    // Get or create invoice (assign to outer-scoped variable for catch block access)
    invoiceResult = await createInvoice(orderId, toEmail, allowDraft);
    
    if (!invoiceResult.success || !invoiceResult.invoice) {
      // Send error notification - invoice creation failure is unexpected
      const { sendErrorNotification } = await import('./invoice-email');
      await sendErrorNotification(
        orderId,
        toEmail || 'unknown',
        'Failed to create invoice',
        'INVOICE_CREATION_FAILED',
        undefined,
        performedBy || 'system',
        'invoice_creation'
      );
      throw new Error('Failed to create invoice');
    }
    
    const invoice = invoiceResult.invoice;
    const recipientEmail = toEmail || invoice.billingEmail;
    
    // Check for eBay email - exclude from sending (expected exclusion - no notification)
    if (isEbayEmail(recipientEmail)) {
      console.log(`🚫 EBAY EMAIL EXCLUDED: Order ${orderId} recipient ${recipientEmail} is an eBay address - skipping email send`);
      return {
        success: false,
        message: `eBay email addresses are excluded from invoicing (email: ${recipientEmail})`,
        expectedFailure: true // Flag to skip error notifications
      };
    }
    
    // **ATOMIC LOCK: Use database-level mutex to prevent concurrent sends**
    // This prevents race conditions from multiple near-simultaneous webhooks
    // Uses sending_lock_at for lock acquisition, only sets last_sent_at AFTER successful delivery
    const deduplicationWindow = performedBy === 'webhook' ? 30 * 60 * 1000 : 5 * 60 * 1000;
    const lockCutoff = new Date(Date.now() - deduplicationWindow);
    
    // Atomic UPDATE: Only succeed if not currently locked AND not recently sent
    const lockResult = await db.execute(
      sql`UPDATE invoices 
          SET sending_lock_at = CURRENT_TIMESTAMP,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = ${invoice.id} 
            AND (sending_lock_at IS NULL OR sending_lock_at < ${lockCutoff})
            AND (last_sent_at IS NULL OR last_sent_at < ${lockCutoff})
          RETURNING id`
    );
    
    // Check if we acquired the lock (row was updated)
    if (!lockResult.rows || lockResult.rows.length === 0) {
      // Another process is sending or recently sent
      console.log(`🛑 ATOMIC LOCK FAILED: Invoice ${invoice.id} for order ${orderId} - already locked or recently sent`);
      
      // Get last send info for logging
      const currentInvoice = await storage.getInvoice(invoice.id);
      const minutesAgo = currentInvoice?.lastSentAt 
        ? Math.floor((Date.now() - currentInvoice.lastSentAt.getTime()) / 60000)
        : 0;
      
      return {
        success: true,
        invoice,
        message: `Email already sent ${minutesAgo} minutes ago for order ${orderId}`,
        skipReason: 'atomic_lock_failed',
        lastSentAt: currentInvoice?.lastSentAt
      };
    }
    
    console.log(`🔒 ATOMIC LOCK ACQUIRED: Sending invoice for order ${orderId} (invoice ${invoice.id})`);
    
    // Fetch order data for email template variables
    let orderData = null;
    try {
      const order = await storage.getOrderByBigCommerceId(orderId);
      let paymentMethod = 'Online Payment'; // Default fallback
      let bcOrder = null;
      
      console.log(`DEBUG: Fetching order data for ${orderId}:`, {
        orderFound: !!order,
        orderKeys: order ? Object.keys(order) : [],
        totalIncTax: order?.totalIncTax,
        dateCreated: order?.dateCreated
      });
      
      // If order not in local database, fetch from BigCommerce
      if (!order) {
        console.log(`📡 Order ${orderId} not in local database, fetching from BigCommerce for email template...`);
        bcOrder = await fetchBigCommerceOrder(orderId);
        paymentMethod = bcOrder.payment_method || 'Online Payment';
        
        // Create order data from BigCommerce response
        orderData = {
          id: orderId,
          date_created: bcOrder.date_created,
          status: bcOrder.status || 'Pending',
          total_inc_tax: bcOrder.total_inc_tax,
          total_ex_tax: bcOrder.subtotal_ex_tax,
          subtotal_inc_tax: bcOrder.subtotal_inc_tax,
          subtotal_ex_tax: bcOrder.subtotal_ex_tax,
          shipping_cost_inc_tax: bcOrder.shipping_cost_inc_tax,
          shipping_cost_ex_tax: bcOrder.shipping_cost_ex_tax,
          total_tax: bcOrder.total_tax,
          payment_method: paymentMethod,
          shipping_method: bcOrder.shipping_method || bcOrder.shipping_description,
          billing_address: {
            first_name: bcOrder.billing_address.first_name,
            last_name: bcOrder.billing_address.last_name,
            company: bcOrder.billing_address.company,
            email: bcOrder.billing_address.email
          },
          shipping_addresses: bcOrder.shipping_addresses?.map(addr => ({
            first_name: addr.first_name,
            last_name: addr.last_name,
            company: addr.company
          })) || [],
          shippingFirstName: bcOrder.shipping_addresses?.[0]?.first_name,
          shippingLastName: bcOrder.shipping_addresses?.[0]?.last_name,
          shippingCompany: bcOrder.shipping_addresses?.[0]?.company
        };
        
        console.log(`✅ Order data fetched from BigCommerce:`, {
          hasData: !!orderData,
          totalIncTax: orderData.total_inc_tax,
          dateCreated: orderData.date_created,
          billingFirstName: orderData.billing_address?.first_name,
          shippingFirstName: orderData.shippingFirstName
        });
      } else {
        // Order found in local database, use it
        // Fetch payment method from BigCommerce API (skip for SHOPIFY orders)
        if (!orderId.startsWith('SHOPIFY-')) {
          try {
            const storeHash = process.env.BIGCOMMERCE_STORE_HASH;
            const accessToken = process.env.BIGCOMMERCE_ACCESS_TOKEN;
            
            if (storeHash && accessToken) {
              const response = await fetch(
                `https://api.bigcommerce.com/stores/${storeHash}/v2/orders/${orderId}`,
                {
                  headers: {
                    'X-Auth-Client': process.env.BIGCOMMERCE_CLIENT_ID || '',
                    'X-Auth-Token': accessToken,
                    'Content-Type': 'application/json',
                    'Accept': 'application/json'
                  }
                }
              );
              
              if (response.ok) {
                const bcOrderTemp = await response.json();
                paymentMethod = bcOrderTemp.payment_method || 'Online Payment';
              }
            }
          } catch (apiError) {
            console.log('Could not fetch payment method from BigCommerce, using default');
          }
        }
        
        // Create order data object for email template with full order details
        orderData = {
          id: orderId,
          date_created: order.dateCreated?.toISOString(),
          status: order.orderStatus || 'Pending',
          total_inc_tax: order.totalIncTax || order.orderTotal,
          total_ex_tax: order.totalExTax,
          subtotal_inc_tax: order.subtotalIncTax,
          subtotal_ex_tax: order.subtotalExTax,
          shipping_cost_inc_tax: order.shippingCostIncTax,
          shipping_cost_ex_tax: order.shippingCostExTax,
          total_tax: order.totalIncTax && order.totalExTax ? 
            (parseFloat(order.totalIncTax.toString()) - parseFloat(order.totalExTax.toString())).toFixed(2) : null,
          payment_method: paymentMethod,
          shipping_method: order.shippingMethod,
          tracking_number: order.trackingNumber,
          carrier: order.carrier,
          date_shipped: order.dateShipped?.toISOString(),
          billing_address: {
            first_name: order.billingFirstName,
            last_name: order.billingLastName,
            company: order.billingCompany,
            email: order.customerEmail || invoice.billingEmail
          },
          shipping_addresses: order.shippingFirstName ? [{
            first_name: order.shippingFirstName,
            last_name: order.shippingLastName,
            company: order.shippingCompany
          }] : [],
          shippingFirstName: order.shippingFirstName,
          shippingLastName: order.shippingLastName,
          shippingCompany: order.shippingCompany
        };
        
        console.log(`DEBUG: Order data constructed from local database:`, {
          hasData: !!orderData,
          totalIncTax: orderData.total_inc_tax,
          dateCreated: orderData.date_created,
          billingFirstName: orderData.billing_address?.first_name,
          shippingFirstName: orderData.shippingFirstName
        });
      }
    } catch (error) {
      console.error('Error fetching order data for email template:', error);
      // Create minimal fallback data from invoice as last resort
      orderData = {
        id: orderId,
        date_created: invoice.createdAt?.toISOString(),
        total_inc_tax: invoice.totals?.grandTotal,
        payment_method: invoice.paymentMethod || 'Online Payment',
        billing_address: {
          first_name: invoice.billingDetails?.firstName || 'Valued',
          last_name: invoice.billingDetails?.lastName || 'Customer',
          email: invoice.billingEmail
        }
      };
    }

    // Validate PDF buffer before sending email
    if (!invoiceResult.pdfBuffer) {
      throw new Error('PDF generation failed - no PDF buffer available for email attachment');
    }

    // Send email
    const emailResult = await sendInvoiceEmail({
      toEmail: recipientEmail,
      ccEmail,
      orderId,
      pdfBuffer: invoiceResult.pdfBuffer,
      fileName: `invoice-${orderId}.pdf`,
      orderData: orderData
    });
    
    // Update invoice based on email result
    if (emailResult.success) {
      // SUCCESS: Set last_sent_at and increment send_count, clear lock
      await db.execute(
        sql`UPDATE invoices 
            SET last_sent_at = CURRENT_TIMESTAMP,
                send_count = COALESCE(send_count, 0) + 1,
                sending_lock_at = NULL,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ${invoice.id}`
      );
      console.log(`✅ Invoice ${invoice.id} sent successfully, lock released`);
    } else {
      // FAILURE: Clear lock to allow retry, don't set last_sent_at
      await db.execute(
        sql`UPDATE invoices 
            SET sending_lock_at = NULL,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ${invoice.id}`
      );
      console.log(`❌ Invoice ${invoice.id} send failed, lock released for retry`);
    }
    
    // Record history
    await storage.createInvoiceHistory({
      invoiceId: invoice.id,
      action: emailResult.success ? 'sent' : 'failed',
      sentTo: recipientEmail,
      sentCc: ccEmail,
      emailStatus: emailResult.success ? 'sent' : 'failed',
      emailError: emailResult.error,
      sendgridMessageId: emailResult.messageId,
      performedBy: performedBy || 'system'
    });
    
    return {
      success: emailResult.success,
      message: emailResult.success ? 'Invoice sent successfully' : 'Failed to send invoice',
      error: emailResult.error,
      invoice
    };
  } catch (error: any) {
    console.error('Error sending invoice:', error);
    
    // Clear lock on exception to allow retry (only if invoice was created)
    if (typeof invoiceResult !== 'undefined' && invoiceResult?.invoice?.id) {
      try {
        await db.execute(
          sql`UPDATE invoices 
              SET sending_lock_at = NULL,
                  updated_at = CURRENT_TIMESTAMP
              WHERE id = ${invoiceResult.invoice.id}`
        );
        console.log(`❌ Invoice ${invoiceResult.invoice.id} exception, lock released for retry`);
      } catch (lockError) {
        console.error('Failed to release lock after exception:', lockError);
      }
    }
    
    // Send error notification for unexpected failures
    try {
      const { sendErrorNotification } = await import('./invoice-email');
      await sendErrorNotification(
        orderId,
        toEmail || 'unknown',
        error.message,
        error.code || 'UNEXPECTED_ERROR',
        error.statusCode,
        performedBy || 'system',
        'invoice_send'
      );
    } catch (notificationError) {
      console.error('Failed to send error notification:', notificationError);
    }
    
    return {
      success: false,
      message: 'Failed to send invoice',
      error: error.message
    };
  }
}

export async function updateB2BInvoice(quoteId: string, pdfUrl: string) {
  const storeHash = process.env.BIGCOMMERCE_STORE_HASH;
  const accessToken = process.env.BIGCOMMERCE_B2B_ACCESS_TOKEN;
  
  if (!storeHash || !accessToken) {
    throw new Error('B2B API credentials not configured');
  }
  
  const response = await fetch(
    `https://api.bigcommerce.com/stores/${storeHash}/v3/io/invoices`,
    {
      method: 'PUT',
      headers: {
        'X-Auth-Token': accessToken,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        quoteId,
        externalPdfUrlstring: pdfUrl
      })
    }
  );
  
  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Failed to update B2B invoice: ${error}`);
  }
  
  return await response.json();
}