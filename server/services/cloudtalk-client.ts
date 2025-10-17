import { storage } from '../storage';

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

interface CloudTalkCallInitiate {
  number: string;
  contact_id?: string;
  agent_id?: string;
  note?: string;
}

interface CloudTalkSMS {
  contact_phone_number: string;
  message: string;
  from_number?: string;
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
    this.apiUrl = config.apiUrl || 'https://api.cloudtalk.io/api';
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
    
    // Create Basic Auth header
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

    try {
      const response = await fetch(url, options);

      // Handle rate limiting
      if (response.status === 429) {
        const resetTime = response.headers.get('X-CloudTalkAPI-ResetTime');
        throw new Error(`CloudTalk API rate limit exceeded. Reset at: ${resetTime}`);
      }

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(
          `CloudTalk API Error ${response.status}: ${errorData.responseData?.message || response.statusText}`
        );
      }

      const data = await response.json();
      return data.responseData as T;
    } catch (error) {
      console.error(`CloudTalk API request failed: ${method} ${endpoint}`, error);
      throw error;
    }
  }

  /**
   * Create a new contact in CloudTalk
   */
  async createContact(contact: CloudTalkContact): Promise<{ id: string }> {
    const payload: any = {
      firstname: contact.firstname,
      lastname: contact.lastname
    };

    if (contact.phone_number) {
      payload.phone_number = contact.phone_number;
    }
    if (contact.email) {
      payload.email = contact.email;
    }
    if (contact.company) {
      payload.company = contact.company;
    }
    if (contact.note) {
      payload.note = contact.note;
    }

    // Add custom fields if provided
    if (contact.custom_fields) {
      for (const [key, value] of Object.entries(contact.custom_fields)) {
        payload[key] = value;
      }
    }

    console.log('📇 Creating CloudTalk contact:', { name: `${contact.firstname} ${contact.lastname}`, phone: contact.phone_number });
    
    const result = await this.makeRequest<{ id: string }>('PUT', '/contacts/add.json', payload);
    
    // Add tags if provided
    if (contact.tags && contact.tags.length > 0 && result.id) {
      await this.addTagsToContact(result.id, contact.tags);
    }

    return result;
  }

  /**
   * Update an existing contact
   */
  async updateContact(contactId: string, contact: Partial<CloudTalkContact>): Promise<void> {
    const payload: any = {};

    if (contact.firstname) payload.firstname = contact.firstname;
    if (contact.lastname) payload.lastname = contact.lastname;
    if (contact.phone_number) payload.phone_number = contact.phone_number;
    if (contact.email) payload.email = contact.email;
    if (contact.company) payload.company = contact.company;
    if (contact.note) payload.note = contact.note;

    // Add custom fields if provided
    if (contact.custom_fields) {
      for (const [key, value] of Object.entries(contact.custom_fields)) {
        payload[key] = value;
      }
    }

    console.log('📝 Updating CloudTalk contact:', contactId);
    await this.makeRequest('POST', `/contacts/edit/${contactId}.json`, payload);

    // Update tags if provided
    if (contact.tags && contact.tags.length > 0) {
      await this.addTagsToContact(contactId, contact.tags);
    }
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
  async initiateCall(params: CloudTalkCallInitiate): Promise<{ call_id: string }> {
    console.log('📞 Initiating CloudTalk call to:', params.number);
    
    const payload: any = {
      recipient: params.number
    };

    if (params.contact_id) {
      payload.contact_id = params.contact_id;
    }
    if (params.agent_id) {
      payload.agent_id = params.agent_id;
    }
    if (params.note) {
      payload.note = params.note;
    }

    console.log('📤 Call Payload:', JSON.stringify(payload, null, 2));
    return this.makeRequest('POST', '/calls/initiate.json', payload);
  }

  /**
   * Send an SMS message
   */
  async sendSMS(params: CloudTalkSMS): Promise<{ message_id: string }> {
    console.log('💬 Sending CloudTalk SMS to:', params.contact_phone_number);
    
    const payload: any = {
      recipient: params.contact_phone_number,
      text: params.message
    };

    if (params.from_number) {
      payload.from_number = params.from_number;
    }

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
   * Get list of agents
   */
  async getAgents(): Promise<any[]> {
    const result = await this.makeRequest<{ data: any[] }>('GET', '/agents/index.json', undefined);
    return result.data || [];
  }

  /**
   * Get available phone numbers
   */
  async getNumbers(): Promise<any[]> {
    const result = await this.makeRequest<{ data: any[] }>('GET', '/numbers/index.json', undefined);
    return result.data || [];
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
