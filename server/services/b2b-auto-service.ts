// B2B Automation Service
// Handles automated quote processing for storefront-created quotes
import { B2bAutomationSettings, InsertB2bAutomationLog } from "@shared/schema";
import { DatabaseStorage } from "../storage";
import { sendEmail } from "./email-service";

interface ShippingRate {
  id: string;
  name: string;
  cost: number;
  carrier?: string;
  estimatedDays?: number;
  type?: string;
}

interface QuotePayload {
  id: string;
  bcQuoteId?: string;
  customerEmail: string;
  customerName?: string;
  totalAmount?: number;
  createdBy?: string;
  createdByAdmin?: boolean;
  status?: string;
}

export class B2BAutomationService {
  private storage: DatabaseStorage;
  private storeHash: string;
  private b2bAccessToken: string;

  constructor() {
    this.storage = new DatabaseStorage();
    this.storeHash = process.env.BIGCOMMERCE_STORE_HASH || process.env.BC_STORE_HASH || '';
    this.b2bAccessToken = process.env.BIGCOMMERCE_V3_B2B_ACCESS_TOKEN || '';
  }

  /**
   * Process a quote created via webhook
   */
  async processQuoteCreated(quotePayload: QuotePayload): Promise<void> {
    const startTime = Date.now();
    const logEntry: Partial<InsertB2bAutomationLog> = {
      quoteId: quotePayload.id,
      bcQuoteId: quotePayload.bcQuoteId,
      triggerSource: 'webhook',
      status: 'failed',
    };

    try {
      // Step 0: Validate required fields
      if (!quotePayload.bcQuoteId) {
        logEntry.status = 'failed';
        logEntry.errorMessage = 'Missing BigCommerce quote ID';
        await this.storage.createB2bAutomationLog(logEntry as InsertB2bAutomationLog);
        throw new Error('Cannot process quote: missing BigCommerce quote ID');
      }

      // Step 1: Check if automation is enabled
      const settings = await this.storage.getB2bAutomationSettings();
      
      if (!settings?.enabled) {
        logEntry.status = 'skipped';
        logEntry.errorMessage = 'Automation disabled';
        await this.storage.createB2bAutomationLog(logEntry as InsertB2bAutomationLog);
        console.log('B2B automation skipped - disabled');
        return;
      }

      // Step 2: Verify quote is from storefront (not admin/app)
      if (quotePayload.createdByAdmin) {
        logEntry.status = 'skipped';
        logEntry.errorMessage = 'Quote created by admin/sales rep';
        await this.storage.createB2bAutomationLog(logEntry as InsertB2bAutomationLog);
        console.log('B2B automation skipped - admin created quote');
        return;
      }

      // Step 3: Check if shipping is already assigned (method AND cost must both be present)
      const quoteDetails = await this.getQuoteDetails(quotePayload.id);
      const hasShippingMethod = quoteDetails?.shippingMethod && 
                          (typeof quoteDetails.shippingMethod === 'object' 
                            ? Object.keys(quoteDetails.shippingMethod).length > 0 
                            : true);
      const hasShippingCost = quoteDetails?.shippingTotal && parseFloat(quoteDetails.shippingTotal) > 0;
      const hasShipping = hasShippingMethod && hasShippingCost;
      
      if (hasShipping) {
        logEntry.status = 'skipped';
        logEntry.errorMessage = 'Shipping already assigned manually';
        logEntry.shippingMethodSelected = quoteDetails.shippingMethod;
        logEntry.shippingCost = quoteDetails.shippingCost;
        await this.storage.createB2bAutomationLog(logEntry as InsertB2bAutomationLog);
        console.log(`B2B automation skipped - quote ${quotePayload.bcQuoteId} already has shipping: ${quoteDetails.shippingMethod}`);
        return;
      }

      // Step 4: Get available shipping rates
      console.log(`🚀 Getting shipping rates for quote ${quotePayload.bcQuoteId}`);
      const shippingRates = await this.getShippingRates(quotePayload.id);
      
      if (!shippingRates || shippingRates.length === 0) {
        // No shipping rates available - send notification
        await this.sendManualInterventionNotification(quotePayload, 'No shipping rates available');
        logEntry.status = 'manual_required';
        logEntry.errorMessage = 'No shipping rates available';
        logEntry.notificationSent = true;
        await this.storage.createB2bAutomationLog(logEntry as InsertB2bAutomationLog);
        return;
      }

      // Step 4: Filter and select shipping method
      const selectedMethod = await this.selectShippingMethod(shippingRates, settings);
      
      if (!selectedMethod) {
        // No suitable shipping method - send notification
        await this.sendManualInterventionNotification(quotePayload, 'No suitable shipping method found after filtering');
        logEntry.status = 'manual_required';
        logEntry.errorMessage = 'No suitable shipping method after filtering';
        logEntry.notificationSent = true;
        await this.storage.createB2bAutomationLog(logEntry as InsertB2bAutomationLog);
        return;
      }

      console.log(`✅ Selected shipping method: ${selectedMethod.name} - $${selectedMethod.cost}`);
      
      // Step 5: Apply shipping rate using the dedicated endpoint
      await this.applyShippingRate(quotePayload.id, selectedMethod);
      
      // Step 6: Update quote status to 'sent'
      await this.updateQuote(quotePayload.id, {
        status: 'sent',
        notes: 'Auto-processed. Please email quotes@superpharmacyplus.com.au should you require a different shipping method, or select at the checkout',
      });
      
      // Step 7: Send quote email if enabled
      // Extract customer email from quote details
      const customerEmail = quoteDetails?.contactInfo?.email || quotePayload.customerEmail;
      
      let emailResult: { success: boolean; error?: string; sentAt?: Date } = { 
        success: false, 
        error: 'Email sending disabled' 
      };
      if (settings.autoEmailEnabled && customerEmail) {
        emailResult = await this.sendQuoteEmail(quotePayload.id, customerEmail);
      } else if (settings.autoEmailEnabled && !customerEmail) {
        emailResult = {
          success: false,
          error: 'No customer email found in quote details'
        };
      }
      
      // Success - log the result with email tracking
      logEntry.status = 'success';
      logEntry.shippingMethodSelected = selectedMethod.name;
      logEntry.shippingCost = selectedMethod.cost.toString();
      logEntry.processingTimeMs = Date.now() - startTime;
      logEntry.emailSent = emailResult.success;
      logEntry.emailSentAt = emailResult.sentAt;
      logEntry.emailError = emailResult.error;
      logEntry.recipientEmail = customerEmail;
      await this.storage.createB2bAutomationLog(logEntry as InsertB2bAutomationLog);
      
      console.log(`✅ Successfully auto-processed quote ${quotePayload.bcQuoteId}`);
      
    } catch (error: any) {
      console.error('Error processing quote automation:', error);
      
      // Send failure notification
      await this.sendManualInterventionNotification(quotePayload, error.message);
      
      // Log the failure
      logEntry.status = 'failed';
      logEntry.errorMessage = error.message;
      logEntry.errorDetails = error.stack ? { stack: error.stack } : {};
      logEntry.notificationSent = true;
      logEntry.processingTimeMs = Date.now() - startTime;
      await this.storage.createB2bAutomationLog(logEntry as InsertB2bAutomationLog);
      
      throw error;
    }
  }

  /**
   * Get quote details from BigCommerce B2B API
   */
  private async getQuoteDetails(quoteId: string): Promise<any> {
    try {
      const response = await fetch(
        `https://api-b2b.bigcommerce.com/api/v3/io/rfq/${quoteId}`,
        {
          method: 'GET',
          headers: {
            'X-Auth-Token': this.b2bAccessToken,
            'X-Store-Hash': this.storeHash,
            'Accept': 'application/json',
            'Content-Type': 'application/json',
          },
        }
      );

      if (!response.ok) {
        console.error(`Failed to get quote details: ${response.status}`);
        return null;
      }

      const data = await response.json();
      return data.data || null;
    } catch (error) {
      console.error('Error fetching quote details:', error);
      return null;
    }
  }

  /**
   * Get available shipping rates for a quote
   */
  private async getShippingRates(quoteId: string): Promise<ShippingRate[]> {
    try {
      const response = await fetch(
        `https://api-b2b.bigcommerce.com/api/v3/io/rfq/${quoteId}/shipping-rates`,
        {
          method: 'GET',
          headers: {
            'X-Auth-Token': this.b2bAccessToken,
            'X-Store-Hash': this.storeHash,
            'Accept': 'application/json',
            'Content-Type': 'application/json',
          },
        }
      );

      if (!response.ok) {
        const error = await response.text();
        console.error('Failed to get shipping rates:', error);
        throw new Error(`Failed to get shipping rates: ${response.status}`);
      }

      const data = await response.json();
      
      console.log('🔍 Raw shipping rates response:', JSON.stringify(data.data?.[0], null, 2));
      
      // Format shipping rates
      const rates: ShippingRate[] = data.data?.map((rate: any) => ({
        id: rate.shippingMethodId || rate.id || rate.shipping_option_id,
        name: rate.description || rate.name || rate.display_name,
        cost: parseFloat(rate.cost || rate.rate || 0),
        carrier: rate.carrier,
        estimatedDays: rate.estimated_days,
        type: rate.type || rate.method_type,
      })) || [];
      
      return rates;
    } catch (error) {
      console.error('Error fetching shipping rates:', error);
      throw error;
    }
  }

  /**
   * Select the best shipping method based on settings
   */
  private async selectShippingMethod(
    rates: ShippingRate[], 
    settings: B2bAutomationSettings
  ): Promise<ShippingRate | null> {
    // Filter out excluded methods
    let filteredRates = rates.filter(rate => {
      if (!rate.name) return true; // Keep rates with no name (can't filter them out)
      const methodName = rate.name.toLowerCase();
      const excludedMethods = settings.excludedMethods || ['click_and_collect'];
      
      return !excludedMethods.some(excluded => 
        methodName.includes(excluded.toLowerCase())
      );
    });

    if (filteredRates.length === 0) {
      return null;
    }

    // Apply max shipping cost limit if set
    if (settings.maxShippingCost) {
      const maxCost = parseFloat(settings.maxShippingCost);
      filteredRates = filteredRates.filter(rate => rate.cost <= maxCost);
    }

    if (filteredRates.length === 0) {
      return null;
    }

    // Select based on rule type
    let selectedRate: ShippingRate | null = null;
    
    switch (settings.shippingRuleType) {
      case 'cheapest':
        // Sort by cost and select cheapest
        filteredRates.sort((a, b) => a.cost - b.cost);
        selectedRate = filteredRates[0];
        break;
        
      case 'fastest':
        // Sort by estimated days (if available) then cost
        filteredRates.sort((a, b) => {
          if (a.estimatedDays && b.estimatedDays) {
            return a.estimatedDays - b.estimatedDays;
          }
          return a.cost - b.cost;
        });
        selectedRate = filteredRates[0];
        break;
        
      case 'preferred_carrier':
        // Try to find a preferred carrier first
        const preferredCarriers = settings.preferredCarriers || [];
        for (const carrier of preferredCarriers) {
          const preferredRate = filteredRates.find(rate => 
            rate.carrier?.toLowerCase().includes(carrier.toLowerCase()) ||
            rate.name.toLowerCase().includes(carrier.toLowerCase())
          );
          if (preferredRate) {
            selectedRate = preferredRate;
            break;
          }
        }
        // Fall back to cheapest if no preferred carrier found
        if (!selectedRate) {
          filteredRates.sort((a, b) => a.cost - b.cost);
          selectedRate = filteredRates[0];
        }
        break;
        
      default:
        // Default to cheapest
        filteredRates.sort((a, b) => a.cost - b.cost);
        selectedRate = filteredRates[0];
        break;
    }
    
    return selectedRate;
  }


  /**
   * Apply the selected shipping rate to the quote using the dedicated endpoint
   */
  private async applyShippingRate(quoteId: string, shippingRate: ShippingRate): Promise<void> {
    try {
      const payload = {
        shippingMethodId: shippingRate.id,
        cost: shippingRate.cost,
      };
      
      console.log(`📤 Applying shipping to quote ${quoteId}:`, JSON.stringify(payload));
      
      const response = await fetch(
        `https://api-b2b.bigcommerce.com/api/v3/io/rfq/${quoteId}/shipping-rate`,
        {
          method: 'PUT',
          headers: {
            'X-Auth-Token': this.b2bAccessToken,
            'X-Store-Hash': this.storeHash,
            'Accept': 'application/json',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        }
      );

      if (!response.ok) {
        const error = await response.text();
        console.error('Failed to apply shipping rate:', error);
        throw new Error(`Failed to apply shipping rate: ${response.status}`);
      }

      console.log(`✅ Applied shipping rate for quote ${quoteId}`);
    } catch (error) {
      console.error('Error applying shipping rate:', error);
      throw error;
    }
  }

  /**
   * Update the quote with new data
   */
  private async updateQuote(quoteId: string, updates: any): Promise<void> {
    try {
      // Calculate expiry date (30 days from now)
      const expiryDate = new Date();
      expiryDate.setDate(expiryDate.getDate() + 30);
      
      const payload = {
        ...updates,
        expiry_date: expiryDate.toISOString(),
        userEmail: 'quotes@superpharmacyplus.com.au', // Set sales rep for all auto-processed quotes
      };
      
      console.log(`📤 Updating quote ${quoteId} with:`, JSON.stringify(payload, null, 2));
      
      const response = await fetch(
        `https://api-b2b.bigcommerce.com/api/v3/io/rfq/${quoteId}`,
        {
          method: 'PUT',
          headers: {
            'X-Auth-Token': this.b2bAccessToken,
            'X-Store-Hash': this.storeHash,
            'Accept': 'application/json',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        }
      );

      if (!response.ok) {
        const error = await response.text();
        console.error('Failed to update quote:', error);
        throw new Error(`Failed to update quote: ${response.status}`);
      }

      console.log(`✅ Updated quote ${quoteId}`);
    } catch (error) {
      console.error('Error updating quote:', error);
      throw error;
    }
  }

  /**
   * Send the quote email to the customer
   */
  private async sendQuoteEmail(quoteId: string, customerEmail: string): Promise<{
    success: boolean;
    error?: string;
    sentAt?: Date;
  }> {
    try {
      // Use the correct BigCommerce B2B email endpoint and payload format
      const requestBody = {
        quoteId: quoteId,
        email: customerEmail,
        withAttach: false,
        emailTemplate: 'Database with checkout button',
        emailLang: 'en'
      };

      console.log(`📧 Sending quote email to ${customerEmail}:`, requestBody);

      const response = await fetch(
        `https://api-b2b.bigcommerce.com/api/v3/io/rfq/emails`,
        {
          method: 'POST',
          headers: {
            'X-Auth-Token': this.b2bAccessToken,
            'X-Store-Hash': this.storeHash,
            'Accept': 'application/json',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(requestBody),
        }
      );

      if (!response.ok) {
        const error = await response.text();
        console.error('Failed to send quote email:', error);
        console.warn(`Warning: Failed to send quote email: ${response.status}`);
        return {
          success: false,
          error: `Failed to send email: ${response.status} - ${error}`
        };
      } else {
        const data = await response.json();
        console.log(`✅ Sent quote email to ${customerEmail}:`, data);
        return {
          success: true,
          sentAt: new Date()
        };
      }
    } catch (error: any) {
      console.error('Error sending quote email:', error);
      return {
        success: false,
        error: error.message || 'Unknown error sending email'
      };
    }
  }

  /**
   * Send notification email for manual intervention required
   * Only sends email once - checks if notification was already sent for this quote
   */
  private async sendManualInterventionNotification(
    quotePayload: QuotePayload, 
    reason: string
  ): Promise<void> {
    try {
      // Check if we've already sent a manual intervention notification for this quote
      const existingLogs = await this.storage.getB2bAutomationLogsByQuoteId(quotePayload.id);
      const alreadyNotified = existingLogs?.some(log => 
        (log.status === 'manual_required' || log.status === 'failed') && log.notificationSent === true
      );
      
      if (alreadyNotified) {
        console.log(`⏭️ Manual intervention notification already sent for quote ${quotePayload.bcQuoteId || quotePayload.id}, skipping duplicate email`);
        return;
      }
      
      const settings = await this.storage.getB2bAutomationSettings();
      const notificationEmail = settings?.notificationEmail || 'quotes@superpharmacyplus.com.au';
      
      // Fetch full quote details from BigCommerce API to get accurate data
      let quoteDetails = quotePayload;
      try {
        const response = await fetch(
          `https://api.bigcommerce.com/stores/${this.storeHash}/v3/quotes/${quotePayload.id}`,
          {
            headers: {
              'X-Auth-Token': this.b2bAccessToken,
              'Content-Type': 'application/json',
              'Accept': 'application/json'
            }
          }
        );
        
        if (response.ok) {
          const data = await response.json();
          quoteDetails = {
            ...quotePayload,
            bcQuoteId: data.data?.custom_id || quotePayload.bcQuoteId,
            customerName: data.data?.customer?.name || quotePayload.customerName,
            customerEmail: data.data?.customer?.email || quotePayload.customerEmail,
            totalAmount: data.data?.grand_total?.value || quotePayload.totalAmount
          };
        }
      } catch (error) {
        console.error('Failed to fetch full quote details, using payload data:', error);
      }
      
      const emailContent = `
        <h2>Manual Intervention Required for B2B Quote</h2>
        <p>A B2B quote requires manual shipping method selection.</p>
        
        <h3>Quote Details:</h3>
        <ul>
          <li><strong>Quote ID:</strong> ${quoteDetails.bcQuoteId || quoteDetails.id}</li>
          <li><strong>Customer:</strong> ${quoteDetails.customerName || 'Unknown'}</li>
          <li><strong>Email:</strong> ${quoteDetails.customerEmail || 'N/A'}</li>
          <li><strong>Total Amount:</strong> $${quoteDetails.totalAmount ? Number(quoteDetails.totalAmount).toFixed(2) : 'N/A'}</li>
        </ul>
        
        <h3>Reason:</h3>
        <p>${reason}</p>
        
        <p>Please log into BigCommerce B2B Admin to manually select a shipping method and process this quote.</p>
        <p><strong>Note:</strong> This is a one-time notification. You will not receive additional emails for this quote.</p>
      `;
      
      await sendEmail({
        to: notificationEmail,
        subject: `Manual Shipping Required - Quote ${quoteDetails.bcQuoteId || quoteDetails.id}`,
        html: emailContent,
      });
      
      console.log(`📧 Sent manual intervention notification to ${notificationEmail}`);
    } catch (error) {
      console.error('Failed to send manual intervention notification:', error);
      // Don't throw - notification failure shouldn't fail logging
    }
  }
}