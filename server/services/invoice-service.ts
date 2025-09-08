import { storage } from "../storage";
import { generateInvoicePDF, saveInvoicePDF, InvoiceData } from "./invoice-pdf";
import { sendInvoiceEmail } from "./invoice-email";
import { nanoid } from "nanoid";
import * as path from "path";
import * as fs from "fs/promises";

interface BigCommerceOrder {
  id: number;
  date_created: string;
  status?: string;
  shipping_method?: string;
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
  shipping_cost_ex_tax: string;
  shipping_cost_inc_tax: string;
  total_tax: string;
  total_inc_tax: string;
  payment_method: string;
  payment_status?: string;
}

export async function fetchBigCommerceOrder(orderId: string): Promise<BigCommerceOrder> {
  const storeHash = process.env.BIGCOMMERCE_STORE_HASH;
  const accessToken = process.env.BIGCOMMERCE_ACCESS_TOKEN;
  
  if (!storeHash || !accessToken) {
    throw new Error('BigCommerce API credentials not configured');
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
    throw new Error(`Failed to fetch order products: ${productsResponse.statusText}`);
  }
  
  const products = await productsResponse.json();
  
  // DEBUG: Log raw BigCommerce data for tax analysis
  if (orderId === '478977') {
    console.log(`\n🔍 DEBUG - BigCommerce Order ${orderId} Analysis:`);
    console.log(`Order total_tax: ${order.total_tax}`);
    console.log(`Order total_inc_tax: ${order.total_inc_tax}`);
    console.log(`Order subtotal_ex_tax: ${order.subtotal_ex_tax}`);
    console.log(`Order subtotal_inc_tax: ${order.subtotal_inc_tax}`);
    
    console.log(`\n📦 Products in order ${orderId}:`);
    products.forEach((product: any) => {
      console.log(`  SKU: ${product.sku} | ${product.name}`);
      console.log(`    price_ex_tax: ${product.price_ex_tax}`);
      console.log(`    price_inc_tax: ${product.price_inc_tax}`); 
      console.log(`    total_ex_tax: ${product.total_ex_tax}`);
      console.log(`    total_inc_tax: ${product.total_inc_tax}`);
      console.log(`    quantity: ${product.quantity}`);
      
      // Special focus on item 21965
      if (product.sku === '21965') {
        console.log(`  🎯 ITEM 21965 (Should be GST-free):`);
        console.log(`    Raw BigCommerce tax data:`);
        console.log(`    price_ex_tax: $${product.price_ex_tax}`);
        console.log(`    price_inc_tax: $${product.price_inc_tax}`);
        console.log(`    Calculated tax per unit: $${(parseFloat(product.price_inc_tax) - parseFloat(product.price_ex_tax)).toFixed(2)}`);
        console.log(`    total_ex_tax: $${product.total_ex_tax}`);
        console.log(`    total_inc_tax: $${product.total_inc_tax}`);
        console.log(`    Calculated total tax: $${(parseFloat(product.total_inc_tax) - parseFloat(product.total_ex_tax)).toFixed(2)}`);
      }
      console.log('');
    });
  }
  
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

export async function createInvoice(orderId: string, manualEmail?: string) {
  try {
    // Check if invoice already exists
    const existingInvoice = await storage.getInvoiceByOrderId(orderId);
    
    if (existingInvoice && !manualEmail) {
      return {
        success: true,
        invoice: existingInvoice,
        message: 'Invoice already exists'
      };
    }
    
    // Fetch order from BigCommerce
    const order = await fetchBigCommerceOrder(orderId);
    
    // Validate order status - prevent invoice generation for incomplete orders
    // Allow "Awaiting Payment" for Bank Deposit orders as they need invoices for payment
    const invalidStatuses = ['Incomplete', 'Declined', 'Cancelled', 'Disputed'];
    const isBankDeposit = order.payment_method?.toLowerCase().includes('bank') || order.payment_method?.toLowerCase().includes('deposit');
    
    if (order.status && invalidStatuses.includes(order.status)) {
      return {
        success: false,
        message: `Cannot generate invoice for order ${orderId}. Order status is "${order.status}". Only completed orders can have invoices generated.`
      };
    }
    
    // Allow "Awaiting Payment" only for Bank Deposit orders
    if (order.status === 'Awaiting Payment' && !isBankDeposit) {
      return {
        success: false,
        message: `Cannot generate invoice for order ${orderId}. Order status is "${order.status}". Only bank deposit orders awaiting payment can have invoices generated.`
      };
    }
    
    // Prepare invoice data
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
      shippingDetails: order.shipping_addresses?.[0] ? {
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
      },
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
      paymentStatus: order.payment_status
    };
    
    // Determine payment status
    const isPaid = ['paypal', 'credit card', 'creditcard'].includes(invoiceData.paymentMethod?.toLowerCase() || '');
    if (isPaid) {
      invoiceData.paymentStatus = 'paid';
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
    
    // Save or update invoice in database
    let invoice;
    if (existingInvoice) {
      invoice = await storage.updateInvoice(existingInvoice.id, {
        billingEmail: manualEmail || order.billing_address.email,
        billingDetails: invoiceData.billingDetails,
        shippingDetails: invoiceData.shippingDetails,
        lineItems: invoiceData.lineItems,
        totals: invoiceData.totals,
        paymentMethod: invoiceData.paymentMethod,
        paymentStatus: invoiceData.paymentStatus || 'pending',
        amountPaid: invoiceData.amountPaid?.toString() || '0',
        amountOwing: invoiceData.amountOwing?.toString() || invoiceData.totals.grandTotal.toString(),
        pdfUrl,
        pdfPath,
        pdfToken: token,
        externalPdfUrl: pdfUrl
      });
    } else {
      invoice = await storage.createInvoice({
        orderId,
        billingEmail: manualEmail || order.billing_address.email,
        billingDetails: invoiceData.billingDetails,
        shippingDetails: invoiceData.shippingDetails,
        lineItems: invoiceData.lineItems,
        totals: invoiceData.totals,
        paymentMethod: invoiceData.paymentMethod,
        paymentStatus: invoiceData.paymentStatus || 'pending',
        amountPaid: invoiceData.amountPaid?.toString() || '0',
        amountOwing: invoiceData.amountOwing?.toString() || invoiceData.totals.grandTotal.toString(),
        pdfUrl,
        pdfPath,
        pdfToken: token,
        externalPdfUrl: pdfUrl
      });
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
  performedBy?: string
) {
  try {
    // Get or create invoice
    const invoiceResult = await createInvoice(orderId, toEmail);
    
    if (!invoiceResult.success || !invoiceResult.invoice) {
      throw new Error('Failed to create invoice');
    }
    
    const invoice = invoiceResult.invoice;
    const recipientEmail = toEmail || invoice.billingEmail;
    
    // Fetch order data for email template variables
    let orderData = null;
    try {
      const order = await storage.getOrderByBigCommerceId(orderId);
      let paymentMethod = 'Online Payment'; // Default fallback
      
      console.log(`DEBUG: Fetching order data for ${orderId}:`, {
        orderFound: !!order,
        orderKeys: order ? Object.keys(order) : [],
        totalIncTax: order?.totalIncTax,
        dateCreated: order?.dateCreated
      });
      
      // Fetch payment method from BigCommerce API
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
            const bcOrder = await response.json();
            paymentMethod = bcOrder.payment_method || 'Online Payment';
          }
        }
      } catch (apiError) {
        console.log('Could not fetch payment method from BigCommerce, using default');
      }
      
      if (order) {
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
        
        console.log(`DEBUG: Order data constructed:`, {
          hasData: !!orderData,
          totalIncTax: orderData.total_inc_tax,
          dateCreated: orderData.date_created,
          billingFirstName: orderData.billing_address?.first_name,
          shippingFirstName: orderData.shippingFirstName
        });
      } else {
        console.log(`DEBUG: No order found for ${orderId}, creating fallback data`);
        // Create fallback data from invoice if order not found
        
        orderData = {
          id: orderId,
          date_created: invoice.createdAt?.toISOString(),
          total_inc_tax: invoice.totals?.grandTotal,
          payment_method: paymentMethod,
          billing_address: {
            first_name: 'Valued',
            last_name: 'Customer',
            email: invoice.billingEmail
          }
        };
      }
    } catch (error) {
      console.error('Error fetching order data for email template:', error);
      // Create minimal fallback data
      orderData = {
        id: orderId,
        payment_method: 'Online Payment',
        billing_address: {
          first_name: 'Valued',
          last_name: 'Customer',
          email: invoice.billingEmail
        }
      };
    }

    // Send email
    const emailResult = await sendInvoiceEmail({
      toEmail: recipientEmail,
      ccEmail,
      orderId,
      pdfBuffer: invoiceResult.pdfBuffer!,
      fileName: `invoice-${orderId}.pdf`,
      orderData: orderData
    });
    
    // Update invoice
    await storage.updateInvoice(invoice.id, {
      lastSentAt: new Date()
    });
    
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