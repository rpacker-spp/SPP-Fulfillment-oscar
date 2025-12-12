import { storage } from '../storage';
import * as crypto from 'crypto';

// Email notification constants
const BACKUP_NOTIFICATION_EMAIL = 'roy.p@superpharmacyplus.com.au';

export interface BackupMetadata {
  timestamp: string;
  version: string;
  environment: string;
  dataTypes: string[];
  recordCounts: Record<string, number>;
  checksum: string;
}

export interface SecureBackupData {
  metadata: BackupMetadata;
  data: {
    orders: any[];
    fulfillmentLogs: any[];
    authorizedUsers: any[];
    pickLists: any[];
    pickListItems: any[];
    invoices: any[];
    invoiceHistory: any[];
    invoiceSettings: any[];
    b2bQuotes: any[];
    b2bQuoteItems: any[];
    products: any[];
    bigcommerceShipments: any[];
    apManifestBatches: any[];
    geat2goStatements: any[];
    syncStatus: any[];
  };
}

/**
 * Creates a comprehensive backup of all OSCAR system data
 * READ-ONLY operation - does not modify any existing data
 */
export async function createSecureBackup(): Promise<SecureBackupData> {
  console.log('Starting secure backup creation...');
  
  try {
    // Read all data (READ-ONLY operations)
    const [
      orders,
      fulfillmentLogs, 
      authorizedUsers,
      pickLists,
      pickListItems,
      invoices,
      invoiceHistory,
      invoiceSettings,
      b2bQuotes,
      b2bQuoteItems,
      products,
      bigcommerceShipments,
      apManifestBatches,
      geat2goStatements,
      syncStatus
    ] = await Promise.all([
      storage.getAllOrders(),
      storage.getFulfillmentLogs(),
      storage.getAuthorizedUsers(),
      storage.getAllPickLists(),
      storage.getAllPickListItems(),
      storage.getAllInvoices(),
      storage.getAllInvoiceHistory(),
      storage.getAllInvoiceSettings(),
      storage.getAllB2bQuotes(),
      storage.getAllB2bQuoteItems(),
      storage.getAllProducts(),
      storage.getAllBigcommerceShipments(),
      storage.getApManifestBatches(),
      storage.getGeat2goStatements(),
      storage.getAllSyncStatus()
    ]);

    // Sanitize sensitive data for security
    const sanitizedUsers = authorizedUsers.map(user => ({
      ...user,
      passwordHash: '[REDACTED]',
      passwordResetToken: user.passwordResetToken ? '[REDACTED]' : null
    }));

    const backupData: SecureBackupData = {
      metadata: {
        timestamp: new Date().toISOString(),
        version: '1.0.0',
        environment: process.env.NODE_ENV || 'development',
        dataTypes: [
          'orders', 'fulfillmentLogs', 'authorizedUsers', 'pickLists', 
          'pickListItems', 'invoices', 'invoiceHistory', 'invoiceSettings',
          'b2bQuotes', 'b2bQuoteItems', 'products', 'bigcommerceShipments',
          'apManifestBatches', 'geat2goStatements', 'syncStatus'
        ],
        recordCounts: {
          orders: orders.length,
          fulfillmentLogs: fulfillmentLogs.length,
          authorizedUsers: authorizedUsers.length,
          pickLists: pickLists.length,
          pickListItems: pickListItems.length,
          invoices: invoices.length,
          invoiceHistory: invoiceHistory.length,
          invoiceSettings: invoiceSettings.length,
          b2bQuotes: b2bQuotes.length,
          b2bQuoteItems: b2bQuoteItems.length,
          products: products.length,
          bigcommerceShipments: bigcommerceShipments.length,
          apManifestBatches: apManifestBatches.length,
          geat2goStatements: geat2goStatements.length,
          syncStatus: syncStatus.length
        },
        checksum: '' // Will be calculated below
      },
      data: {
        orders,
        fulfillmentLogs,
        authorizedUsers: sanitizedUsers,
        pickLists,
        pickListItems,
        invoices,
        invoiceHistory,
        invoiceSettings,
        b2bQuotes,
        b2bQuoteItems,
        products,
        bigcommerceShipments,
        apManifestBatches,
        geat2goStatements,
        syncStatus
      }
    };

    // Calculate checksum for data integrity verification
    const dataString = JSON.stringify(backupData.data);
    backupData.metadata.checksum = crypto
      .createHash('sha256')
      .update(dataString)
      .digest('hex');

    const totalRecords = Object.values(backupData.metadata.recordCounts)
      .reduce((sum, count) => sum + count, 0);

    console.log(`Backup created successfully:`, {
      timestamp: backupData.metadata.timestamp,
      totalRecords,
      dataTypes: backupData.metadata.dataTypes.length,
      checksum: backupData.metadata.checksum.substring(0, 8) + '...'
    });

    return backupData;
  } catch (error) {
    console.error('Error creating backup:', error);
    throw new Error(`Backup creation failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Encrypts backup data for secure storage/transmission
 */
export function encryptBackupData(data: SecureBackupData, password: string): Buffer {
  const algorithm = 'aes-256-gcm';
  const key = crypto.scryptSync(password, 'oscar-backup-salt', 32);
  const iv = crypto.randomBytes(16);
  
  const cipher = crypto.createCipheriv(algorithm, key, iv);
  const dataString = JSON.stringify(data);
  
  let encrypted = cipher.update(dataString, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  
  const authTag = cipher.getAuthTag();
  
  // Combine IV, auth tag, and encrypted data
  return Buffer.concat([
    iv,
    authTag,
    Buffer.from(encrypted, 'hex')
  ]);
}

/**
 * Validates backup data integrity
 */
export function validateBackupIntegrity(backup: SecureBackupData): boolean {
  try {
    const dataString = JSON.stringify(backup.data);
    const calculatedChecksum = crypto
      .createHash('sha256')
      .update(dataString)
      .digest('hex');
    
    return calculatedChecksum === backup.metadata.checksum;
  } catch (error) {
    console.error('Error validating backup integrity:', error);
    return false;
  }
}

/**
 * Creates a summary report of backup contents
 */
export function generateBackupReport(backup: SecureBackupData): string {
  const { metadata } = backup;
  
  return `
OSCAR Warehouse Management System - Backup Report
================================================

Backup Details:
- Created: ${metadata.timestamp}
- Environment: ${metadata.environment}
- Version: ${metadata.version}
- Checksum: ${metadata.checksum}

Data Summary:
${Object.entries(metadata.recordCounts)
  .map(([type, count]) => `- ${type}: ${count.toLocaleString()} records`)
  .join('\n')}

Total Records: ${Object.values(metadata.recordCounts)
  .reduce((sum, count) => sum + count, 0).toLocaleString()}

Security:
- Sensitive data sanitized ✓
- Integrity checksum generated ✓
- Ready for secure transmission ✓

Note: This backup contains all warehouse management data including:
orders, fulfillment logs, invoices, B2B quotes, product catalog,
pick lists, and system configuration data.
`;
}

/**
 * Send backup notification email
 */
export async function sendBackupNotification(backupData: SecureBackupData, success: boolean = true): Promise<void> {
  try {
    // Use existing SendGrid service
    const sgMail = await import('@sendgrid/mail');
    sgMail.default.setApiKey(process.env.SENDGRID_API_KEY || '');
    
    const subject = success 
      ? 'OSCAR Backup Completed Successfully'
      : 'OSCAR Backup Failed - Attention Required';
    
    const totalRecords = Object.values(backupData.metadata.recordCounts).reduce((sum, count) => sum + count, 0);
    
    const html = success ? `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #2563eb;">✅ OSCAR Database Backup Completed</h2>
        
        <div style="background-color: #f0f9ff; padding: 20px; border-radius: 8px; margin: 20px 0;">
          <h3>Backup Summary</h3>
          <p><strong>Timestamp:</strong> ${new Date(backupData.metadata.timestamp).toLocaleString()}</p>
          <p><strong>Environment:</strong> ${backupData.metadata.environment.toUpperCase()}</p>
          <p><strong>Total Records:</strong> ${totalRecords.toLocaleString()}</p>
          <p><strong>Checksum:</strong> ${backupData.metadata.checksum.substring(0, 16)}...</p>
        </div>
        
        <div style="background-color: #f9fafb; padding: 15px; border-radius: 8px;">
          <h4>Data Included:</h4>
          <ul>
            ${Object.entries(backupData.metadata.recordCounts)
              .map(([type, count]) => `<li>${type}: ${count.toLocaleString()} records</li>`)
              .join('')}
          </ul>
        </div>
        
        <p style="margin-top: 20px; font-size: 14px; color: #6b7280;">
          This backup contains sensitive warehouse management data. Store securely and ensure compliance with data protection regulations.
        </p>
      </div>
    ` : `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #dc2626;">❌ OSCAR Database Backup Failed</h2>
        
        <div style="background-color: #fef2f2; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #dc2626;">
          <p><strong>Backup attempt failed:</strong> ${new Date().toLocaleString()}</p>
          <p>The automated backup process encountered an error and was unable to complete successfully.</p>
          <p><strong>Action Required:</strong> Please check the backup system and retry manually if needed.</p>
        </div>
      </div>
    `;

    const msg = {
      to: BACKUP_NOTIFICATION_EMAIL,
      from: 'onlineinvoices@superpharmacyplus.com.au',
      subject,
      html
    };

    await sgMail.default.send(msg);

    console.log(`Backup notification sent to ${BACKUP_NOTIFICATION_EMAIL}`);
  } catch (error) {
    console.error('Failed to send backup notification:', error);
    // Don't throw error as this shouldn't break the backup process
  }
}