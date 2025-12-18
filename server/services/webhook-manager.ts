import crypto from 'crypto';
import { storage } from '../storage';

export interface WebhookConfig {
  scope: string;
  description: string;
  destination: string;
  is_active: boolean;
  headers?: Record<string, string>;
}

export class WebhookManager {
  private static instance: WebhookManager;
  private webhookSecret: string | null = null;

  static getInstance(): WebhookManager {
    if (!WebhookManager.instance) {
      WebhookManager.instance = new WebhookManager();
    }
    return WebhookManager.instance;
  }

  /**
   * Initialize webhook manager and ensure required webhooks exist
   */
  async initialize(): Promise<void> {
    console.log('🔗 Initializing Webhook Manager...');
    
    try {
      // Get or generate webhook secret
      await this.ensureWebhookSecret();
      
      // Verify and create webhooks if needed
      await this.ensureWebhooksExist();
      
      console.log('✅ Webhook Manager initialized successfully');
    } catch (error) {
      console.error('❌ Failed to initialize Webhook Manager:', error);
      throw error;
    }
  }

  /**
   * Ensure webhook secret exists, generate if missing
   */
  private async ensureWebhookSecret(): Promise<void> {
    const secretSetting = await storage.getInvoiceSetting('webhook_secret');
    
    if (!secretSetting?.value) {
      // Generate a strong webhook secret
      const newSecret = crypto.randomBytes(32).toString('hex');
      
      await storage.setInvoiceSetting('webhook_secret', newSecret);
      this.webhookSecret = newSecret;
      
      console.log('🔐 Generated new webhook secret');
    } else {
      this.webhookSecret = secretSetting.value as string;
      console.log('🔐 Using existing webhook secret');
    }
  }

  /**
   * Verify webhook payload using HMAC-SHA256 with BigCommerce client secret
   */
  verifyWebhookSignature(rawBody: Buffer, signature: string): boolean {
    // BigCommerce signs webhooks with the app client secret, not a custom webhook secret
    // Try BIGCOMMERCE_V3_B2B_CLIENT_SECRET first (Replit secrets naming), then fallback
    const clientSecret = process.env.BIGCOMMERCE_V3_B2B_CLIENT_SECRET || process.env.BIGCOMMERCE_CLIENT_SECRET;
    if (!clientSecret) {
      console.error('❌ BigCommerce client secret not configured for webhook verification (checked BIGCOMMERCE_V3_B2B_CLIENT_SECRET and BIGCOMMERCE_CLIENT_SECRET)');
      return false;
    }

    try {
      // Remove optional "sha256=" prefix if present
      let cleanSignature = signature;
      if (signature.startsWith('sha256=')) {
        cleanSignature = signature.substring(7);
      }

      // Compute HMAC over raw body bytes (BigCommerce uses base64)
      const expectedSignature = crypto
        .createHmac('sha256', clientSecret)
        .update(rawBody)
        .digest('base64');

      // Use timing-safe comparison
      return crypto.timingSafeEqual(
        Buffer.from(cleanSignature, 'base64'),
        Buffer.from(expectedSignature, 'base64')
      );
    } catch (error) {
      console.error('❌ Error verifying webhook signature:', error);
      // Try hex format as fallback for compatibility
      try {
        let cleanSignature = signature;
        if (signature.startsWith('sha256=')) {
          cleanSignature = signature.substring(7);
        }

        const expectedHex = crypto
          .createHmac('sha256', clientSecret)
          .update(rawBody)
          .digest('hex');

        return crypto.timingSafeEqual(
          Buffer.from(cleanSignature, 'hex'),
          Buffer.from(expectedHex, 'hex')
        );
      } catch (hexError) {
        console.error('❌ Both base64 and hex verification failed:', hexError);
        return false;
      }
    }
  }

  /**
   * Get the current webhook secret
   */
  getWebhookSecret(): string | null {
    return this.webhookSecret;
  }

  /**
   * Ensure required webhooks exist in BigCommerce
   */
  private async ensureWebhooksExist(): Promise<void> {
    const webhookUrl = this.getWebhookUrl();
    const requiredWebhooks = this.getRequiredWebhookConfigs(webhookUrl);

    console.log(`🔍 Checking ${requiredWebhooks.length} required webhooks...`);

    try {
      // Get existing webhooks from BigCommerce
      const existingWebhooks = await this.getExistingWebhooks();
      
      for (const config of requiredWebhooks) {
        // Check if webhook exists with exact scope and destination match (active)
        const activeCorrectWebhook = existingWebhooks.find(webhook => 
          webhook.scope === config.scope && 
          webhook.destination === config.destination &&
          webhook.is_active
        );

        // Check if webhook exists with correct destination but INACTIVE
        const inactiveCorrectWebhook = existingWebhooks.find(webhook => 
          webhook.scope === config.scope && 
          webhook.destination === config.destination &&
          !webhook.is_active
        );

        // Check if webhook exists with same scope but wrong destination
        const wrongWebhook = existingWebhooks.find(webhook => 
          webhook.scope === config.scope && 
          webhook.destination !== config.destination &&
          webhook.is_active
        );

        if (wrongWebhook) {
          console.log(`🔄 Deleting webhook with wrong URL: ${config.description} (${wrongWebhook.destination})`);
          try {
            await this.deleteWebhook(wrongWebhook.id);
            console.log(`✅ Deleted webhook: ${config.description}`);
          } catch (error: any) {
            console.error(`❌ Failed to delete webhook ${config.description}:`, error.message);
          }
        }

        if (activeCorrectWebhook) {
          // Webhook is already active and correct
          console.log(`✅ Webhook active: ${config.description}`);
        } else if (inactiveCorrectWebhook) {
          // Webhook exists but is INACTIVE - reactivate it
          console.log(`🔄 Reactivating inactive webhook: ${config.description} (ID: ${inactiveCorrectWebhook.id})`);
          try {
            await this.updateWebhook(inactiveCorrectWebhook.id, { is_active: true });
            console.log(`✅ Reactivated webhook: ${config.description}`);
          } catch (error: any) {
            console.error(`❌ Failed to reactivate webhook ${config.description}:`, error.message);
          }
        } else {
          // No webhook exists - create new one
          console.log(`📝 Creating webhook: ${config.description} → ${config.destination}`);
          try {
            await this.createWebhook(config);
            console.log(`✅ Created webhook: ${config.description}`);
          } catch (error: any) {
            if (error.message?.includes('already exists')) {
              console.log(`✅ Webhook already exists: ${config.description}`);
            } else {
              console.error(`❌ Failed to create webhook ${config.description}:`, error.message);
            }
          }
        }
      }
    } catch (error) {
      console.error('❌ Error ensuring webhooks exist:', error);
      // Don't throw - allow server to start even if webhook creation fails
    }
  }

  /**
   * Get webhook URL for this instance
   */
  private getWebhookUrl(): string {
    // Always use production URL for webhook consistency
    console.log('🔗 Forcing production webhook URL for consistency');
    return 'https://oscarspp.replit.app/api/webhooks/order-created';
  }

  /**
   * Get required webhook configurations
   */
  private getRequiredWebhookConfigs(webhookUrl: string): WebhookConfig[] {
    return [
      {
        scope: 'store/order/created',
        description: 'Order Creation Events',
        destination: webhookUrl,
        is_active: true,
        headers: {
          'User-Agent': 'OSCAR-Webhook-Manager/1.0'
        }
      },
      {
        scope: 'store/order/updated',
        description: 'Order Update Events', 
        destination: webhookUrl,
        is_active: true,
        headers: {
          'User-Agent': 'OSCAR-Webhook-Manager/1.0'
        }
      },
      {
        scope: 'store/order/statusUpdated',
        description: 'Order Status Change Events',
        destination: webhookUrl,
        is_active: true,
        headers: {
          'User-Agent': 'OSCAR-Webhook-Manager/1.0'
        }
      }
    ];
  }

  /**
   * Get existing webhooks from BigCommerce
   */
  private async getExistingWebhooks(): Promise<any[]> {
    const storeHash = process.env.BIGCOMMERCE_STORE_HASH;
    const accessToken = process.env.BIGCOMMERCE_ACCESS_TOKEN;

    if (!storeHash || !accessToken) {
      throw new Error('BigCommerce credentials not configured');
    }

    const response = await fetch(
      `https://api.bigcommerce.com/stores/${storeHash}/v3/hooks`,
      {
        headers: {
          'X-Auth-Client': process.env.BIGCOMMERCE_CLIENT_ID || '',
          'X-Auth-Token': accessToken,
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        }
      }
    );

    if (!response.ok) {
      throw new Error(`Failed to fetch webhooks: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    return data.data || [];
  }

  /**
   * Create a new webhook in BigCommerce
   */
  private async createWebhook(config: WebhookConfig): Promise<any> {
    const storeHash = process.env.BIGCOMMERCE_STORE_HASH;
    const accessToken = process.env.BIGCOMMERCE_ACCESS_TOKEN;

    if (!storeHash || !accessToken) {
      throw new Error('BigCommerce credentials not configured');
    }

    const webhookData = {
      scope: config.scope,
      destination: config.destination,
      is_active: config.is_active,
      headers: config.headers || {}
      // Note: BigCommerce v3 API doesn't support per-webhook secrets
      // Webhooks are signed with the app client secret automatically
    };

    const response = await fetch(
      `https://api.bigcommerce.com/stores/${storeHash}/v3/hooks`,
      {
        method: 'POST',
        headers: {
          'X-Auth-Client': process.env.BIGCOMMERCE_CLIENT_ID || '',
          'X-Auth-Token': accessToken,
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify(webhookData)
      }
    );

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(`Failed to create webhook: ${errorData.title || response.statusText}`);
    }

    const result = await response.json();
    console.log(`✅ Created webhook: ${config.description} (ID: ${result.data?.id})`);
    return result.data;
  }

  /**
   * Update an existing webhook in BigCommerce (e.g., to reactivate it)
   */
  private async updateWebhook(webhookId: number, updates: { is_active?: boolean }): Promise<void> {
    const storeHash = process.env.BIGCOMMERCE_STORE_HASH;
    const accessToken = process.env.BIGCOMMERCE_ACCESS_TOKEN;

    if (!storeHash || !accessToken) {
      throw new Error('BigCommerce credentials not configured');
    }

    const response = await fetch(
      `https://api.bigcommerce.com/stores/${storeHash}/v3/hooks/${webhookId}`,
      {
        method: 'PUT',
        headers: {
          'X-Auth-Client': process.env.BIGCOMMERCE_CLIENT_ID || '',
          'X-Auth-Token': accessToken,
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify(updates)
      }
    );

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(`Failed to update webhook ${webhookId}: ${errorData.title || response.statusText}`);
    }

    console.log(`✅ Updated webhook ID: ${webhookId} with:`, updates);
  }

  /**
   * Delete a webhook from BigCommerce
   */
  private async deleteWebhook(webhookId: string): Promise<void> {
    const storeHash = process.env.BIGCOMMERCE_STORE_HASH;
    const accessToken = process.env.BIGCOMMERCE_ACCESS_TOKEN;

    if (!storeHash || !accessToken) {
      throw new Error('BigCommerce credentials not configured');
    }

    const response = await fetch(
      `https://api.bigcommerce.com/stores/${storeHash}/v3/hooks/${webhookId}`,
      {
        method: 'DELETE',
        headers: {
          'X-Auth-Client': process.env.BIGCOMMERCE_CLIENT_ID || '',
          'X-Auth-Token': accessToken,
          'Accept': 'application/json'
        }
      }
    );

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(`Failed to delete webhook: ${errorData.title || response.statusText}`);
    }

    console.log(`✅ Deleted webhook ID: ${webhookId}`);
  }

  /**
   * Re-register all webhooks (useful for recovery)
   */
  async reregisterWebhooks(): Promise<void> {
    console.log('🔄 Re-registering all webhooks...');
    await this.ensureWebhooksExist();
  }
}

export const webhookManager = WebhookManager.getInstance();