import { storage } from '../storage';
import { retryWithBackoff, RetryableError } from '../utils/retry-with-backoff';

/**
 * CloudTalk API Client
 * Authentication: HTTP Basic Auth with Access Key ID and Access Key Secret
 * API Base URL: https://my.cloudtalk.io/api
 */

interface CloudTalkConfig {
  accessKeyId: string;
  accessKeySecret: string;
  apiUrl?: string;
}

interface CloudTalkContact {
  id?: string;
  firstname: string;
  lastname: string;
  phone_number?: string;
  email?: string;
  company?: string;
  note?: string;
  custom_fields?: Record<string, any>;
  tags?: string[];
}

interface CloudTalkContactApiPayload {
  name: string;
  company?: string;
  ContactNumber?: Array<{ public_number: string }>;
  ContactEmail?: Array<{ email: string }>;
  ContactsTag?: Array<{ name: string }>;
  ContactAttribute?: Array<{ attribute_id: string; value: string }>;
  [key: string]: any;
}

interface CloudTalkCallInitiate {
  agent_id: string;
  callee_number: string;
}

interface CloudTalkSMS {
  recipient: string;
  message: string;
  sender: string;
  country_code?: string;
}

interface CloudTalkCallRecord {
  id: string;
  direction: 'inbound' | 'outbound';
  duration: number;
  status: string;
  from_number: string;
  to_number: string;
  started_at: string;
  ended_at: string;
  recording_url?: string;
  agent?: {
    id: string;
    name: string;
    email: string;
  };
  contact?: {
    id: string;
    name: string;
  };
}

export class CloudTalkApiClient {
  private config: CloudTalkConfig;
  private readonly apiUrl: string;

  constructor(config: CloudTalkConfig) {
    this.config = config;
    this.apiUrl = config.apiUrl || 'https://my.cloudtalk.io/api';
  }

  /**
   * Initialize CloudTalk client from Replit Secrets or database settings
   */
  static async initialize(): Promise<CloudTalkApiClient | null> {
    // Try Replit Secrets first
    const accessKeyId = process.env.CLOUDTALK_ACCESS_KEY_ID;
    const accessKeySecret = process.env.CLOUDTALK_ACCESS_KEY_SECRET;

    if (accessKeyId && accessKeySecret) {
      console.log('🔐 CloudTalk API: Using credentials from Replit Secrets');
      return new CloudTalkApiClient({
        accessKeyId,
        accessKeySecret
      });
    }

    // Fallback to database settings
    try {
      const keyIdSetting = await storage.getInvoiceSetting('cloudtalk_access_key_id');
      const keySecretSetting = await storage.getInvoiceSetting('cloudtalk_access_key_secret');

      if (keyIdSetting?.value && keySecretSetting?.value) {
        console.log('⚠️ CloudTalk API: Using credentials from database (migrate to Replit Secrets for better security)');
        return new CloudTalkApiClient({
          accessKeyId: String(keyIdSetting.value),
          accessKeySecret: String(keySecretSetting.value)
        });
      }
    } catch (error) {
      console.error('Error loading CloudTalk settings from database:', error);
    }

    console.warn('⚠️ CloudTalk API: No credentials configured');
    return null;
  }

  /**
   * Make authenticated API request to CloudTalk
   */
  private async makeRequest<T>(
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    endpoint: string,
    body?: any
  ): Promise<T> {
    const url = `${this.apiUrl}${endpoint}`;

    const credentials = Buffer.from(
      `${this.config.accessKeyId}:${this.config.accessKeySecret}`
    ).toString('base64');

    const headers: Record<string, string> = {
      'Authorization': `Basic ${credentials}`,
      'Accept': 'application/json',
      'Content-Type': 'application/json'
    };

    const options: RequestInit = {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined
    };

    return retryWithBackoff<T>(
      async () => {
        const response = await fetch(url, options);

        if (response.status === 429) {
          const resetTime = response.headers.get('X-CloudTalkAPI-ResetTime');
          const retryAfterMs = resetTime
            ? Math.max(0, new Date(resetTime).getTime() - Date.now())
            : 30000;
          throw new RetryableError(
            `CloudTalk API rate limit exceeded. Reset at: ${resetTime}`,
            429,
            retryAfterMs
          );
        }

        if (!response.ok) {
          const errorText = await response.text();
          let errorData: any = {};
          try {
            errorData = JSON.parse(errorText);
          } catch {
            errorData = { rawError: errorText };
          }

          console.error('CloudTalk API Error Response:', {
            status: response.status,
            statusText: response.statusText,
            body: JSON.stringify(errorData, null, 2),
            url,
            method,
            requestPayload: body ? JSON.stringify(body, null, 2) : 'none',
          });

          const msg = `CloudTalk API Error ${response.status}: ${errorData.responseData?.message || errorData.message || errorText || response.statusText}`;

          if ([500, 502, 503, 504].includes(response.status)) {
            throw new RetryableError(msg, response.status);
          }

          throw new Error(msg);
        }

        const data = await response.json();
        return data.responseData as T;
      },
      {
        maxRetries: 3,
        baseDelayMs: 1000,
        maxDelayMs: 30000,
        onRetry: (attempt, error, delayMs) => {
          console.warn(`⚠️ CloudTalk API retry ${attempt}/3 for ${method} ${endpoint} after ${delayMs}ms: ${error.message}`);
        },
      }
    );
  }

  /**
   * Get list of agents
   */
  async getAgents(): Promise<any[]> {
    const response = await this.makeRequest<any>('GET', '/agents/index.json');
    return response.data || [];
  }

  /**
   * Get list of numbers
   */
  async getNumbers(): Promise<any[]> {
    const response = await this.makeRequest<any>('GET', '/numbers/index.json');
    return response.data || [];
  }

  /**
   * Get first agent's ID and default number
   */
  async getDefaultAgent(): Promise<{ agentId: string; phoneNumber: string } | null> {
    try {
      const agents = await this.getAgents();
      if (agents.length === 0) {
        console.warn('⚠️ No CloudTalk agents found');
        return null;
      }

      const firstAgent = agents[0].Agent;
      const agentId = firstAgent.id;
      const phoneNumber = firstAgent.default_number || firstAgent.associated_numbers?.[0];

      if (!phoneNumber) {
        console.warn('⚠️ No phone number found for agent', agentId);
        return null;
      }

      console.log(`✅ Using CloudTalk agent ${agentId} with number ${phoneNumber}`);
      return { agentId, phoneNumber };
    } catch (error) {
      console.error('Error fetching CloudTalk agent:', error);
      return null;
    }
  }

  private static sanitizeString(value: string | undefined, maxLength: number = 255): string {
    if (!value) return '';
    return value.replace(/[^\w\s@._+\-()]/g, '').trim().substring(0, maxLength);
  }

  private static sanitizePhoneNumber(phone: string | undefined): string {
    if (!phone) return '';
    return phone.replace(/[^\d+]/g, '').substring(0, 20);
  }

  private static sanitizeEmail(email: string | undefined): string {
    if (!email) return '';
    const cleaned = email.trim().toLowerCase().substring(0, 254);
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(cleaned) ? cleaned : '';
  }

  async createContact(contact: CloudTalkContact): Promise<{ id: string }> {
    const firstname = CloudTalkApiClient.sanitizeString(contact.firstname) || 'Unknown';
    const lastname = CloudTalkApiClient.sanitizeString(contact.lastname) || 'Customer';
    const phone = CloudTalkApiClient.sanitizePhoneNumber(contact.phone_number);
    const email = CloudTalkApiClient.sanitizeEmail(contact.email);
    const company = CloudTalkApiClient.sanitizeString(contact.company);

    const fullName = `${firstname} ${lastname}`.trim();
    const payload: CloudTalkContactApiPayload = { name: fullName };

    if (phone) {
      payload.ContactNumber = [{ public_number: phone }];
    }
    if (email) {
      payload.ContactEmail = [{ email }];
    }
    if (company) payload.company = company;

    if (contact.tags && contact.tags.length > 0) {
      payload.ContactsTag = contact.tags.map(tag => ({ name: tag }));
    }

    console.log('📇 Creating CloudTalk contact:', { name: fullName, phone, payload: JSON.stringify(payload) });

    const result = await this.makeRequest<{ status: number; data: { id: string } }>('PUT', '/contacts/add.json', payload);

    const contactId = result.data?.id || (result as any).id;
    if (!contactId) {
      console.error('❌ CloudTalk contact created but no ID returned:', JSON.stringify(result));
      throw new Error('CloudTalk contact created but response did not contain an ID');
    }
    console.log('✅ CloudTalk contact created with ID:', contactId);
    return { id: contactId };
  }

  /**
   * Update an existing contact
   */
  async updateContact(contactId: string, contact: Partial<CloudTalkContact>): Promise<void> {
    const payload: any = {};

    if (contact.firstname || contact.lastname) {
      const first = CloudTalkApiClient.sanitizeString(contact.firstname) || '';
      const last = CloudTalkApiClient.sanitizeString(contact.lastname) || '';
      payload.name = `${first} ${last}`.trim();
    }
    if (contact.phone_number) {
      const phone = CloudTalkApiClient.sanitizePhoneNumber(contact.phone_number);
      if (phone) payload.ContactNumber = [{ public_number: phone }];
    }
    if (contact.email) {
      const email = CloudTalkApiClient.sanitizeEmail(contact.email);
      if (email) payload.ContactEmail = [{ email }];
    }
    if (contact.company) {
      payload.company = CloudTalkApiClient.sanitizeString(contact.company);
    }

    if (contact.tags && contact.tags.length > 0) {
      payload.ContactsTag = contact.tags.map((tag: string) => ({ name: tag }));
    }

    console.log('📝 Updating CloudTalk contact:', contactId, JSON.stringify(payload));
    await this.makeRequest('POST', `/contacts/edit/${contactId}.json`, payload);
  }

  /**
   * Get contact by ID
   */
  async getContact(contactId: string): Promise<any> {
    return this.makeRequest('GET', `/contacts/show/${contactId}.json`, undefined);
  }

  /**
   * Search contacts by phone number
   */
  async searchContactsByPhone(phoneNumber: string): Promise<any[]> {
    const result = await this.makeRequest<{ data: any[] }>(
      'GET',
      `/contacts/index.json?phone_number=${encodeURIComponent(phoneNumber)}`,
      undefined
    );
    return result.data || [];
  }

  /**
   * Add tags to a contact
   */
  async addTagsToContact(contactId: string, tags: string[]): Promise<void> {
    for (const tag of tags) {
      try {
        await this.makeRequest('POST', `/contacts/add-tag/${contactId}.json`, { tag });
      } catch (error) {
        console.warn(`Failed to add tag "${tag}" to contact ${contactId}:`, error);
      }
    }
  }

  /**
   * Initiate an outbound call
   */
  async initiateCall(params: CloudTalkCallInitiate): Promise<{ status: number }> {
    console.log('📞 Initiating CloudTalk call to:', params.callee_number, 'via agent:', params.agent_id);
    
    const payload = {
      agent_id: parseInt(params.agent_id),
      callee_number: params.callee_number
    };

    console.log('📤 Call Payload:', JSON.stringify(payload, null, 2));
    return this.makeRequest('POST', '/calls/create.json', payload);
  }

  /**
   * Send an SMS message
   * Per official CloudTalk documentation: https://help.cloudtalk.io/en/articles/8249875
   * Requires: recipient, message, sender (all in international format)
   * Authentication: Basic Auth only (no credentials in body)
   */
  async sendSMS(params: CloudTalkSMS): Promise<{ success: boolean; data: any }> {
    console.log('💬 Sending CloudTalk SMS to:', params.recipient);
    
    // CloudTalk SMS API: Basic Auth in headers, simple JSON body
    // API requires 'text' field (not 'message') per official docs
    const payload: any = {
      recipient: params.recipient,
      text: params.message,
      sender: params.sender
    };

    console.log('📤 SMS Payload:', JSON.stringify(payload, null, 2));
    return this.makeRequest('POST', '/sms/send.json', payload);
  }

  /**
   * Get call history with filters
   */
  async getCallHistory(filters?: {
    phone_number?: string;
    contact_id?: string;
    date_from?: string;
    date_to?: string;
    limit?: number;
    page?: number;
  }): Promise<{ data: CloudTalkCallRecord[]; itemsCount: number; pageCount: number }> {
    const params = new URLSearchParams();
    
    if (filters?.phone_number) params.append('phone_number', filters.phone_number);
    if (filters?.contact_id) params.append('contact_id', filters.contact_id);
    if (filters?.date_from) params.append('date_from', filters.date_from);
    if (filters?.date_to) params.append('date_to', filters.date_to);
    if (filters?.limit) params.append('limit', String(filters.limit));
    if (filters?.page) params.append('page', String(filters.page));

    const queryString = params.toString();
    const endpoint = `/calls/index.json${queryString ? `?${queryString}` : ''}`;

    return this.makeRequest('GET', endpoint, undefined);
  }

  /**
   * Get SMS history with filters
   */
  async getSMSHistory(filters?: {
    phone_number?: string;
    date_from?: string;
    date_to?: string;
    limit?: number;
    page?: number;
  }): Promise<{ data: any[]; itemsCount: number }> {
    const params = new URLSearchParams();
    
    if (filters?.phone_number) params.append('phone_number', filters.phone_number);
    if (filters?.date_from) params.append('date_from', filters.date_from);
    if (filters?.date_to) params.append('date_to', filters.date_to);
    if (filters?.limit) params.append('limit', String(filters.limit));
    if (filters?.page) params.append('page', String(filters.page));

    const queryString = params.toString();
    const endpoint = `/sms/index.json${queryString ? `?${queryString}` : ''}`;

    return this.makeRequest('GET', endpoint, undefined);
  }

  /**
   * Format phone number to E.164 format (required by CloudTalk)
   * Example: +61412345678
   */
  static formatPhoneNumberE164(phone: string, defaultCountryCode: string = '+61'): string {
    if (!phone) return '';

    // Remove all non-digit characters except +
    let cleaned = phone.replace(/[^\d+]/g, '');

    // If it starts with +, it's already in international format
    if (cleaned.startsWith('+')) {
      return cleaned;
    }

    // If it starts with 0 (Australian mobile), remove it and add country code
    if (cleaned.startsWith('0')) {
      cleaned = cleaned.substring(1);
    }

    // Add default country code if not present
    if (!cleaned.startsWith(defaultCountryCode.replace('+', ''))) {
      cleaned = defaultCountryCode + cleaned;
    }

    return cleaned;
  }
}
