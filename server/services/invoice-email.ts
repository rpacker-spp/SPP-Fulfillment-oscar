import sgMail from '@sendgrid/mail';
import { InvoiceHistory } from '@shared/schema';
import { storage } from '../storage';
import { format } from 'date-fns';

// Initialize SendGrid
sgMail.setApiKey(process.env.SENDGRID_API_KEY || '');

export interface EmailInvoiceParams {
  toEmail: string;
  ccEmail?: string;
  orderId: string;
  pdfBuffer: Buffer;
  fileName: string;
  orderData?: any; // BigCommerce order data for template variables
}

export interface EmailResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

// Default email template
const DEFAULT_EMAIL_TEMPLATE = `Dear {{customerName}},

Thank you for your order #{{orderId}}. Please find your tax invoice attached for the amount of {{orderTotal}}.

Order Date: {{orderDate}}
Payment Method: {{paymentMethod}}

Shipping to: {{shippingFirstName}} {{shippingLastName}}
{{shippingCompany}}

To view the progress of your order, or to track shipping please login to your account at SuperPharmacyPlus.

If you have any questions about this invoice, please contact us at {{supportEmail}}.

Best regards,
SuperPharmacyPlus Team`;

// Template variable substitution
function substituteVariables(template: string, variables: Record<string, any>): string {
  let result = template;
  
  for (const [key, value] of Object.entries(variables)) {
    const regex = new RegExp(`{{${key}}}`, 'g');
    result = result.replace(regex, value || '');
  }
  
  return result;
}

// Extract template variables from order data
function extractTemplateVariables(orderData: any, orderId: string): Record<string, any> {
  const billingAddress = orderData?.billing_address || {};
  const customerName = `${billingAddress.first_name || ''} ${billingAddress.last_name || ''}`.trim() || 'Valued Customer';
  
  // Helper function to format currency
  const formatCurrency = (amount: any) => {
    if (!amount && amount !== 0) return '';
    try {
      const numValue = typeof amount === 'number' ? amount : parseFloat(String(amount));
      if (isNaN(numValue)) return '';
      return `$${numValue.toFixed(2)}`;
    } catch {
      return '';
    }
  };
  
  // Helper function to format date
  const formatDate = (dateString: any) => {
    if (!dateString) return '';
    try {
      return format(new Date(dateString), 'dd/MM/yyyy');
    } catch {
      return '';
    }
  };
  
  return {
    // Core order info
    orderId: orderId,
    customerName: customerName,
    customerEmail: billingAddress.email || '',
    companyName: billingAddress.company || '',
    invoiceNumber: orderId, // Using order ID as invoice number
    
    // Financial details
    orderTotal: formatCurrency(orderData?.total_inc_tax),
    subtotalExTax: formatCurrency(orderData?.subtotal_ex_tax),
    subtotalIncTax: formatCurrency(orderData?.subtotal_inc_tax),
    totalExTax: formatCurrency(orderData?.total_ex_tax),
    totalIncTax: formatCurrency(orderData?.total_inc_tax),
    taxTotal: formatCurrency(orderData?.total_tax),
    shippingCostExTax: formatCurrency(orderData?.shipping_cost_ex_tax),
    shippingCostIncTax: formatCurrency(orderData?.shipping_cost_inc_tax),
    
    // Order status and method info
    orderStatus: orderData?.status || 'Pending',
    paymentMethod: orderData?.payment_method || 'Online Payment',
    shippingMethod: orderData?.shipping_method || '',
    
    // Tracking and shipping
    trackingNumber: orderData?.tracking_number || '',
    carrier: orderData?.carrier || '',
    dateShipped: formatDate(orderData?.date_shipped),
    
    // Dates
    orderDate: formatDate(orderData?.date_created),
    currentDate: format(new Date(), 'dd/MM/yyyy'),
    
    // Shipping address info
    shippingFirstName: orderData?.shipping_addresses?.[0]?.first_name || orderData?.shippingFirstName || '',
    shippingLastName: orderData?.shipping_addresses?.[0]?.last_name || orderData?.shippingLastName || '',
    shippingCompany: orderData?.shipping_addresses?.[0]?.company || orderData?.shippingCompany || '',
    
    // Contact info
    supportEmail: 'online@superpharmacyplus.com.au',
    companyEmail: 'online@superpharmacyplus.com.au'
  };
}

// Email validation helper
function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

export async function sendInvoiceEmail(params: EmailInvoiceParams): Promise<EmailResult> {
  const { toEmail, ccEmail, orderId, pdfBuffer, fileName, orderData } = params;
  
  try {
    // Validate required parameters
    if (!pdfBuffer) {
      throw new Error(`PDF buffer is required but was not provided for order ${orderId}`);
    }
    
    // Validate email addresses before sending
    if (!isValidEmail(toEmail)) {
      throw new Error(`Invalid recipient email address: ${toEmail}`);
    }
    
    if (ccEmail && !isValidEmail(ccEmail)) {
      throw new Error(`Invalid CC email address: ${ccEmail}`);
    }
    // Get custom email template from settings
    const templateSetting = await storage.getInvoiceSetting('email_template');
    const emailTemplate = templateSetting?.value || DEFAULT_EMAIL_TEMPLATE;
    
    // Extract variables for template substitution
    const variables = extractTemplateVariables(orderData, orderId);
    
    // Debug logging for orderData structure
    console.log(`OrderData structure for Order #${orderId}:`, {
      hasOrderData: !!orderData,
      keys: orderData ? Object.keys(orderData) : [],
      total_inc_tax: orderData?.total_inc_tax,
      date_created: orderData?.date_created,
      billing_address: orderData?.billing_address ? 'present' : 'missing'
    });
    
    // Debug logging for template variables
    console.log(`Template variables for Order #${orderId}:`, {
      orderTotal: variables.orderTotal,
      orderDate: variables.orderDate,
      customerName: variables.customerName,
      paymentMethod: variables.paymentMethod
    });
    
    // Substitute variables in the template
    const customizedBody = substituteVariables(emailTemplate, variables);
    
    // Always CC to onlineinvoices@superpharmacyplus.com.au
    const ccAddresses = ['onlineinvoices@superpharmacyplus.com.au'];
    if (ccEmail && ccEmail !== 'onlineinvoices@superpharmacyplus.com.au') {
      ccAddresses.push(ccEmail);
    }
    
    // Create HTML version of the email
    const htmlBody = customizedBody
      .replace(/\n/g, '<br>')
      .replace(/{{supportEmail}}/g, '<a href="mailto:online@superpharmacyplus.com.au">online@superpharmacyplus.com.au</a>')
      .replace(/SuperPharmacyPlus\./g, '<a href="https://superpharmacyplus.com.au/#/login">SuperPharmacyPlus</a>.');
    
    const msg = {
      to: toEmail,
      cc: ccAddresses,
      from: 'donotreply@invoices.superpharmacyplus.com.au',
      replyTo: 'online@superpharmacyplus.com.au',
      subject: `SuperPharmacyPlus Tax Invoice – Order #${orderId}`,
      text: customizedBody,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #0066CC;">SuperPharmacyPlus</h2>
          ${htmlBody}
        </div>
      `,
      attachments: [
        {
          content: Buffer.isBuffer(pdfBuffer) ? pdfBuffer.toString('base64') : '',
          filename: fileName,
          type: 'application/pdf',
          disposition: 'attachment'
        }
      ]
    };
    
    console.log(`Attempting to send invoice email for Order #${orderId} to ${toEmail}`);
    
    // Log API key info for debugging
    const apiKey = process.env.SENDGRID_API_KEY || '';
    console.log(`Using SendGrid API Key: [REDACTED]`);
    
    console.log(`Email details:`, {
      to: toEmail,
      cc: ccAddresses,
      from: 'donotreply@invoices.superpharmacyplus.com.au',
      subject: `SuperPharmacyPlus Tax Invoice – Order #${orderId}`,
      attachmentSize: `${(pdfBuffer.length / 1024).toFixed(2)}KB`
    });

    const response = await sgMail.send(msg);
    
    // Enhanced logging for SendGrid response
    const messageId = response[0].headers['x-message-id'] || '';
    const statusCode = response[0].statusCode;
    
    console.log(`SendGrid response for Order #${orderId}:`, {
      statusCode,
      messageId,
      body: response[0].body,
      headers: {
        'x-message-id': messageId,
        'x-ratelimit-remaining': response[0].headers['x-ratelimit-remaining'],
        'x-ratelimit-reset': response[0].headers['x-ratelimit-reset']
      }
    });
    
    // Log successful email submission
    console.log(`✅ Email successfully submitted to SendGrid for Order #${orderId}`);
    console.log(`📧 Email sent from: donotreply@invoices.superpharmacyplus.com.au to: ${toEmail}`);
    console.log(`📋 CC addresses: ${ccAddresses.join(', ')}`);
    console.log(`🆔 SendGrid Message ID: ${messageId}`);
    
    return {
      success: true,
      messageId: messageId
    };
  } catch (error: any) {
    // Enhanced error logging
    console.error(`❌ Failed to send invoice email for Order #${orderId}:`, {
      recipient: toEmail,
      errorCode: error.code,
      errorMessage: error.message,
      response: error.response?.body,
      statusCode: error.response?.statusCode
    });
    
    // Check if it's a specific SendGrid error
    if (error.response && error.response.body && error.response.body.errors) {
      console.error('SendGrid API errors:', error.response.body.errors);
    }
    
    // Send error notification to cs@superpharmacyplus.com.au
    try {
      await sendErrorNotification(orderId, toEmail, error.message, error.code, error.response?.statusCode);
    } catch (notificationError) {
      console.error('Failed to send error notification:', notificationError);
    }
    
    return {
      success: false,
      error: error.message || 'Failed to send email'
    };
  }
}

async function sendErrorNotification(orderId: string, originalRecipient: string, errorMessage: string, errorCode?: string, statusCode?: number) {
  const errorMsg = {
    to: 'onlineinvoices@superpharmacyplus.com.au',
    from: 'donotreply@invoices.superpharmacyplus.com.au',
    replyTo: 'online@superpharmacyplus.com.au',
    subject: `[ERROR] Failed to send invoice for Order #${orderId}`,
    text: `An error occurred while sending the invoice for Order #${orderId}.
    
Original Recipient: ${originalRecipient}
Error: ${errorMessage}
Error Code: ${errorCode || 'N/A'}
HTTP Status: ${statusCode || 'N/A'}
Time: ${new Date().toISOString()}

This email was sent from: donotreply@invoices.superpharmacyplus.com.au
Please check the system logs and retry sending the invoice manually.`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 2px solid #ff0000; padding: 20px;">
        <h2 style="color: #ff0000;">Invoice Send Error</h2>
        <p>An error occurred while sending the invoice for Order #<strong>${orderId}</strong>.</p>
        <div style="background: #f5f5f5; padding: 10px; margin: 10px 0;">
          <p><strong>Original Recipient:</strong> ${originalRecipient}</p>
          <p><strong>Error:</strong> ${errorMessage}</p>
          <p><strong>Error Code:</strong> ${errorCode || 'N/A'}</p>
          <p><strong>HTTP Status:</strong> ${statusCode || 'N/A'}</p>
          <p><strong>Time:</strong> ${new Date().toISOString()}</p>
          <p><strong>From Address:</strong> donotreply@invoices.superpharmacyplus.com.au</p>
        </div>
        <p>Please check the system logs and retry sending the invoice manually.</p>
      </div>
    `
  };
  
  await sgMail.send(errorMsg);
}

// Function to validate SendGrid API key and get account info
export async function validateSendGridKey(): Promise<any> {
  try {
    const apiKey = process.env.SENDGRID_API_KEY || '';
    console.log(`Validating SendGrid API Key: [REDACTED]`);
    
    // Test API key by making a simple API call
    const response = await fetch('https://api.sendgrid.com/v3/user/account', {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      }
    });

    const accountInfo = await response.json();
    
    if (response.ok) {
      console.log(`✅ SendGrid API Key Valid - Account:`, {
        type: accountInfo.type,
        reputation: accountInfo.reputation,
        package: accountInfo.package
      });
      return { valid: true, account: accountInfo };
    } else {
      console.error(`❌ SendGrid API Key Invalid:`, accountInfo);
      return { valid: false, error: accountInfo };
    }
  } catch (error: any) {
    console.error(`❌ SendGrid API Key Validation Failed:`, error.message);
    return { valid: false, error: error.message };
  }
}

// Function to send test email for debugging
export async function sendTestEmail(toEmail: string): Promise<EmailResult> {
  if (!isValidEmail(toEmail)) {
    return {
      success: false,
      error: `Invalid email address: ${toEmail}`
    };
  }

  try {
    console.log(`Sending test email to: ${toEmail}`);
    
    const testMsg = {
      to: toEmail,
      from: 'onlineinvoices@superpharmacyplus.com.au',
      subject: 'SuperPharmacyPlus Email Test',
      text: `This is a test email from SuperPharmacyPlus invoice system.
      
From: onlineinvoices@superpharmacyplus.com.au
To: ${toEmail}
Time: ${new Date().toISOString()}

If you receive this email, the email system is working correctly.`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 2px solid #0066CC;">
          <h2 style="color: #0066CC;">✅ SuperPharmacyPlus Email Test</h2>
          <p>This is a test email from the SuperPharmacyPlus invoice system.</p>
          <div style="background: #f0f9ff; padding: 15px; margin: 15px 0; border-radius: 8px;">
            <p><strong>From:</strong> onlineinvoices@superpharmacyplus.com.au</p>
            <p><strong>To:</strong> ${toEmail}</p>
            <p><strong>Time:</strong> ${new Date().toISOString()}</p>
          </div>
          <p style="color: #28a745;">If you receive this email, the email system is working correctly!</p>
        </div>
      `
    };

    const response = await sgMail.send(testMsg);
    const messageId = response[0].headers['x-message-id'] || '';
    
    console.log(`✅ Test email sent successfully:`, {
      to: toEmail,
      messageId,
      statusCode: response[0].statusCode
    });

    return {
      success: true,
      messageId
    };

  } catch (error: any) {
    console.error(`❌ Test email failed:`, {
      recipient: toEmail,
      error: error.message,
      code: error.code
    });

    return {
      success: false,
      error: error.message || 'Failed to send test email'
    };
  }
}

/**
 * Generic email sending function for simple emails without attachments
 * Used by B2B automation and other services
 */
export async function sendEmail(params: {
  to: string;
  subject: string;
  html: string;
  cc?: string;
}): Promise<EmailResult> {
  const { to, subject, html, cc } = params;
  
  try {
    // Validate email addresses
    if (!isValidEmail(to)) {
      throw new Error(`Invalid recipient email address: ${to}`);
    }
    
    if (cc && !isValidEmail(cc)) {
      throw new Error(`Invalid CC email address: ${cc}`);
    }

    const msg: any = {
      to,
      from: 'onlineinvoices@superpharmacyplus.com.au',
      subject,
      html
    };

    if (cc) {
      msg.cc = cc;
    }

    const response = await sgMail.send(msg);
    const messageId = response[0].headers['x-message-id'] || '';
    
    console.log(`✅ Email sent successfully:`, {
      to,
      subject,
      messageId
    });

    return {
      success: true,
      messageId
    };

  } catch (error: any) {
    console.error(`❌ Email send failed:`, {
      to,
      subject,
      error: error.message
    });

    return {
      success: false,
      error: error.message || 'Failed to send email'
    };
  }
}