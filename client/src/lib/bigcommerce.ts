export interface BigCommerceConfig {
  storeHash: string;
  accessToken: string;
}

export class BigCommerceClient {
  private config: BigCommerceConfig;

  constructor(config: BigCommerceConfig) {
    this.config = config;
  }

  private getHeaders() {
    return {
      'X-Auth-Token': this.config.accessToken,
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    };
  }

  async getOrder(orderId: string) {
    const response = await fetch(
      `https://api.bigcommerce.com/stores/${this.config.storeHash}/v2/orders/${orderId}`,
      {
        headers: this.getHeaders()
      }
    );

    if (!response.ok) {
      throw new Error(`BigCommerce API error: ${response.status}`);
    }

    return response.json();
  }

  async getOrderProducts(orderId: string) {
    const response = await fetch(
      `https://api.bigcommerce.com/stores/${this.config.storeHash}/v2/orders/${orderId}/products`,
      {
        headers: this.getHeaders()
      }
    );

    if (!response.ok) {
      throw new Error(`BigCommerce API error: ${response.status}`);
    }

    return response.json();
  }
}

export function createBigCommerceClient(): BigCommerceClient | null {
  const storeHash = import.meta.env.VITE_BC_STORE_HASH;
  const accessToken = import.meta.env.VITE_BC_ACCESS_TOKEN;

  if (!storeHash || !accessToken) {
    console.warn('BigCommerce credentials not configured');
    return null;
  }

  return new BigCommerceClient({ storeHash, accessToken });
}
