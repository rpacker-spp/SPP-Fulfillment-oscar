import { storage } from '../storage';
import { CloudTalkApiClient } from './cloudtalk-client';

export interface BigCommerceOrder {
  id: number;
  billing_address?: {
    first_name?: string;
    last_name?: string;
    phone?: string;
    email?: string;
  };
  customer_id?: number;
  total_inc_tax?: string | number;
  date_created?: string;
  status?: string;
}

/**
 * Normalize phone number to E.164 format
 * E.164 format: +[country code][area code][phone number]
 * Example: +61412345678 for Australian mobile
 * 
 * Handles:
 * - Local format: 0412345678 → +61412345678
 * - International format: +61412345678 → +61412345678
 * - Australian IDD prefix: 0061412345678 → +61412345678
 * - International IDD: 001161412345678 → +61412345678
 */
export function normalizePhoneNumber(phone: string): string {
  if (!phone) return '';
  
  // Remove all non-digit characters except leading +
  let cleaned = phone.replace(/[^\d+]/g, '');
  
  // Handle international access codes (IDD prefixes)
  // Australian IDD: 0011, also handle 00 (common in other countries)
  if (cleaned.startsWith('0011')) {
    cleaned = '+' + cleaned.substring(4); // Remove 0011, add +
  } else if (cleaned.startsWith('00')) {
    cleaned = '+' + cleaned.substring(2); // Remove 00, add +
  }
  
  // If already has + and valid country code, return as-is
  if (cleaned.startsWith('+') && cleaned.length > 10) {
    return cleaned;
  }
  
  // Remove the + if it's there without proper formatting
  cleaned = cleaned.replace(/\+/g, '');
  
  // If starts with country code 61 (Australia) already
  if (cleaned.startsWith('61') && cleaned.length > 10) {
    return `+${cleaned}`;
  }
  
  // Default to Australian country code (+61)
  // Remove leading 0 if present (Australian mobile numbers start with 04)
  const withoutLeadingZero = cleaned.startsWith('0') ? cleaned.substring(1) : cleaned;
  return `+61${withoutLeadingZero}`;
}

/**
 * Sync BigCommerce order to CloudTalk contact
 * Creates or updates a contact with custom fields for order tracking
 */
export async function syncOrderToCloudTalk(order: BigCommerceOrder): Promise<void> {
  try {
    // Extract customer information
    const firstName = order.billing_address?.first_name || '';
    const lastName = order.billing_address?.last_name || '';
    const email = order.billing_address?.email || '';
    const phone = order.billing_address?.phone || '';
    
    // Skip if no phone number
    if (!phone) {
      console.log(`⏭️ Skipping CloudTalk sync for order ${order.id} - no phone number`);
      return;
    }
    
    const normalizedPhone = normalizePhoneNumber(phone);
    const fullName = `${firstName} ${lastName}`.trim() || 'Unknown Customer';
    
    // Use actual first/last names, or split full name as fallback
    const contactFirstName = firstName || fullName.split(' ')[0] || 'Unknown';
    const contactLastName = lastName || fullName.split(' ').slice(1).join(' ') || 'Customer';
    
    console.log(`☁️ Syncing order ${order.id} to CloudTalk for ${fullName} (${normalizedPhone})`);
    
    // Get CloudTalk client
    const client = await CloudTalkApiClient.initialize();
    if (!client) {
      console.log('⚠️ CloudTalk not configured - skipping sync');
      return;
    }
    
    // Check if contact already exists in our database
    let existingContact = await storage.getCloudTalkContactByPhone(normalizedPhone);
    
    // Prepare custom fields for CloudTalk
    const customFields = {
      latest_order_number: order.id.toString(),
      order_date: order.date_created || new Date().toISOString(),
      order_total: typeof order.total_inc_tax === 'number' 
        ? order.total_inc_tax.toFixed(2) 
        : order.total_inc_tax || '0.00',
      customer_type: 'BigCommerce Customer'
    };
    
    let cloudtalkContactId: string;
    
    if (existingContact) {
      // Update existing contact
      console.log(`📝 Updating existing CloudTalk contact: ${existingContact.cloudtalkContactId}`);
      
      try {
        await client.updateContact(existingContact.cloudtalkContactId, {
          firstname: contactFirstName,
          lastname: contactLastName,
          email: email || undefined,
          custom_fields: customFields
        });
        
        // Update in our database
        await storage.updateCloudTalkContact(existingContact.id, {
          customerName: fullName,
          customerEmail: email || null,
          latestOrderNumber: order.id.toString(),
          latestOrderTotal: typeof order.total_inc_tax === 'number' 
            ? order.total_inc_tax.toString() 
            : order.total_inc_tax || '0',
          lastSyncedAt: new Date()
        });
        
        cloudtalkContactId = existingContact.cloudtalkContactId;
        
      } catch (error: any) {
        console.error('❌ Failed to update CloudTalk contact:', error.message);
        throw error;
      }
      
    } else {
      // Create new contact
      console.log(`✨ Creating new CloudTalk contact for ${fullName}`);
      
      try {
        const newContact = await client.createContact({
          firstname: contactFirstName,
          lastname: contactLastName,
          phone_number: normalizedPhone,
          email: email || undefined,
          custom_fields: customFields,
          tags: ['BigCommerce', `Order-${order.id}`]
        });
        
        cloudtalkContactId = newContact.id;
        
        // Save to our database
        await storage.createCloudTalkContact({
          cloudtalkContactId: newContact.id,
          customerName: fullName,
          customerPhone: normalizedPhone,
          customerEmail: email || null,
          latestOrderNumber: order.id.toString(),
          latestOrderTotal: typeof order.total_inc_tax === 'number' 
            ? order.total_inc_tax.toString() 
            : order.total_inc_tax || '0',
          lastSyncedAt: new Date()
        });
        
      } catch (error: any) {
        console.error('❌ Failed to create CloudTalk contact:', error.message);
        throw error;
      }
    }
    
    console.log(`✅ CloudTalk contact synced successfully: ${cloudtalkContactId}`);
    
  } catch (error) {
    console.error('❌ Error syncing order to CloudTalk:', error);
    // Don't throw - we don't want CloudTalk sync failures to break order processing
  }
}

/**
 * Record a CloudTalk interaction (call or SMS) in the database
 */
export async function recordCloudTalkInteraction(data: {
  orderId?: string;
  phoneNumber: string;
  interactionType: 'call' | 'sms';
  direction: 'inbound' | 'outbound';
  duration?: number;
  agentName?: string;
  notes?: string;
  recordingUrl?: string;
  cloudtalkCallId?: string;
  cloudtalkMessageId?: string;
}): Promise<void> {
  try {
    await storage.createCloudTalkInteraction({
      bigcommerceOrderId: data.orderId || null,
      phoneNumber: data.phoneNumber,
      interactionType: data.interactionType,
      direction: data.direction,
      duration: data.duration || null,
      agentName: data.agentName || null,
      notes: data.notes || null,
      recordingUrl: data.recordingUrl || null,
      cloudtalkCallId: data.cloudtalkCallId || null,
      cloudtalkMessageId: data.cloudtalkMessageId || null
    });
    
    console.log(`📞 Recorded ${data.interactionType} interaction for ${data.phoneNumber}`);
  } catch (error) {
    console.error('❌ Error recording CloudTalk interaction:', error);
  }
}
