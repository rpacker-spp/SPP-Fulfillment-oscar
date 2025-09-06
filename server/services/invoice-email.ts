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
    if (!amount) return 'N/A';
    return `$${parseFloat(amount.toString()).toFixed(2)}`;
  };
  
  // Helper function to format date
  const formatDate = (dateString: any) => {
    if (!dateString) return 'N/A';
    try {
      return format(new Date(dateString), 'dd/MM/yyyy');
    } catch {
      return 'N/A';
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
    shippingMethod: orderData?.shipping_method || 'N/A',
    
    // Tracking and shipping
    trackingNumber: orderData?.tracking_number || 'N/A',
    carrier: orderData?.carrier || 'N/A',
    dateShipped: formatDate(orderData?.date_shipped),
    
    // Dates
    orderDate: formatDate(orderData?.date_created),
    currentDate: format(new Date(), 'dd/MM/yyyy'),
    
    // Contact info
    supportEmail: 'onlineinvoices@superpharmacyplus.com.au',
    companyEmail: 'onlineinvoices@superpharmacyplus.com.au'
  };
}

export async function sendInvoiceEmail(params: EmailInvoiceParams): Promise<EmailResult> {
  const { toEmail, ccEmail, orderId, pdfBuffer, fileName, orderData } = params;
  
  try {
    // Get custom email template from settings
    const templateSetting = await storage.getInvoiceSetting('email_template');
    const emailTemplate = templateSetting?.value || DEFAULT_EMAIL_TEMPLATE;
    
    // Extract variables for template substitution
    const variables = extractTemplateVariables(orderData, orderId);
    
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
      .replace(/{{supportEmail}}/g, '<a href="mailto:onlineinvoices@superpharmacyplus.com.au">onlineinvoices@superpharmacyplus.com.au</a>');
    
    const msg = {
      to: toEmail,
      cc: ccAddresses,
      from: 'onlineinvoices@superpharmacyplus.com.au',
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
          content: pdfBuffer.toString('base64'),
          filename: fileName,
          type: 'application/pdf',
          disposition: 'attachment'
        }
      ]
    };
    
    const response = await sgMail.send(msg);
    return {
      success: true,
      messageId: response[0].headers['x-message-id'] || ''
    };
  } catch (error: any) {
    console.error('SendGrid error:', error);
    
    // Send error notification to onlineinvoices@superpharmacyplus.com.au
    try {
      await sendErrorNotification(orderId, toEmail, error.message);
    } catch (notificationError) {
      console.error('Failed to send error notification:', notificationError);
    }
    
    return {
      success: false,
      error: error.message || 'Failed to send email'
    };
  }
}

async function sendErrorNotification(orderId: string, originalRecipient: string, errorMessage: string) {
  const errorMsg = {
    to: 'onlineinvoices@superpharmacyplus.com.au',
    from: 'onlineinvoices@superpharmacyplus.com.au',
    subject: `[ERROR] Failed to send invoice for Order #${orderId}`,
    text: `An error occurred while sending the invoice for Order #${orderId}.
    
Original Recipient: ${originalRecipient}
Error: ${errorMessage}
Time: ${new Date().toISOString()}

Please check the system logs and retry sending the invoice manually.`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 2px solid #ff0000; padding: 20px;">
        <h2 style="color: #ff0000;">Invoice Send Error</h2>
        <p>An error occurred while sending the invoice for Order #<strong>${orderId}</strong>.</p>
        <div style="background: #f5f5f5; padding: 10px; margin: 10px 0;">
          <p><strong>Original Recipient:</strong> ${originalRecipient}</p>
          <p><strong>Error:</strong> ${errorMessage}</p>
          <p><strong>Time:</strong> ${new Date().toISOString()}</p>
        </div>
        <p>Please check the system logs and retry sending the invoice manually.</p>
      </div>
    `
  };
  
  await sgMail.send(errorMsg);
}