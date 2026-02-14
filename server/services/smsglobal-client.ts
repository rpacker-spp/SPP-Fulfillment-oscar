import crypto from 'crypto';

interface SMSGlobalConfig {
  apiKey: string;
  apiSecret: string;
  defaultOrigin?: string;
}

interface SendSMSParams {
  destination: string;
  message: string;
  origin?: string;
  notifyUrl?: string;
}

interface SMSGlobalResponse {
  messages?: Array<{
    id: string;
    outgoing_id: string;
    origin: string;
    destination: string;
    message: string;
    status: string;
  }>;
  error?: string;
}

export class SMSGlobalClient {
  private config: SMSGlobalConfig;
  private readonly apiHost = 'api.smsglobal.com';
  private readonly apiPort = '443';

  constructor(config: SMSGlobalConfig) {
    this.config = config;
  }

  static async initialize(): Promise<SMSGlobalClient | null> {
    const apiKey = process.env.SMSGLOBAL_API_KEY;
    const apiSecret = process.env.SMSGLOBAL_API_SECRET;

    if (apiKey && apiSecret) {
      console.log('🔐 SMSGlobal API: Using credentials from Replit Secrets');
      return new SMSGlobalClient({
        apiKey,
        apiSecret,
        defaultOrigin: process.env.SMSGLOBAL_SENDER_ID || 'SuperPharm',
      });
    }

    console.warn('⚠️ SMSGlobal API: No credentials configured');
    return null;
  }

  private generateNonce(length: number = 16): string {
    return crypto.randomBytes(length).toString('hex');
  }

  private generateMacHeader(method: string, uri: string, body?: string): string {
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const nonce = this.generateNonce();

    // SMSGlobal MAC signature format: timestamp\nnonce\nmethod\nuri\nhost\nport\n\n
    // The signature does NOT include the body hash - just standard fields
    const hashString = [
      timestamp,
      nonce,
      method,
      uri,
      this.apiHost,
      this.apiPort,
      '',
      ''
    ].join('\n');

    const mac = crypto
      .createHmac('sha256', this.config.apiSecret)
      .update(hashString)
      .digest('base64');

    return `MAC id="${this.config.apiKey}", ts="${timestamp}", nonce="${nonce}", mac="${mac}"`;
  }

  /**
   * Normalise and validate an Australian mobile number for SMSGlobal.
   * Returns the number as digits-only in international format (e.g. "61412345678")
   * or an empty string if the number is invalid / not a mobile.
   *
   * Valid Australian mobile: 04XX XXX XXX  →  614XXXXXXXX (11 digits)
   * Rejected: landlines (02/03/07/08), wrong length, garbage data.
   */
  normalizeAndValidatePhone(phone: string): { number: string; error?: string } {
    if (!phone || !phone.trim()) {
      return { number: '', error: 'Empty phone number' };
    }

    let cleaned = phone.replace(/[\s\-\(\)\.\/,]/g, '');

    if (cleaned.startsWith('0011')) {
      cleaned = cleaned.substring(4);
    } else if (cleaned.startsWith('00') && !cleaned.startsWith('004')) {
      cleaned = cleaned.substring(2);
    }

    if (cleaned.startsWith('+')) {
      cleaned = cleaned.substring(1);
    }

    cleaned = cleaned.replace(/\D/g, '');

    if (cleaned.startsWith('0')) {
      cleaned = '61' + cleaned.substring(1);
    }

    if (!cleaned.startsWith('61') && cleaned.length === 9 && cleaned.startsWith('4')) {
      cleaned = '61' + cleaned;
    }

    if (!cleaned.startsWith('61')) {
      return { number: '', error: `Not an Australian number (does not start with 61): ${phone}` };
    }

    const AU_LANDLINE_PREFIXES = ['612', '613', '617', '618'];
    for (const prefix of AU_LANDLINE_PREFIXES) {
      if (cleaned.startsWith(prefix)) {
        return { number: '', error: `Landline number rejected (area code ${prefix.substring(1)}): ${phone}` };
      }
    }

    if (!cleaned.startsWith('614')) {
      return { number: '', error: `Not an Australian mobile (expected 614X): ${phone}` };
    }

    if (cleaned.length !== 11) {
      return { number: '', error: `Invalid length (got ${cleaned.length} digits, expected 11): ${phone}` };
    }

    return { number: cleaned };
  }

  async sendSMS(params: SendSMSParams): Promise<{
    success: boolean;
    messageId?: string;
    data?: any;
    error?: string;
  }> {
    const uri = '/v2/sms';
    const url = `https://${this.apiHost}${uri}`;

    const validation = this.normalizeAndValidatePhone(params.destination);
    if (!validation.number) {
      console.warn(`📱 SMSGlobal: Skipping SMS — ${validation.error}`);
      return { success: false, error: validation.error };
    }

    const normalizedDestination = validation.number;
    const origin = params.origin || this.config.defaultOrigin;
    
    // SMSGlobal REST API v2 uses JSON payload
    const payload: Record<string, string> = {
      destination: normalizedDestination,
      message: params.message,
    };
    
    // Only include origin if explicitly set
    if (origin) {
      payload.origin = origin.substring(0, 11);
    }
    
    if (params.notifyUrl) {
      payload.notifyUrl = params.notifyUrl;
    }

    console.log(`📱 SMSGlobal: Sending SMS to ${normalizedDestination}${origin ? ` from ${origin}` : ' (using account default sender)'}`);

    try {
      const bodyString = JSON.stringify(payload);
      const authHeader = this.generateMacHeader('POST', uri, bodyString);
      
      console.log(`📋 SMSGlobal Request: POST ${url}`);
      console.log(`📋 SMSGlobal Payload: ${bodyString}`);

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Authorization': authHeader,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: bodyString,
      });

      const responseText = await response.text();
      console.log(`📋 SMSGlobal Response (${response.status}): ${responseText}`);
      
      let data: SMSGlobalResponse;
      
      try {
        data = JSON.parse(responseText);
      } catch {
        data = { error: responseText };
      }

      if (response.ok && data.messages && data.messages.length > 0) {
        const msg = data.messages[0];
        console.log(`✅ SMSGlobal: SMS sent successfully, ID: ${msg.id}, status: ${msg.status}`);
        return {
          success: true,
          messageId: msg.id,
          data: msg,
        };
      } else {
        const errorMsg = data.error || `HTTP ${response.status}: ${response.statusText}`;
        console.error(`❌ SMSGlobal: Failed to send SMS - ${errorMsg}`);
        return {
          success: false,
          error: errorMsg,
          data,
        };
      }
    } catch (error: any) {
      console.error('❌ SMSGlobal: Network error sending SMS:', error.message);
      return {
        success: false,
        error: error.message,
      };
    }
  }

  async getBalance(): Promise<{ success: boolean; balance?: number; error?: string }> {
    const uri = '/v2/user/credit-balance/';
    const url = `https://${this.apiHost}${uri}`;

    try {
      const authHeader = this.generateMacHeader('GET', uri);
      
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Authorization': authHeader,
          'Accept': 'application/json',
        },
      });

      if (response.ok) {
        const data = await response.json();
        return {
          success: true,
          balance: data.balance || data.credit_balance,
        };
      } else {
        return {
          success: false,
          error: `HTTP ${response.status}: ${response.statusText}`,
        };
      }
    } catch (error: any) {
      return {
        success: false,
        error: error.message,
      };
    }
  }

  async verifyCredentials(): Promise<boolean> {
    const result = await this.getBalance();
    return result.success;
  }
}
