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

  private normalizePhoneNumber(phone: string): string {
    let cleaned = phone.replace(/[\s\-\(\)\.]/g, '');
    
    if (cleaned.startsWith('+')) {
      cleaned = cleaned.substring(1);
    }
    
    if (cleaned.startsWith('0')) {
      cleaned = '61' + cleaned.substring(1);
    }
    
    if (!cleaned.startsWith('61') && cleaned.length === 9) {
      cleaned = '61' + cleaned;
    }
    
    return cleaned;
  }

  async sendSMS(params: SendSMSParams): Promise<{
    success: boolean;
    messageId?: string;
    data?: any;
    error?: string;
  }> {
    const uri = '/v2/sms/';
    const url = `https://${this.apiHost}${uri}`;
    
    const normalizedDestination = this.normalizePhoneNumber(params.destination);
    const origin = params.origin || this.config.defaultOrigin;
    
    // SMSGlobal expects the payload as form-encoded data for SMS endpoint
    const paramsStr = new URLSearchParams();
    paramsStr.append('destination', normalizedDestination);
    paramsStr.append('message', params.message);
    
    // Only include origin if explicitly set (otherwise use account default)
    if (origin) {
      paramsStr.append('origin', origin.substring(0, 11));
    }
    
    if (params.notifyUrl) {
      paramsStr.append('notifyUrl', params.notifyUrl);
    }

    console.log(`📱 SMSGlobal: Sending SMS to ${normalizedDestination}${origin ? ` from ${origin}` : ' (using account default sender)'}`);
    console.log(`📋 SMSGlobal Request Payload:`, paramsStr.toString());

    try {
      const bodyString = paramsStr.toString();
      const authHeader = this.generateMacHeader('POST', uri, bodyString);

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Authorization': authHeader,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: bodyString,
      });

      const responseText = await response.text();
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
