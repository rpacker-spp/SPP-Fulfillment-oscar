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
    this.storeHash = process.env.BC_STORE_HASH || '';
    // Use dedicated B2B access token for B2B cart operations
    this.accessToken = process.env.BC_B2B_ACCESS_TOKEN || '';
    this.clientId = process.env.BC_CLIENT_ID || '';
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
        throw new Error(`Checkout creation failed: ${response.status} - ${errorText}`);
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
        throw new Error(`Consignment addition failed: ${response.status} - ${errorText}`);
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
}

// B2B Custom Shipping Methods Service
export class B2BShippingService {
  private b2bApiToken: string;

  constructor() {
    this.b2bApiToken = process.env.BC_B2B_API_TOKEN || '';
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
      
      // === CUSTOM SHIPPING DEBUG PROTOCOL ===
      console.log('=== CUSTOM SHIPPING DEBUG ===');
      console.log('URL:', endpoint);
      console.log('Headers:', JSON.stringify({
        'authToken': this.b2bApiToken ? `${this.b2bApiToken.substring(0, 10)}...` : 'NOT SET',
        'Accept': 'application/json',
        'Content-Type': 'application/json'
      }, null, 2));
      console.log('Request time:', new Date().toISOString());
      console.log('Full token length:', this.b2bApiToken?.length || 0);
      console.log('Store hash from env:', process.env.BIGCOMMERCE_STORE_HASH);
      
      const headers = {
        'authToken': this.b2bApiToken,
        'Accept': 'application/json',
        'Content-Type': 'application/json'
      };
      
      const response = await fetch(endpoint, {
        method: 'GET',
        headers: headers
      });
      
      // Debug response
      console.log('Response status:', response.status);
      console.log('Response headers:', JSON.stringify(Object.fromEntries(response.headers.entries()), null, 2));

      if (response.ok) {
        const responseText = await response.text();
        console.log('Response body (raw text):', responseText);
        console.log('Response length:', responseText.length);
        
        let data;
        try {
          data = JSON.parse(responseText);
        } catch (e) {
          console.error('Failed to parse response as JSON:', e);
          return [];
        }
        
        console.log('Parsed Response:', JSON.stringify(data, null, 2));
        
        // Extract custom shipping methods from response - Debug each extraction step
        console.log('Extraction debug:');
        console.log('- data.data?.list:', data.data?.list);
        console.log('- data.data:', data.data);
        console.log('- data.list:', data.list);
        console.log('- data (root):', Array.isArray(data) ? data : 'Not array');
        
        const methods = data.data?.list || data.data || data.list || data || [];
        console.log('Final extracted methods:', JSON.stringify(methods, null, 2));
        console.log('Methods count:', Array.isArray(methods) ? methods.length : 'Not array');
        
        if (Array.isArray(methods) && methods.length === 0) {
          console.log('🔍 DIAGNOSTIC: Custom shipping methods array is empty');
          console.log('   This usually means:');
          console.log('   1. Custom shipping is not enabled in B2B Settings > Quotes');
          console.log('   2. No custom shipping methods have been configured');
          console.log('   3. Methods exist but are not returned by this API endpoint');
        }
        
        return Array.isArray(methods) ? methods : [];
      } else {
        const errorText = await response.text();
        console.error(`=== B2B Custom Shipping Methods Error ===`);
        console.error('Status:', response.status);
        console.error('Error Response:', errorText);
        console.error('Possible issues:');
        console.error('1. Custom shipping not enabled in B2B Settings > Quotes');
        console.error('2. No custom shipping methods configured');
        console.error('3. Invalid API token or insufficient permissions');
        return [];
      }
    } catch (error) {
      console.error('B2B shipping methods error:', error);
      return [];
    }
  }
}