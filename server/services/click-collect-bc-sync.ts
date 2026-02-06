import { storage } from '../storage';

interface BCShippingAddress {
  id: number;
  order_id: number;
  shipping_method?: string;
}

interface BCOrderProduct {
  id: number;
  order_id: number;
  product_id: number;
  quantity: number;
  name: string;
}

class ClickCollectBCSync {
  private getCredentials() {
    const STORE_HASH = process.env.BIGCOMMERCE_STORE_HASH || process.env.BC_STORE_HASH || '';
    const ACCESS_TOKEN = process.env.BIGCOMMERCE_ACCESS_TOKEN || process.env.BC_ACCESS_TOKEN || '';
    return { STORE_HASH, ACCESS_TOKEN };
  }

  private getHeaders(accessToken: string) {
    return {
      'X-Auth-Token': accessToken,
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    };
  }

  async createShipmentForOrder(bigcommerceOrderId: string): Promise<{ success: boolean; message: string; shipmentId?: number }> {
    const rule = await storage.getClickCollectAutomationRule('oscar_to_bc_shipment');
    if (!rule?.enabled) {
      return { success: false, message: 'OSCAR → BigCommerce shipment sync rule is disabled' };
    }

    const { STORE_HASH, ACCESS_TOKEN } = this.getCredentials();
    if (!STORE_HASH || !ACCESS_TOKEN) {
      return { success: false, message: 'BigCommerce credentials not configured' };
    }

    try {
      const shippingAddresses = await this.getShippingAddresses(STORE_HASH, ACCESS_TOKEN, bigcommerceOrderId);
      if (!shippingAddresses || shippingAddresses.length === 0) {
        return { success: false, message: `No shipping addresses found for order ${bigcommerceOrderId}` };
      }

      const orderProducts = await this.getOrderProducts(STORE_HASH, ACCESS_TOKEN, bigcommerceOrderId);
      if (!orderProducts || orderProducts.length === 0) {
        return { success: false, message: `No products found for order ${bigcommerceOrderId}` };
      }

      const orderAddressId = shippingAddresses[0].id;
      const items = orderProducts.map(p => ({
        order_product_id: p.id,
        quantity: p.quantity,
      }));

      const config = rule.config as Record<string, any> || {};
      const shippingCarrier = config.shipping_carrier || 'click_collect';
      const shippingMethod = config.shipping_method || 'Click & Collect';

      const shipmentPayload = {
        order_address_id: orderAddressId,
        shipping_provider: shippingCarrier,
        shipping_method: shippingMethod,
        tracking_number: `CC-${bigcommerceOrderId}`,
        comments: 'Click & Collect - Ready for customer pickup',
        items,
      };

      const url = `https://api.bigcommerce.com/stores/${STORE_HASH}/v2/orders/${bigcommerceOrderId}/shipments`;
      const response = await fetch(url, {
        method: 'POST',
        headers: this.getHeaders(ACCESS_TOKEN),
        body: JSON.stringify(shipmentPayload),
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error(`❌ BigCommerce shipment creation failed for order ${bigcommerceOrderId}: ${response.status} ${errorText}`);
        return { success: false, message: `BigCommerce API error: ${response.status} - ${errorText}` };
      }

      const shipment = await response.json();
      console.log(`✅ Created BigCommerce shipment ${shipment.id} for Click & Collect order ${bigcommerceOrderId}`);

      return { success: true, message: `Shipment created successfully`, shipmentId: shipment.id };
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      console.error(`❌ Error creating shipment for order ${bigcommerceOrderId}:`, error);
      return { success: false, message: `Failed to create shipment: ${errorMsg}` };
    }
  }

  async checkAndSyncBCStatusToOscar(bigcommerceOrderId: string, bcStatus: string, ccOrderId: number, currentOscarStatus: string): Promise<{ synced: boolean; message: string }> {
    const rule = await storage.getClickCollectAutomationRule('bc_to_oscar_status');
    if (!rule?.enabled) {
      return { synced: false, message: 'BigCommerce → OSCAR status sync rule is disabled' };
    }

    const shippedStatuses = ['Shipped', 'Partially Shipped'];
    const eligibleOscarStatuses = ['order_confirmed', 'pending_dispatch'];

    if (shippedStatuses.includes(bcStatus) && eligibleOscarStatuses.includes(currentOscarStatus)) {
      await storage.updateClickCollectOrder(ccOrderId, {
        status: 'ready_for_collection',
        readyForCollectionAt: new Date(),
      });

      await storage.createClickCollectActivity({
        orderId: ccOrderId,
        action: 'status_updated',
        performedByEmail: 'system (BC sync)',
        details: {
          previousStatus: currentOscarStatus,
          newStatus: 'ready_for_collection',
          noteContent: `Automatically synced from BigCommerce status: ${bcStatus}`,
        },
      });

      console.log(`🔄 Synced BC order ${bigcommerceOrderId} status "${bcStatus}" → OSCAR "ready_for_collection"`);

      try {
        const { clickCollectSMSService } = await import('./click-collect-sms');
        const updatedOrder = await storage.getClickCollectOrder(ccOrderId);
        if (updatedOrder) {
          const templates = await storage.getClickCollectSmsTemplates();
          const immediateTemplate = templates.find(t =>
            t.triggerStatus === 'ready_for_collection' &&
            t.delayAmount === 0 &&
            t.isActive
          );
          if (immediateTemplate && updatedOrder.customerPhone) {
            console.log(`📤 Sending immediate "Ready for Collection" SMS for auto-synced order ${bigcommerceOrderId}`);
            await clickCollectSMSService.sendOrderReminder(updatedOrder as any, immediateTemplate);
          }
        }
      } catch (error) {
        console.error(`❌ Error sending SMS after BC sync for order ${bigcommerceOrderId}:`, error);
      }

      return { synced: true, message: `Order ${bigcommerceOrderId} status synced to ready_for_collection` };
    }

    return { synced: false, message: 'No sync needed - conditions not met' };
  }

  private async getShippingAddresses(storeHash: string, accessToken: string, orderId: string): Promise<BCShippingAddress[]> {
    const url = `https://api.bigcommerce.com/stores/${storeHash}/v2/orders/${orderId}/shipping_addresses`;
    const response = await fetch(url, {
      headers: this.getHeaders(accessToken),
    });
    if (!response.ok) {
      throw new Error(`Failed to fetch shipping addresses: ${response.status}`);
    }
    return response.json();
  }

  private async getOrderProducts(storeHash: string, accessToken: string, orderId: string): Promise<BCOrderProduct[]> {
    const url = `https://api.bigcommerce.com/stores/${storeHash}/v2/orders/${orderId}/products`;
    const response = await fetch(url, {
      headers: this.getHeaders(accessToken),
    });
    if (!response.ok) {
      throw new Error(`Failed to fetch order products: ${response.status}`);
    }
    return response.json();
  }
}

export const clickCollectBCSync = new ClickCollectBCSync();
