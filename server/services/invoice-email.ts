import sgMail from '@sendgrid/mail';
import { InvoiceHistory } from '@shared/schema';

// Initialize SendGrid
sgMail.setApiKey(process.env.SENDGRID_API_KEY || '');

export interface EmailInvoiceParams {
  toEmail: string;
  ccEmail?: string;
  orderId: string;
  pdfBuffer: Buffer;
  fileName: string;
}

export interface EmailResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

export async function sendInvoiceEmail(params: EmailInvoiceParams): Promise<EmailResult> {
  const { toEmail, ccEmail, orderId, pdfBuffer, fileName } = params;
  
  // Always CC to onlineinvoices@superpharmacyplus.com.au
  const ccAddresses = ['onlineinvoices@superpharmacyplus.com.au'];
  if (ccEmail && ccEmail !== 'onlineinvoices@superpharmacyplus.com.au') {
    ccAddresses.push(ccEmail);
  }
  
  const msg = {
    to: toEmail,
    cc: ccAddresses,
    from: 'onlineinvoices@superpharmacyplus.com.au',
    subject: `SuperPharmacyPlus Tax Invoice – Order #${orderId}`,
    text: `Thank you for your order. Please find your tax invoice attached.
    
If you have any questions about this invoice, please contact us at onlineinvoices@superpharmacyplus.com.au

Best regards,
SuperPharmacyPlus Team`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #0066CC;">SuperPharmacyPlus</h2>
        <p>Thank you for your order. Please find your tax invoice attached.</p>
        <p>If you have any questions about this invoice, please contact us at 
           <a href="mailto:onlineinvoices@superpharmacyplus.com.au">onlineinvoices@superpharmacyplus.com.au</a>
        </p>
        <br>
        <p>Best regards,<br>SuperPharmacyPlus Team</p>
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
  
  try {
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