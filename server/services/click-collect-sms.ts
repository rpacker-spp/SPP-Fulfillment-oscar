import { storage } from '../storage';
import { SMSGlobalClient } from './smsglobal-client';

interface SMSTemplate {
  id: number;
  name: string;
  content: string;
  triggerDay: number;
  triggerStatus: string;
  delayAmount: number;
  delayUnit: string;
  isActive: boolean | null;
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
  sentTemplateIds: number[] | null;
  createdAt: Date;
  readyForCollectionAt?: Date | null;
  collectedAt?: Date | null;
}

function isPermanentSMSFailure(errorMessage: string | undefined | null): boolean {
  if (!errorMessage) return false;
  const lower = errorMessage.toLowerCase();
  return (
    lower.includes('landline') ||
    lower.includes('invalid phone') ||
    lower.includes('invalid number') ||
    lower.includes('not a mobile') ||
    lower.includes('area code') ||
    lower.includes('rejected')
  );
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
    orderId?: number,
    templateId?: number
  ): Promise<{ success: boolean; message?: string; permanent?: boolean }> {
    if (!this.smsClient) {
      console.warn('⚠️ SMSGlobal not available - cannot send SMS');
      return { success: false, message: 'SMS service not configured' };
    }

    if (!phoneNumber) {
      return { success: false, message: 'Phone number is required', permanent: true };
    }

    try {
      const validation = this.smsClient.normalizeAndValidatePhone(phoneNumber);
      if (!validation.number) {
        const errMsg = validation.error || 'Invalid phone number';
        console.warn(`📱 SMS skipped for order ${orderId || 'unknown'}: ${errMsg} (permanent failure — will not retry)`);
        if (orderId) {
          await storage.createClickCollectSmsLog({
            orderId,
            templateId: templateId || null,
            phoneNumber,
            message,
            status: 'failed',
            provider: 'smsglobal',
            errorMessage: errMsg,
          });
        }
        return { success: false, message: errMsg, permanent: true };
      }

      const normalizedPhone = validation.number;
      console.log(`📱 SMS sending to ${normalizedPhone} (from raw: ${phoneNumber}), sender=${this.senderId}`);

      const result = await this.smsClient.sendSMS({
        destination: normalizedPhone,
        message,
      });

      const errorMsg = result.success ? undefined : (result.error || 'Failed to send SMS');
      const isPermanent = !result.success && isPermanentSMSFailure(errorMsg);

      if (orderId) {
        await storage.createClickCollectSmsLog({
          orderId,
          templateId: templateId || null,
          phoneNumber: normalizedPhone,
          message,
          status: result.success ? 'sent' : 'failed',
          provider: 'smsglobal',
          providerResponse: result.messageId ? { ...result.data, messageId: result.messageId } : result.data || null,
          errorMessage: isPermanent ? errorMsg : undefined,
        });
      }

      if (!result.success && isPermanent) {
        console.warn(`⚠️ Permanent SMS failure for order ${orderId || 'unknown'}: ${errorMsg}`);
      }

      return {
        success: result.success,
        message: result.success ? 'SMS sent successfully' : errorMsg,
        permanent: isPermanent,
      };
    } catch (error: any) {
      console.error('❌ Error sending SMS:', error);

      if (orderId) {
        await storage.createClickCollectSmsLog({
          orderId,
          templateId: templateId || null,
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

  private convertDelayToMs(amount: number, unit: string): number {
    switch (unit) {
      case 'minutes':
        return amount * 60 * 1000;
      case 'hours':
        return amount * 60 * 60 * 1000;
      case 'days':
        return amount * 24 * 60 * 60 * 1000;
      default:
        return amount * 24 * 60 * 60 * 1000;
    }
  }

  private getStatusTimestamp(order: ClickCollectOrder, triggerStatus: string): Date | null {
    switch (triggerStatus) {
      case 'ready_for_collection':
      case 'overdue':
        return order.readyForCollectionAt ? new Date(order.readyForCollectionAt) : null;
      case 'collected':
        return order.collectedAt ? new Date(order.collectedAt) : null;
      default:
        return null;
    }
  }

  async sendOrderReminder(
    order: ClickCollectOrder,
    template: SMSTemplate
  ): Promise<{ success: boolean; message?: string }> {
    if (!order.customerPhone) {
      console.warn(`⚠️ SMS skipped for order ${order.orderNumber} (${order.status}) — no phone number on file`);
      return { success: false, message: 'No phone number on file' };
    }

    const currentOrder = await storage.getClickCollectOrder(order.id);
    if (!currentOrder) {
      console.log(`⏭️ Order ${order.id} not found - skipping SMS`);
      return { success: false, message: 'Order not found' };
    }

    const sentTemplateIds = currentOrder.sentTemplateIds || [];
    if (sentTemplateIds.includes(template.id)) {
      console.log(`⏭️ Template ${template.name} already sent to order ${order.orderNumber} - skipping`);
      return { success: false, message: 'Template already sent' };
    }

    if (currentOrder.status !== template.triggerStatus) {
      console.log(`⏭️ Order ${order.orderNumber} status is ${currentOrder.status}, template requires ${template.triggerStatus} - skipping SMS`);
      return { success: false, message: `Order status mismatch - SMS not sent` };
    }

    const message = this.buildMessageFromTemplate(template.content, order);

    const result = await this.sendNotification(
      order.customerPhone,
      message,
      order.id,
      template.id
    );

    if (result.success) {
      const currentRemindersSent = order.remindersSent ?? 0;
      const updatedTemplateIds = [...sentTemplateIds, template.id];
      
      await storage.updateClickCollectOrder(order.id, {
        remindersSent: currentRemindersSent + 1,
        sentTemplateIds: updatedTemplateIds,
        lastReminderSentAt: new Date(),
      });

      await storage.createClickCollectActivity({
        orderId: order.id,
        action: 'sms_sent',
        performedByEmail: 'system',
        details: {
          smsTemplate: template.name,
          smsContent: message,
        },
      });
    } else if (result.permanent) {
      // Permanent failure — mark this template as "done" so we don't retry endlessly
      const updatedTemplateIds = [...sentTemplateIds, template.id];
      await storage.updateClickCollectOrder(order.id, {
        sentTemplateIds: updatedTemplateIds,
      });

      console.warn(
        `⚠️ SMS permanently failed for order ${order.orderNumber} (template: ${template.name}) — ${result.message}. ` +
        `Marking as sent to prevent future retries.`
      );

      await storage.createClickCollectActivity({
        orderId: order.id,
        action: 'sms_permanently_failed',
        performedByEmail: 'system',
        details: {
          smsTemplate: template.name,
          smsContent: message,
          failureReason: result.message,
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
      const activeTemplates = templates.filter((t: SMSTemplate) => t.isActive !== false);
      
      if (activeTemplates.length === 0) {
        console.log('ℹ️ No active SMS templates configured');
        return;
      }

      const templatesByStatus = activeTemplates.reduce((acc: Record<string, SMSTemplate[]>, t: SMSTemplate) => {
        const status = t.triggerStatus || 'ready_for_collection';
        if (!acc[status]) acc[status] = [];
        acc[status].push(t);
        return acc;
      }, {});

      console.log(`📋 Active templates by status: ${Object.entries(templatesByStatus).map(([s, t]) => `${s}(${(t as SMSTemplate[]).length})`).join(', ')}`);

      const orders = await storage.getClickCollectOrders();
      
      const relevantStatuses = Object.keys(templatesByStatus);

      // Log orders with no phone number so they're visible in the log
      const noPhoneOrders = orders.filter(
        (o: ClickCollectOrder) => relevantStatuses.includes(o.status) && !o.customerPhone
      );
      for (const o of noPhoneOrders) {
        console.warn(`⚠️ SMS skipped for order ${o.orderNumber} (${o.status}) — no phone number on file`);
      }

      const relevantOrders = orders.filter(
        (o: ClickCollectOrder) => relevantStatuses.includes(o.status) && o.customerPhone
      );

      console.log(`📋 Found ${relevantOrders.length} orders with phone numbers in relevant statuses (${noPhoneOrders.length} skipped — no phone)`);

      for (const order of relevantOrders) {
        const orderData = await storage.getClickCollectOrder(order.id);
        if (!orderData) continue;

        const statusTemplates = templatesByStatus[order.status] || [];
        const sentTemplateIds = orderData.sentTemplateIds || [];

        for (const template of statusTemplates) {
          if (sentTemplateIds.includes(template.id)) {
            continue;
          }

          const statusTimestamp = this.getStatusTimestamp(orderData as ClickCollectOrder, template.triggerStatus);
          if (!statusTimestamp) {
            console.log(`⏭️ Skipping order ${order.orderNumber} - no timestamp for ${template.triggerStatus}`);
            continue;
          }

          const elapsedMs = Date.now() - statusTimestamp.getTime();
          const requiredDelayMs = this.convertDelayToMs(template.delayAmount, template.delayUnit);

          if (elapsedMs >= requiredDelayMs) {
            const elapsedFormatted = this.formatElapsed(elapsedMs, template.delayUnit);
            console.log(
              `📤 Sending "${template.name}" to order ${order.orderNumber} (${elapsedFormatted} since ${template.triggerStatus})`
            );

            await this.sendOrderReminder(orderData as ClickCollectOrder, template);
          }
        }

        if (order.status === 'ready_for_collection') {
          const readyTimestamp = orderData.readyForCollectionAt;
          if (readyTimestamp) {
            const daysSinceReady = Math.floor(
              (Date.now() - new Date(readyTimestamp).getTime()) / (1000 * 60 * 60 * 24)
            );
            
            if (daysSinceReady > 28) {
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
        }
      }

      console.log('✅ SMS reminder processing complete');
    } catch (error) {
      console.error('❌ Error processing SMS reminders:', error);
    }
  }

  private formatElapsed(ms: number, unit: string): string {
    switch (unit) {
      case 'minutes':
        return `${Math.floor(ms / 60000)} minutes`;
      case 'hours':
        return `${Math.floor(ms / 3600000)} hours`;
      case 'days':
      default:
        return `${Math.floor(ms / 86400000)} days`;
    }
  }

  private buildMessageFromTemplate(template: string, order: ClickCollectOrder): string {
    return template
      .replace(/\{customerName\}/g, order.customerName)
      .replace(/\{orderNumber\}/g, order.orderNumber)
      .replace(/\{location\}/g, (order.isDownstairs || false) ? 'downstairs' : 'upstairs')
      .replace(/\{storeName\}/g, 'Super Pharmacy Plus');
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
