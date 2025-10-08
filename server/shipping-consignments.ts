// BigCommerce Consignments API implementation for accurate shipping calculations
// Based on: https://developer.bigcommerce.com/docs/storefront/cart-checkout/guide/consignments

import { Request, Response } from 'express';

interface ConsignmentAddress {
  first_name: string;
  last_name: string;
  email: string;
  company?: string;
  address1: string;
  address2?: string;
  city: string;
  state_or_province: string;
  state_or_province_code?: string;
  country_code: string;
  postal_code: string;
  phone?: string;
}

interface LineItem {
  item_id: string;
  quantity: number;
}

interface CreateConsignmentRequest {
  shipping_address: ConsignmentAddress;
  line_items: LineItem[];
}

export class ShippingConsignmentsService {
  private storeHash: string;
  private accessToken: string;
  private clientId: string;

  constructor() {
    this.storeHash = process.env.BIGCOMMERCE_STORE_HASH || process.env.BC_STORE_HASH || '';
    // Use B2B V3 access token - it's unified and works for both Store API and B2B API endpoints
    // Fallback to regular Store API token if B2B token not available
    this.accessToken = process.env.BIGCOMMERCE_V3_B2B_ACCESS_TOKEN || process.env.BIGCOMMERCE_ACCESS_TOKEN || process.env.BC_ACCESS_TOKEN || '';
    this.clientId = process.env.BIGCOMMERCE_CLIENT_ID || process.env.BC_CLIENT_ID || '';
  }

  private getHeaders() {
    return {
      'X-Auth-Client': this.clientId,
      'X-Auth-Token': this.accessToken,
      'Accept': 'application/json',
      'Content-Type': 'application/json'
    };
  }

  // Step 1: Create checkout from cart
  async createCheckout(cartId: string): Promise<string | null> {
    try {
      const response = await fetch(
        `https://api.bigcommerce.com/stores/${this.storeHash}/v3/checkouts`,
        {
          method: 'POST',
          headers: this.getHeaders(),
          body: JSON.stringify({ cart_id: cartId })
        }
      );

      if (!response.ok) {
        const errorText = await response.text();
        console.error('🚨 CHECKOUT CREATION FAILED:');
        console.error('- Endpoint:', `https://api.bigcommerce.com/stores/${this.storeHash}/v3/checkouts`);
        console.error('- Status:', response.status, response.statusText);
        console.error('- Error Response:', errorText);
        console.error('- Cart ID used:', cartId);
        console.error('- Auth Token Present:', !!this.accessToken);
        
        // Map checkout creation errors to user-friendly messages
        const userFriendlyError = this.mapCheckoutError(response.status, errorText, cartId);
        throw new Error(userFriendlyError);
      }

      const data = await response.json();
      return data.data.id; // checkout ID
    } catch (error) {
      console.error('🚨 CHECKOUT CREATION EXCEPTION:');
      console.error('- Error Type:', error instanceof Error ? error.constructor.name : typeof error);
      console.error('- Error Message:', error instanceof Error ? error.message : error);
      console.error('- Cart ID:', cartId);
      console.error('- Store Hash:', this.storeHash);
      throw error; // Re-throw to surface to caller
    }
  }

  // Step 2: Add consignment to checkout
  async addConsignment(checkoutId: string, consignmentData: CreateConsignmentRequest): Promise<any> {
    try {
      const response = await fetch(
        `https://api.bigcommerce.com/stores/${this.storeHash}/v3/checkouts/${checkoutId}/consignments?include=consignments.available_shipping_options`,
        {
          method: 'POST',
          headers: this.getHeaders(),
          body: JSON.stringify([consignmentData])
        }
      );

      if (!response.ok) {
        const errorText = await response.text();
        console.error('🚨 CONSIGNMENT ADDITION FAILED:');
        console.error('- Endpoint:', `https://api.bigcommerce.com/stores/${this.storeHash}/v3/checkouts/${checkoutId}/consignments`);
        console.error('- Status:', response.status, response.statusText);
        console.error('- Error Response:', errorText);
        console.error('- Checkout ID:', checkoutId);
        console.error('- Consignment Data:', JSON.stringify(consignmentData, null, 2));
        
        // Map BigCommerce API errors to user-friendly messages
        const userFriendlyError = this.mapShippingError(response.status, errorText, consignmentData);
        throw new Error(userFriendlyError);
      }

      const data = await response.json();
      return data.data;
    } catch (error) {
      console.error('Error adding consignment:', error);
      return null;
    }
  }

  // Step 3: Get available shipping options for consignment
  async getShippingOptions(checkoutId: string, consignmentId: string): Promise<any[]> {
    try {
      const response = await fetch(
        `https://api.bigcommerce.com/stores/${this.storeHash}/v3/checkouts/${checkoutId}/consignments/${consignmentId}/shipping-options`,
        {
          headers: this.getHeaders()
        }
      );

      if (!response.ok) {
        console.error('Failed to get shipping options:', response.status);
        return [];
      }

      const data = await response.json();
      return data.data || [];
    } catch (error) {
      console.error('Error getting shipping options:', error);
      return [];
    }
  }

  // Main method to get shipping quotes
  async calculateShippingQuotes(cartId: string, shippingAddress: ConsignmentAddress, lineItems: LineItem[]): Promise<any[]> {
    console.log('=== Consignments Shipping Calculation ===');
    console.log('Cart ID:', cartId);
    console.log('Address:', shippingAddress.city, shippingAddress.state_or_province);
    console.log('Items:', lineItems.length);

    // Step 1: Create checkout
    const checkoutId = await this.createCheckout(cartId);
    if (!checkoutId) {
      console.error('Failed to create checkout');
      return [];
    }
    console.log('Checkout created:', checkoutId);

    // Step 2: Add consignment with shipping address and items
    const consignmentData: CreateConsignmentRequest = {
      shipping_address: shippingAddress,
      line_items: lineItems
    };

    const checkoutData = await this.addConsignment(checkoutId, consignmentData);
    if (!checkoutData || !checkoutData.consignments || checkoutData.consignments.length === 0) {
      console.error('Failed to add consignment');
      return [];
    }

    const consignment = checkoutData.consignments[0];
    console.log('Consignment created:', consignment.id);

    // The available_shipping_options should already be included in the response
    const shippingOptions = consignment.available_shipping_options || [];
    
    // If not included, fetch them separately
    if (shippingOptions.length === 0) {
      console.log('Fetching shipping options separately...');
      const options = await this.getShippingOptions(checkoutId, consignment.id);
      return options;
    }

    console.log(`Found ${shippingOptions.length} shipping options`);
    return shippingOptions;
  }

  // Clean up checkout (optional, for better resource management)
  async deleteCheckout(checkoutId: string): Promise<void> {
    try {
      await fetch(
        `https://api.bigcommerce.com/stores/${this.storeHash}/v3/checkouts/${checkoutId}`,
        {
          method: 'DELETE',
          headers: this.getHeaders()
        }
      );
    } catch (error) {
      console.log('Checkout cleanup failed (non-critical):', error);
    }
  }

  // Map checkout creation errors to user-friendly messages
  private mapCheckoutError(status: number, errorText: string, cartId: string): string {
    if (status === 404) {
      return `Cart not found: The cart (ID: ${cartId}) may have expired or been deleted. Please refresh the page and try creating a new quote.`;
    }
    
    if (status === 401 || status === 403) {
      return `Authentication error: Unable to access BigCommerce checkout system. Please contact support if this error persists.`;
    }
    
    if (status === 422) {
      if (errorText.toLowerCase().includes('product')) {
        return `Product validation failed: One or more products in your quote are no longer available or have invalid pricing. Please review your products and try again.`;
      }
      return `Cart validation failed: There's an issue with the quote data. Please check that all products have valid pricing and quantities.`;
    }
    
    if (status === 400) {
      return `Invalid request: The quote data format is incorrect. Please refresh the page and try again.`;
    }
    
    if (status >= 500) {
      return `BigCommerce service error: The checkout system is temporarily unavailable. Please try again in a few minutes.`;
    }
    
    return `Checkout creation failed: Unable to prepare quote for shipping calculation. Please try again or contact support.`;
  }

  // Map shipping consignment errors to user-friendly messages with specific field guidance
  private mapShippingError(status: number, errorText: string, consignmentData: any): string {
    const address = consignmentData.shipping_address;
    
    if (status === 422) {
      const errorLower = errorText.toLowerCase();
      
      // Address field validation errors
      if (errorLower.includes('address') || errorLower.includes('street')) {
        const missingFields = [];
        if (!address?.address1) missingFields.push('street address');
        if (!address?.city) missingFields.push('city');
        if (!address?.state_or_province) missingFields.push('state/province');
        if (!address?.postal_code) missingFields.push('postal code');
        if (!address?.country_code) missingFields.push('country');
        
        if (missingFields.length > 0) {
          return `Shipping address incomplete: Please fill in the following required fields: ${missingFields.join(', ')}. Make sure all address fields are properly completed.`;
        }
        return `Shipping address format error: Please check that the address format is correct and try again.`;
      }
      
      // Contact information errors
      if (errorLower.includes('name') || errorLower.includes('email')) {
        const missingContact = [];
        if (!address?.first_name) missingContact.push('first name');
        if (!address?.last_name) missingContact.push('last name');
        if (!address?.email) missingContact.push('email address');
        
        if (missingContact.length > 0) {
          return `Contact information missing: Please provide ${missingContact.join(', ')} for shipping calculation.`;
        }
      }
      
      // Postal code specific errors
      if (errorLower.includes('postal') || errorLower.includes('zip')) {
        return `Invalid postal code: Please check that the postal code "${address?.postal_code}" is valid for ${address?.country_code || 'the selected country'}.`;
      }
      
      // Country/region errors
      if (errorLower.includes('country') || errorLower.includes('region')) {
        return `Invalid location: The combination of city "${address?.city}", state "${address?.state_or_province}", and country "${address?.country_code}" is not recognized. Please verify the address details.`;
      }
      
      // Line items errors
      if (errorLower.includes('item') || errorLower.includes('product')) {
        return `Product shipping error: One or more products cannot be shipped to the specified address. Please check product availability for your location.`;
      }
      
      return `Address validation failed: Please review all shipping address fields and ensure they are complete and accurate.`;
    }
    
    if (status === 404) {
      return `Checkout session expired: Please refresh the page and create a new quote to calculate shipping rates.`;
    }
    
    if (status === 400) {
      return `Invalid shipping data: There's an issue with the address or product information. Please check all fields and try again.`;
    }
    
    if (status === 401 || status === 403) {
      return `Permission error: Unable to access shipping calculation service. Please contact support if this error persists.`;
    }
    
    if (status >= 500) {
      return `Shipping service unavailable: The shipping calculation system is temporarily down. Please try again in a few minutes or use custom shipping.`;
    }
    
    return `Shipping calculation failed: Unable to calculate shipping rates for the provided address. Please verify the address is complete and try again.`;
  }
}

// B2B Custom Shipping Methods Service
export class B2BShippingService {
  private b2bApiToken: string;

  constructor() {
    // Use consistent environment variable with other B2B endpoints
    this.b2bApiToken = process.env.BIGCOMMERCE_V3_B2B_ACCESS_TOKEN || process.env.BC_B2B_API_TOKEN || '';
  }

  async getCustomShippingMethods(): Promise<any[]> {
    if (!this.b2bApiToken) {
      console.log('B2B API token not configured');
      return [];
    }

    try {
      // B2B Edition API: Get all CUSTOM shipping methods
      // GET https://api-b2b.bigcommerce.com/api/v3/io/rfq/custom/shipping-methods
      const endpoint = 'https://api-b2b.bigcommerce.com/api/v3/io/rfq/custom/shipping-methods';
      
      console.log('=== B2B Custom Shipping Methods Request ===');
      console.log('Fetching B2B custom shipping methods from:', endpoint);
      console.log('Auth Token Present:', !!this.b2bApiToken);
      console.log('Auth Token Length:', this.b2bApiToken?.length);
      
      const headers = {
        'authToken': this.b2bApiToken,
        'Accept': 'application/json',
        'Content-Type': 'application/json'
      };
      
      const response = await fetch(endpoint, {
        method: 'GET',
        headers: headers
      });
      
      console.log('Response Status:', response.status);
      console.log('Response OK:', response.ok);
      
      if (response.ok) {
        const responseText = await response.text();
        console.log('Response Length:', responseText.length);
        console.log('Raw Response:', responseText);
        
        let data;
        try {
          data = JSON.parse(responseText);
          console.log('Parsed Response:', JSON.stringify(data, null, 2));
        } catch (e) {
          console.error('Failed to parse response as JSON:', e);
          return [];
        }
        
        // Extract custom shipping methods from response
        const methods = data.data?.list || data.data || data.list || data || [];
        console.log('Extracted Methods Count:', Array.isArray(methods) ? methods.length : 'Not an array');
        console.log('Extracted Methods:', JSON.stringify(methods, null, 2));
        
        return Array.isArray(methods) ? methods : [];
      } else {
        const errorText = await response.text();
        console.error('B2B custom shipping methods fetch failed:', response.status);
        console.error('Error Response:', errorText);
        return [];
      }
    } catch (error) {
      console.error('B2B shipping methods error:', error);
      return [];
    }
  }
}