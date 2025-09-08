import sgMail from '@sendgrid/mail';

if (process.env.SENDGRID_API_KEY) {
  sgMail.setApiKey(process.env.SENDGRID_API_KEY);
}

interface EmailParams {
  to: string;
  subject: string;
  html: string;
  from?: string;
  replyTo?: string;
}

export async function sendEmail(params: EmailParams): Promise<boolean> {
  if (!process.env.SENDGRID_API_KEY) {
    console.error('SENDGRID_API_KEY not configured - cannot send emails');
    return false;
  }

  try {
    const msg = {
      to: params.to,
      from: params.from || 'donotreply@invoices.superpharmacyplus.com.au',
      replyTo: params.replyTo || 'online@superpharmacyplus.com.au',
      subject: params.subject,
      html: params.html,
    };

    await sgMail.send(msg);
    console.log(`Email sent successfully to ${params.to}`);
    return true;
  } catch (error) {
    console.error('SendGrid email error:', error);
    return false;
  }
}

export async function sendPasswordResetEmail(email: string, resetToken: string, resetUrl: string): Promise<boolean> {
  const subject = 'Password Reset Request - SuperPharmacyPlus Warehouse';
  
  const html = `
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Password Reset</title>
    </head>
    <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background-color: #f8f9fa; padding: 30px; border-radius: 10px;">
            <h1 style="color: #2563eb; text-align: center; margin-bottom: 30px;">
                SuperPharmacyPlus Warehouse System
            </h1>
            
            <h2 style="color: #374151; margin-bottom: 20px;">Password Reset Request</h2>
            
            <p>Hello,</p>
            
            <p>We received a request to reset your password for the SuperPharmacyPlus Warehouse Management System.</p>
            
            <p>If you requested this password reset, please click the button below to create a new password:</p>
            
            <div style="text-align: center; margin: 30px 0;">
                <a href="${resetUrl}?token=${resetToken}" 
                   style="background-color: #2563eb; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; font-weight: bold; display: inline-block;">
                    Reset Password
                </a>
            </div>
            
            <p>Or copy and paste this link into your browser:</p>
            <p style="word-break: break-all; background-color: #e5e7eb; padding: 10px; border-radius: 5px;">
                ${resetUrl}?token=${resetToken}
            </p>
            
            <p><strong>This link will expire in 1 hour for security purposes.</strong></p>
            
            <p>If you didn't request this password reset, please ignore this email and your password will remain unchanged.</p>
            
            <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 30px 0;">
            
            <p style="font-size: 12px; color: #6b7280;">
                This is an automated message from the SuperPharmacyPlus Warehouse Management System. 
                Please do not reply to this email.
            </p>
        </div>
    </body>
    </html>
  `;

  return await sendEmail({
    to: email,
    subject,
    html,
  });
}

export async function sendWelcomeEmail(email: string, name: string, temporaryPassword: string, loginUrl: string): Promise<boolean> {
  const subject = 'Welcome to SuperPharmacyPlus Warehouse System';
  
  const html = `
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Welcome to Warehouse System</title>
    </head>
    <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background-color: #f8f9fa; padding: 30px; border-radius: 10px;">
            <h1 style="color: #2563eb; text-align: center; margin-bottom: 30px;">
                SuperPharmacyPlus Warehouse System
            </h1>
            
            <h2 style="color: #374151; margin-bottom: 20px;">Welcome to the Team!</h2>
            
            <p>Hello ${name || 'Team Member'},</p>
            
            <p>You have been granted access to the SuperPharmacyPlus Warehouse Management System.</p>
            
            <div style="background-color: #dbeafe; padding: 20px; border-radius: 5px; margin: 20px 0;">
                <h3 style="margin-top: 0; color: #1e40af;">Your Login Credentials:</h3>
                <p><strong>Email:</strong> ${email}</p>
                <p><strong>Temporary Password:</strong> <code style="background-color: #374151; color: white; padding: 2px 6px; border-radius: 3px;">${temporaryPassword}</code></p>
            </div>
            
            <p><strong>Important:</strong> Please change your password after your first login for security.</p>
            
            <div style="text-align: center; margin: 30px 0;">
                <a href="${loginUrl}" 
                   style="background-color: #2563eb; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; font-weight: bold; display: inline-block;">
                    Login to Warehouse System
                </a>
            </div>
            
            <p>If you have any questions or need assistance, please contact your system administrator.</p>
            
            <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 30px 0;">
            
            <p style="font-size: 12px; color: #6b7280;">
                This is an automated message from the SuperPharmacyPlus Warehouse Management System.
            </p>
        </div>
    </body>
    </html>
  `;

  return await sendEmail({
    to: email,
    subject,
    html,
  });
}