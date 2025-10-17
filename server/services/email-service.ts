import sgMail from '@sendgrid/mail';

// Initialize SendGrid
sgMail.setApiKey(process.env.SENDGRID_API_KEY || '');

export interface EmailResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

// Email validation helper
function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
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
    
    // Validate CC emails (can be comma-separated)
    if (cc) {
      const ccEmails = cc.split(',').map(e => e.trim()).filter(e => e);
      const invalidEmails = ccEmails.filter(email => !isValidEmail(email));
      if (invalidEmails.length > 0) {
        throw new Error(`Invalid CC email address(es): ${invalidEmails.join(', ')}`);
      }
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
