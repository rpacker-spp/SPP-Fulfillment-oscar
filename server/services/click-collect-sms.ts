import { storage } from '../storage';
import { SMSGlobalClient } from './smsglobal-client';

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
  private smsClient: SMSGlobalClient | null = null;
  private senderId: string = 'SuperPharm';
  private initialized: boolean = false;
  private initPromise: Promise<void> | null = null;

  constructor() {
    this.initPromise = this.initialize();
  }
  
  async waitForInit(): Promise<void> {
    if (this.initPromise) {
      await this.initPromise;
    }
  }

  private async initialize() {
    try {
      const apiKey = process.env.SMSGLOBAL_API_KEY;
      const apiSecret = process.env.SMSGLOBAL_API_SECRET;

      if (apiKey && apiSecret) {
        this.smsClient = new SMSGlobalClient({
          apiKey,
          apiSecret,
          defaultOrigin: process.env.SMSGLOBAL_SENDER_ID || 'SuperPharm',
        });

        this.senderId = process.env.SMSGLOBAL_SENDER_ID || 'SuperPharm';

        const isValid = await this.smsClient.verifyCredentials();
        if (isValid) {
          const balanceResult = await this.smsClient.getBalance();
          console.log(`📱 SMSGlobal connected successfully. Balance: ${balanceResult.balance || 'unknown'} credits`);
          console.log(`🏪 Click & Collect SMS Service initialized with SMSGlobal (sender: ${this.senderId})`);
        } else {
          console.warn('⚠️ SMSGlobal credentials verification failed - check API key and secret');
        }
        
        this.initialized = true;
      } else {
        console.warn('⚠️ SMSGlobal not configured - SMS notifications disabled');
        console.log('   Set SMSGLOBAL_API_KEY and SMSGLOBAL_API_SECRET in Replit Secrets');
        this.initialized = true;
      }
    } catch (error) {
      console.error('❌ Failed to initialize Click & Collect SMS Service:', error);
      this.initialized = true;
    }
  }

  async sendNotification(
    phoneNumber: string,
    message: string,
    orderId?: number
  ): Promise<{ success: boolean; message?: string }> {
    if (!this.smsClient) {
      console.warn('⚠️ SMSGlobal not available - cannot send SMS');
      return { success: false, message: 'SMS service not configured' };
    }

    if (!phoneNumber) {
      return { success: false, message: 'Phone number is required' };
    }

    try {
      const normalizedPhone = this.normalizePhoneNumber(phoneNumber);
      
      console.log(`📱 SMS DEBUG: recipient=${normalizedPhone}, sender=${this.senderId}`);

      const result = await this.smsClient.sendSMS({
        destination: normalizedPhone,
        message,
        origin: this.senderId,
      });

      if (orderId) {
        await storage.createClickCollectSmsLog({
          orderId,
          phoneNumber: normalizedPhone,
          message,
          status: result.success ? 'sent' : 'failed',
          provider: 'smsglobal',
          providerResponse: result.messageId ? { ...result.data, messageId: result.messageId } : result.data || null,
        });
      }

      return {
        success: result.success,
        message: result.success ? 'SMS sent successfully' : (result.error || 'Failed to send SMS'),
      };
    } catch (error: any) {
      console.error('❌ Error sending SMS:', error);

      if (orderId) {
        await storage.createClickCollectSmsLog({
          orderId,
          phoneNumber,
          message,
          status: 'failed',
          provider: 'smsglobal',
          errorMessage: error.message,
        });
      }

      return { success: false, message: error.message };
    }
  }

  async sendOrderReminder(
    order: ClickCollectOrder,
    template: SMSTemplate
  ): Promise<{ success: boolean; message?: string }> {
    if (!order.customerPhone) {
      return { success: false, message: 'No phone number on file' };
    }

    const currentOrder = await storage.getClickCollectOrder(order.id);
    if (!currentOrder) {
      console.log(`⏭️ Order ${order.id} not found - skipping SMS`);
      return { success: false, message: 'Order not found' };
    }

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
      const currentRemindersSent = order.remindersSent ?? 0;
      await storage.updateClickCollectOrder(order.id, {
        remindersSent: currentRemindersSent + 1,
      });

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

  async processReminders(): Promise<void> {
    console.log('📱 Processing Click & Collect SMS reminders...');

    try {
      const smsEnabledSetting = await storage.getInvoiceSetting('click_collect_sms_enabled');
      const smsEnabled = !smsEnabledSetting || smsEnabledSetting?.value === true || smsEnabledSetting?.value === 'true' || smsEnabledSetting?.value === '"true"';
      
      if (!smsEnabled) {
        console.log('⏸️  Click & Collect SMS disabled by admin - skipping automated reminders');
        return;
      }

      const templates = await storage.getClickCollectSmsTemplates();
      
      if (templates.length === 0) {
        console.log('ℹ️ No SMS templates configured');
        return;
      }

      const orders = await storage.getClickCollectOrders();
      const activeOrders = orders.filter(
        (o: ClickCollectOrder) => 
          (o.status === 'ready_for_collection' || o.status === 'overdue') && 
          o.customerPhone
      );

      console.log(`📋 Found ${activeOrders.length} active orders to check`);

      for (const order of activeOrders) {
        const orderData = await storage.getClickCollectOrder(order.id);
        if (!orderData?.readyForCollectionAt) {
          console.log(`⏭️ Skipping order ${order.orderNumber} - no readyForCollectionAt timestamp`);
          continue;
        }

        const daysSinceReady = Math.floor(
          (Date.now() - new Date(orderData.readyForCollectionAt).getTime()) / (1000 * 60 * 60 * 24)
        );

        for (const template of templates) {
          if (template.triggerDay === 0) {
            continue;
          }

          const shouldSend = 
            template.triggerDay === daysSinceReady &&
            (order.remindersSent || 0) < 4;

          if (shouldSend) {
            console.log(
              `📤 Sending ${template.name} to order ${order.orderNumber} (${daysSinceReady} days since ready)`
            );

            await this.sendOrderReminder(order as any, template);
          }
        }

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

  private buildMessageFromTemplate(template: string, order: ClickCollectOrder): string {
    return template
      .replace(/\{customerName\}/g, order.customerName)
      .replace(/\{orderNumber\}/g, order.orderNumber)
      .replace(/\{location\}/g, (order.isDownstairs || false) ? 'downstairs' : 'upstairs')
      .replace(/\{storeName\}/g, 'Super Pharmacy Plus');
  }

  private normalizePhoneNumber(phone: string): string {
    let normalized = phone.replace(/\D/g, '');

    if (normalized.startsWith('0')) {
      normalized = '+61' + normalized.substring(1);
    } else if (normalized.startsWith('61')) {
      normalized = '+' + normalized;
    } else if (!normalized.startsWith('+')) {
      normalized = '+61' + normalized;
    }

    return normalized;
  }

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

  async getBalance(): Promise<{ success: boolean; balance?: number; error?: string }> {
    if (!this.smsClient) {
      return { success: false, error: 'SMS service not configured' };
    }
    return this.smsClient.getBalance();
  }
}

export const clickCollectSMSService = new ClickCollectSMSService();
