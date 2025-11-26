import { storage } from '../storage';
import { CloudTalkApiClient } from './cloudtalk-client';

interface SMSTemplate {
  id: number;
  name: string;
  content: string;
  triggerDay: number;
}

interface ClickCollectOrder {
  id: number;
  bigcommerceOrderId: string;
  orderNumber: string;
  customerName: string;
  customerEmail: string | null;
  customerPhone: string | null;
  status: string;
  isDownstairs: boolean | null;
  remindersSent: number | null;
  createdAt: Date;
  readyForCollectionAt?: Date | null;
}

export class ClickCollectSMSService {
  private cloudtalkClient: CloudTalkApiClient | null = null;
  private senderPhone: string = '';
  private initialized: boolean = false;
  private initPromise: Promise<void> | null = null;

  constructor() {
    this.initPromise = this.initialize();
  }
  
  /**
   * Wait for service to be fully initialized
   */
  async waitForInit(): Promise<void> {
    if (this.initPromise) {
      await this.initPromise;
    }
  }

  private async initialize() {
    try {
      // Get CloudTalk credentials from environment variables first, then database fallback
      let accessKeyId = process.env.CLOUDTALK_ACCESS_KEY_ID;
      let accessKeySecret = process.env.CLOUDTALK_ACCESS_KEY_SECRET;
      let credentialSource = 'environment';

      // Fallback to database if environment variables are not set
      if (!accessKeyId || !accessKeySecret) {
        const dbAccessKeyId = await storage.getCloudTalkSetting('access_key_id');
        const dbAccessKeySecret = await storage.getCloudTalkSetting('access_key_secret');
        accessKeyId = dbAccessKeyId?.value as string;
        accessKeySecret = dbAccessKeySecret?.value as string;
        credentialSource = 'database';
      }

      if (accessKeyId && accessKeySecret) {
        this.cloudtalkClient = new CloudTalkApiClient({
          accessKeyId,
          accessKeySecret,
        });

        // Get default phone from database first
        const defaultPhone = await storage.getCloudTalkSetting('default_phone_number');
        const rawSenderPhone = defaultPhone?.value;
        // Handle JSONB string value - strip extra quotes if present
        this.senderPhone = typeof rawSenderPhone === 'string' 
          ? rawSenderPhone.replace(/^"+|"+$/g, '') 
          : '';
        console.log(`📱 SMS DEBUG: Raw sender phone from DB: ${JSON.stringify(rawSenderPhone)}, cleaned: ${this.senderPhone}`);

        // If no default phone configured, try to fetch from CloudTalk API
        if (!this.senderPhone) {
          try {
            const numbers = await this.cloudtalkClient.getNumbers();
            if (numbers.length > 0) {
              // Find first SMS-capable number, or fall back to first number
              const smsNumber = numbers.find((n: any) => n.Number?.sms_enabled) || numbers[0];
              const phoneNumber = smsNumber.Number?.number;
              
              if (phoneNumber) {
                this.senderPhone = phoneNumber;
                console.log(`📱 Auto-configured sender number: ${phoneNumber}`);
                
                // Save to database for future use
                await storage.setCloudTalkSetting('default_phone_number', phoneNumber);
              }
            }
          } catch (error) {
            console.warn('⚠️ Failed to fetch CloudTalk numbers:', error);
          }
        }

        // Verify CloudTalk connection by fetching numbers
        try {
          const numbers = await this.cloudtalkClient.getNumbers();
          console.log(`📱 CloudTalk numbers available: ${numbers.length}, sender: ${this.senderPhone}`);
          const smsCapable = numbers.filter((n: any) => n.Number?.sms_enabled);
          console.log(`📱 SMS-capable numbers: ${smsCapable.length}`);
          if (smsCapable.length === 0) {
            console.warn('⚠️ No SMS-capable numbers found in CloudTalk!');
          }
        } catch (error) {
          console.warn('⚠️ Could not verify CloudTalk numbers:', error);
        }
        
        console.log(`🏪 Click & Collect SMS Service initialized with CloudTalk (credentials from ${credentialSource})`);
        this.initialized = true;
      } else {
        console.warn('⚠️ CloudTalk not configured - SMS notifications disabled');
        this.initialized = true; // Mark as initialized even if CloudTalk not configured
      }
    } catch (error) {
      console.error('❌ Failed to initialize Click & Collect SMS Service:', error);
      this.initialized = true; // Mark as initialized even on error
    }
  }

  /**
   * Send SMS notification to customer
   */
  async sendNotification(
    phoneNumber: string,
    message: string,
    orderId?: number
  ): Promise<{ success: boolean; message?: string }> {
    if (!this.cloudtalkClient) {
      console.warn('⚠️ CloudTalk not available - cannot send SMS');
      return { success: false, message: 'SMS service not configured' };
    }

    if (!phoneNumber) {
      return { success: false, message: 'Phone number is required' };
    }

    try {
      // Normalize phone number to E.164 format for Australia
      const normalizedPhone = this.normalizePhoneNumber(phoneNumber);
      
      // Debug log to trace SMS parameters
      console.log(`📱 SMS DEBUG: recipient=${normalizedPhone}, sender=${this.senderPhone}, senderType=${typeof this.senderPhone}`);

      const result = await this.cloudtalkClient.sendSMS({
        recipient: normalizedPhone,
        message,
        sender: this.senderPhone,
      });

      // Log SMS in database
      if (orderId) {
        await storage.createClickCollectSmsLog({
          orderId,
          phoneNumber: normalizedPhone,
          message,
          status: result.success ? 'sent' : 'failed',
          provider: 'cloudtalk',
          providerResponse: result.data || null,
        });
      }

      return {
        success: result.success,
        message: result.success ? 'SMS sent successfully' : 'Failed to send SMS',
      };
    } catch (error: any) {
      console.error('❌ Error sending SMS:', error);

      // Log failed SMS
      if (orderId) {
        await storage.createClickCollectSmsLog({
          orderId,
          phoneNumber,
          message,
          status: 'failed',
          provider: 'cloudtalk',
          errorMessage: error.message,
        });
      }

      return { success: false, message: error.message };
    }
  }

  /**
   * Send reminder for a specific order using template
   */
  async sendOrderReminder(
    order: ClickCollectOrder,
    template: SMSTemplate
  ): Promise<{ success: boolean; message?: string }> {
    if (!order.customerPhone) {
      return { success: false, message: 'No phone number on file' };
    }

    // CRITICAL: Verify order status before sending SMS
    // Always check that the order hasn't been collected or cancelled
    const currentOrder = await storage.getClickCollectOrder(order.id);
    if (!currentOrder) {
      console.log(`⏭️ Order ${order.id} not found - skipping SMS`);
      return { success: false, message: 'Order not found' };
    }

    // Only send SMS if order is still ready for collection or overdue
    if (currentOrder.status !== 'ready_for_collection' && currentOrder.status !== 'overdue') {
      console.log(`⏭️ Order ${order.orderNumber} status is ${currentOrder.status} - skipping SMS`);
      return { success: false, message: `Order status is ${currentOrder.status} - SMS not sent` };
    }

    const message = this.buildMessageFromTemplate(template.content, order);

    const result = await this.sendNotification(
      order.customerPhone,
      message,
      order.id
    );

    if (result.success) {
      // Update remindersSent count with null guard
      const currentRemindersSent = order.remindersSent ?? 0;
      await storage.updateClickCollectOrder(order.id, {
        remindersSent: currentRemindersSent + 1,
      });

      // Create activity log
      await storage.createClickCollectActivity({
        orderId: order.id,
        action: 'sms_sent',
        performedByEmail: 'system',
        details: {
          smsTemplate: template.name,
          smsContent: this.buildMessageFromTemplate(template.content, order),
        },
      });
    }

    return result;
  }

  /**
   * Process reminders for all eligible orders
   */
  async processReminders(): Promise<void> {
    console.log('📱 Processing Click & Collect SMS reminders...');

    try {
      // Check if SMS is globally enabled (default to enabled if no setting exists)
      const smsEnabledSetting = await storage.getInvoiceSetting('click_collect_sms_enabled');
      const smsEnabled = !smsEnabledSetting || smsEnabledSetting?.value === true || smsEnabledSetting?.value === 'true' || smsEnabledSetting?.value === '"true"';
      
      if (!smsEnabled) {
        console.log('⏸️  Click & Collect SMS disabled by admin - skipping automated reminders');
        return;
      }

      // Get all active templates
      const templates = await storage.getClickCollectSmsTemplates();
      
      if (templates.length === 0) {
        console.log('ℹ️ No SMS templates configured');
        return;
      }

      // Get all orders that are ready_for_collection or overdue (not collected, cancelled)
      const orders = await storage.getClickCollectOrders();
      const activeOrders = orders.filter(
        (o: ClickCollectOrder) => 
          (o.status === 'ready_for_collection' || o.status === 'overdue') && 
          o.customerPhone
      );

      console.log(`📋 Found ${activeOrders.length} active orders to check`);

      for (const order of activeOrders) {
        // Calculate days since order became ready for collection
        // If readyForCollectionAt is not set, skip this order (Day 0 should have been sent immediately)
        const orderData = await storage.getClickCollectOrder(order.id);
        if (!orderData?.readyForCollectionAt) {
          console.log(`⏭️ Skipping order ${order.orderNumber} - no readyForCollectionAt timestamp`);
          continue;
        }

        const daysSinceReady = Math.floor(
          (Date.now() - new Date(orderData.readyForCollectionAt).getTime()) / (1000 * 60 * 60 * 24)
        );

        // Find templates that should trigger for this order (skip day 0 - sent immediately)
        for (const template of templates) {
          // Skip day 0 template - it's sent immediately when status changes
          if (template.triggerDay === 0) {
            continue;
          }

          const shouldSend = 
            template.triggerDay === daysSinceReady &&
            (order.remindersSent || 0) < 4; // Max 4 reminders per order

          if (shouldSend) {
            console.log(
              `📤 Sending ${template.name} to order ${order.orderNumber} (${daysSinceReady} days since ready)`
            );

            await this.sendOrderReminder(order as any, template);
          }
        }

        // Mark as overdue if > 28 days since ready and not collected
        if (daysSinceReady > 28 && order.status !== 'overdue') {
          await storage.updateClickCollectOrder(order.id, {
            status: 'overdue',
          });

          await storage.createClickCollectActivity({
            orderId: order.id,
            action: 'marked_overdue',
            performedByEmail: 'system',
            details: {
              noteContent: `Order marked as overdue after ${daysSinceReady} days since ready for collection`,
            },
          });

          console.log(`⏰ Order ${order.orderNumber} marked as overdue`);
        }
      }

      console.log('✅ SMS reminder processing complete');
    } catch (error) {
      console.error('❌ Error processing SMS reminders:', error);
    }
  }

  /**
   * Build message from template with variable substitution
   */
  private buildMessageFromTemplate(template: string, order: ClickCollectOrder): string {
    return template
      .replace(/\{customerName\}/g, order.customerName)
      .replace(/\{orderNumber\}/g, order.orderNumber)
      .replace(/\{location\}/g, (order.isDownstairs || false) ? 'downstairs' : 'upstairs')
      .replace(/\{storeName\}/g, 'Super Pharmacy Plus');
  }

  /**
   * Normalize phone number to E.164 format for Australia
   */
  private normalizePhoneNumber(phone: string): string {
    // Remove all non-digit characters
    let normalized = phone.replace(/\D/g, '');

    // Handle Australian phone numbers
    if (normalized.startsWith('0')) {
      // Local format: 0412345678 -> +61412345678
      normalized = '+61' + normalized.substring(1);
    } else if (normalized.startsWith('61')) {
      // Already in international format without +
      normalized = '+' + normalized;
    } else if (!normalized.startsWith('+')) {
      // Add Australia country code if no prefix
      normalized = '+61' + normalized;
    }

    return normalized;
  }

  /**
   * Send manual SMS to a customer
   */
  async sendManualSMS(
    orderId: number,
    message: string,
    performedByEmail: string = 'system'
  ): Promise<{ success: boolean; message?: string }> {
    const order = await storage.getClickCollectOrder(orderId);
    
    if (!order) {
      return { success: false, message: 'Order not found' };
    }

    if (!order.customerPhone) {
      return { success: false, message: 'No phone number on file' };
    }

    const result = await this.sendNotification(order.customerPhone, message, orderId);

    // Always log activity, even on failure
    await storage.createClickCollectActivity({
      orderId,
      action: result.success ? 'manual_sms_sent' : 'manual_sms_failed',
      performedByEmail,
      details: {
        smsContent: message,
      },
    });

    return result;
  }
}

// Export singleton instance
export const clickCollectSMSService = new ClickCollectSMSService();
