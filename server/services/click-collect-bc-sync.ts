import { storage } from '../storage';

const BC_STATUS_SHIPPED = 2;

class ClickCollectBCSync {
  private getCredentials() {
    const STORE_HASH = process.env.BIGCOMMERCE_STORE_HASH || process.env.BC_STORE_HASH || '';
    const ACCESS_TOKEN = process.env.BIGCOMMERCE_SHIPPING_ACCESS_TOKEN || process.env.BIGCOMMERCE_ACCESS_TOKEN || process.env.BC_ACCESS_TOKEN || '';
    return { STORE_HASH, ACCESS_TOKEN };
  }

  private getHeaders(accessToken: string) {
    return {
      'X-Auth-Token': accessToken,
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    };
  }

  private async updateBCOrderStatus(storeHash: string, accessToken: string, orderId: string, statusId: number): Promise<{ success: boolean; message: string }> {
    const url = `https://api.bigcommerce.com/stores/${storeHash}/v2/orders/${orderId}`;
    const response = await fetch(url, {
      method: 'PUT',
      headers: this.getHeaders(accessToken),
      body: JSON.stringify({ status_id: statusId }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`❌ BigCommerce status update failed for order ${orderId}: ${response.status} ${errorText}`);
      return { success: false, message: `BigCommerce API error: ${response.status} - ${errorText}` };
    }

    return { success: true, message: `Order ${orderId} status updated to status_id ${statusId}` };
  }

  private async fetchOrderShippingAddresses(storeHash: string, accessToken: string, orderId: string): Promise<any[]> {
    const url = `https://api.bigcommerce.com/stores/${storeHash}/v2/orders/${orderId}/shipping_addresses`;
    const response = await fetch(url, {
      method: 'GET',
      headers: this.getHeaders(accessToken),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Failed to fetch shipping addresses for order ${orderId}: ${response.status} - ${errorText}`);
    }

    return await response.json();
  }

  private async fetchOrderProducts(storeHash: string, accessToken: string, orderId: string): Promise<any[]> {
    const url = `https://api.bigcommerce.com/stores/${storeHash}/v2/orders/${orderId}/products`;
    const response = await fetch(url, {
      method: 'GET',
      headers: this.getHeaders(accessToken),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Failed to fetch products for order ${orderId}: ${response.status} - ${errorText}`);
    }

    return await response.json();
  }

  private async fetchExistingShipments(storeHash: string, accessToken: string, orderId: string): Promise<any[]> {
    const url = `https://api.bigcommerce.com/stores/${storeHash}/v2/orders/${orderId}/shipments`;
    const response = await fetch(url, {
      method: 'GET',
      headers: this.getHeaders(accessToken),
    });

    if (!response.ok) {
      if (response.status === 204) return [];
      const errorText = await response.text();
      throw new Error(`Failed to fetch shipments for order ${orderId}: ${response.status} - ${errorText}`);
    }

    const text = await response.text();
    if (!text || text.trim() === '') return [];
    return JSON.parse(text);
  }

  private async createShipment(storeHash: string, accessToken: string, orderId: string, shipmentData: any): Promise<{ success: boolean; message: string; shipmentId?: number }> {
    const url = `https://api.bigcommerce.com/stores/${storeHash}/v2/orders/${orderId}/shipments`;
    console.log(`📦 Creating shipment for order ${orderId}:`, JSON.stringify(shipmentData, null, 2));

    const response = await fetch(url, {
      method: 'POST',
      headers: this.getHeaders(accessToken),
      body: JSON.stringify(shipmentData),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`❌ Shipment creation failed for order ${orderId}: ${response.status} ${errorText}`);
      return { success: false, message: `BigCommerce shipment API error: ${response.status} - ${errorText}` };
    }

    const result = await response.json();
    console.log(`✅ Shipment created for order ${orderId}: shipment ID ${result.id}`);
    return { success: true, message: `Shipment ${result.id} created for order ${orderId}`, shipmentId: result.id };
  }

  async updateOrderToShipped(bigcommerceOrderId: string): Promise<{ success: boolean; message: string }> {
    const rule = await storage.getClickCollectAutomationRule('oscar_to_bc_shipment');
    if (!rule?.enabled) {
      return { success: false, message: 'OSCAR → BigCommerce status sync rule is disabled' };
    }

    const { STORE_HASH, ACCESS_TOKEN } = this.getCredentials();
    if (!STORE_HASH || !ACCESS_TOKEN) {
      return { success: false, message: 'BigCommerce credentials not configured' };
    }

    try {
      const [existingShipments, orderProducts] = await Promise.all([
        this.fetchExistingShipments(STORE_HASH, ACCESS_TOKEN, bigcommerceOrderId),
        this.fetchOrderProducts(STORE_HASH, ACCESS_TOKEN, bigcommerceOrderId),
      ]);

      if (!orderProducts || orderProducts.length === 0) {
        return { success: false, message: `No products found for order ${bigcommerceOrderId}` };
      }

      const shippableItems = orderProducts
        .map((product: any) => {
          const remaining = product.quantity - (product.quantity_shipped || 0);
          return { order_product_id: product.id, quantity: remaining };
        })
        .filter((item: any) => item.quantity > 0);

      const allFullyShipped = shippableItems.length === 0;

      if (existingShipments.length > 0 && allFullyShipped) {
        console.log(`ℹ️ Order ${bigcommerceOrderId} already fully shipped (${existingShipments.length} shipment(s)) - updating status to Shipped`);
        const statusResult = await this.updateBCOrderStatus(STORE_HASH, ACCESS_TOKEN, bigcommerceOrderId, BC_STATUS_SHIPPED);
        return statusResult;
      }

      if (allFullyShipped) {
        console.log(`ℹ️ Order ${bigcommerceOrderId} has no remaining shippable items - updating status only`);
        const statusResult = await this.updateBCOrderStatus(STORE_HASH, ACCESS_TOKEN, bigcommerceOrderId, BC_STATUS_SHIPPED);
        return statusResult;
      }

      const shippingAddresses = await this.fetchOrderShippingAddresses(STORE_HASH, ACCESS_TOKEN, bigcommerceOrderId);
      if (!shippingAddresses || shippingAddresses.length === 0) {
        return { success: false, message: `No shipping addresses found for order ${bigcommerceOrderId}` };
      }

      const orderAddressId = shippingAddresses[0].id;

      const shipmentData: any = {
        order_address_id: orderAddressId,
        items: shippableItems,
        shipping_method: 'Click_Collect',
        shipping_provider: '',
        tracking_number: 'N/A',
      };

      const shipmentResult = await this.createShipment(STORE_HASH, ACCESS_TOKEN, bigcommerceOrderId, shipmentData);
      if (!shipmentResult.success) {
        return { success: false, message: `Shipment creation failed: ${shipmentResult.message}` };
      }

      const updatedProducts = await this.fetchOrderProducts(STORE_HASH, ACCESS_TOKEN, bigcommerceOrderId);
      const stillUnshipped = updatedProducts.filter((p: any) => (p.quantity - (p.quantity_shipped || 0)) > 0);

      if (stillUnshipped.length > 0) {
        console.warn(`⚠️ Order ${bigcommerceOrderId} still has ${stillUnshipped.length} unshipped item(s) after shipment creation - skipping status update to Shipped`);
        return { success: true, message: `Shipment created (ID: ${shipmentResult.shipmentId}) but order has remaining unshipped items - status not updated` };
      }

      const statusResult = await this.updateBCOrderStatus(STORE_HASH, ACCESS_TOKEN, bigcommerceOrderId, BC_STATUS_SHIPPED);
      if (!statusResult.success) {
        console.warn(`⚠️ Shipment created but status update failed for order ${bigcommerceOrderId}: ${statusResult.message}`);
      }

      console.log(`✅ Click & Collect shipment created and order ${bigcommerceOrderId} updated to Shipped`);
      return { success: true, message: `Shipment created (ID: ${shipmentResult.shipmentId}) and order ${bigcommerceOrderId} marked as Shipped` };
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      console.error(`❌ Error creating shipment for BC order ${bigcommerceOrderId}:`, error);
      return { success: false, message: `Failed to create shipment: ${errorMsg}` };
    }
  }

  private async fetchBCOrderPhone(storeHash: string, accessToken: string, orderId: string): Promise<string> {
    try {
      const [orderRes, shippingRes] = await Promise.all([
        fetch(`https://api.bigcommerce.com/stores/${storeHash}/v2/orders/${orderId}`, {
          headers: this.getHeaders(accessToken),
        }),
        fetch(`https://api.bigcommerce.com/stores/${storeHash}/v2/orders/${orderId}/shipping_addresses`, {
          headers: this.getHeaders(accessToken),
        }),
      ]);

      let shippingPhone = '';
      if (shippingRes.ok) {
        const shippingAddresses = await shippingRes.json();
        shippingPhone = shippingAddresses[0]?.phone || '';
      }

      let billingPhone = '';
      if (orderRes.ok) {
        const orderData = await orderRes.json();
        billingPhone = orderData.billing_address?.phone || '';
      }

      return shippingPhone || billingPhone;
    } catch (error) {
      console.error(`❌ Error fetching BC phone for order ${orderId}:`, error);
      return '';
    }
  }

  async checkAndSyncBCStatusToOscar(bigcommerceOrderId: string, bcStatus: string, ccOrderId: number, currentOscarStatus: string): Promise<{ synced: boolean; message: string }> {
    const shippedStatuses = ['Shipped', 'Partially Shipped'];
    const eligibleForReadyStatuses = ['order_confirmed', 'pending_dispatch'];

    if (shippedStatuses.includes(bcStatus) && eligibleForReadyStatuses.includes(currentOscarStatus)) {
      const rule = await storage.getClickCollectAutomationRule('bc_to_oscar_status');
      if (!rule?.enabled) {
        return { synced: false, message: 'BigCommerce → OSCAR status sync rule is disabled' };
      }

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
        let updatedOrder = await storage.getClickCollectOrder(ccOrderId);
        if (updatedOrder) {
          if (!updatedOrder.customerPhone) {
            const { STORE_HASH, ACCESS_TOKEN } = this.getCredentials();
            if (STORE_HASH && ACCESS_TOKEN) {
              const phone = await this.fetchBCOrderPhone(STORE_HASH, ACCESS_TOKEN, bigcommerceOrderId);
              if (phone) {
                console.log(`📞 Re-fetched phone from BC for order ${bigcommerceOrderId}: ${phone}`);
                await storage.updateClickCollectOrder(ccOrderId, { customerPhone: phone });
                updatedOrder = await storage.getClickCollectOrder(ccOrderId);
              } else {
                console.warn(`⚠️ Order ${bigcommerceOrderId} has no phone in BC billing/shipping address — SMS will be skipped`);
              }
            }
          }

          const templates = await storage.getClickCollectSmsTemplates();
          const immediateTemplate = templates.find((t: any) =>
            t.triggerStatus === 'ready_for_collection' &&
            t.delayAmount === 0 &&
            t.isActive
          );
          if (immediateTemplate && updatedOrder?.customerPhone) {
            console.log(`📤 Sending immediate "Ready for Collection" SMS for auto-synced order ${bigcommerceOrderId}`);
            await clickCollectSMSService.sendOrderReminder(updatedOrder as any, immediateTemplate);
          } else if (!updatedOrder?.customerPhone) {
            console.warn(`⚠️ Skipping immediate SMS for order ${bigcommerceOrderId} — no phone number available`);
          }
        }
      } catch (error) {
        console.error(`❌ Error sending SMS after BC sync for order ${bigcommerceOrderId}:`, error);
      }

      return { synced: true, message: `Order ${bigcommerceOrderId} status synced to ready_for_collection` };
    }

    if (bcStatus === 'Refunded') {
      const refundRule = await storage.getClickCollectAutomationRule('bc_to_oscar_refunded');
      if (!refundRule?.enabled) {
        return { synced: false, message: 'BigCommerce → OSCAR refunded sync rule is disabled' };
      }

      const alreadyTerminal = ['refunded', 'cancelled', 'collected'].includes(currentOscarStatus);
      if (alreadyTerminal) {
        return { synced: false, message: `Order already in terminal status "${currentOscarStatus}" — no sync needed` };
      }

      await storage.updateClickCollectOrder(ccOrderId, { status: 'refunded' });

      await storage.createClickCollectActivity({
        orderId: ccOrderId,
        action: 'status_updated',
        performedByEmail: 'system (BC sync)',
        details: {
          previousStatus: currentOscarStatus,
          newStatus: 'refunded',
          noteContent: 'Automatically synced from BigCommerce: order was Refunded',
        },
      });

      console.log(`🔄 Synced BC order ${bigcommerceOrderId} status "Refunded" → OSCAR "refunded"`);
      return { synced: true, message: `Order ${bigcommerceOrderId} status synced to refunded` };
    }

    return { synced: false, message: 'No sync needed - conditions not met' };
  }

  async forceSyncBCStatusToOscar(bigcommerceOrderId: string, ccOrderId: number): Promise<{ synced: boolean; bcStatus: string; oscarStatusBefore: string; oscarStatusAfter: string; message: string }> {
    const { STORE_HASH, ACCESS_TOKEN } = this.getCredentials();
    if (!STORE_HASH || !ACCESS_TOKEN) {
      return { synced: false, bcStatus: '', oscarStatusBefore: '', oscarStatusAfter: '', message: 'BigCommerce credentials not configured' };
    }

    const ccOrder = await storage.getClickCollectOrder(ccOrderId);
    if (!ccOrder) {
      return { synced: false, bcStatus: '', oscarStatusBefore: '', oscarStatusAfter: '', message: 'Click & Collect order not found' };
    }

    const oscarStatusBefore = ccOrder.status;

    try {
      const bcRes = await fetch(`https://api.bigcommerce.com/stores/${STORE_HASH}/v2/orders/${bigcommerceOrderId}`, {
        headers: this.getHeaders(ACCESS_TOKEN),
      });

      if (!bcRes.ok) {
        return { synced: false, bcStatus: '', oscarStatusBefore, oscarStatusAfter: oscarStatusBefore, message: `BC API error: ${bcRes.status}` };
      }

      const bcOrder = await bcRes.json();
      const bcStatus: string = bcOrder.status;

      // Update the local orders table with the live BC status
      try {
        const localOrder = await storage.getOrderByBigCommerceId(bigcommerceOrderId);
        if (localOrder) {
          await storage.updateOrder(localOrder.id, { orderStatus: bcStatus } as any);
        }
      } catch (err) {
        console.warn(`⚠️ Could not update local orders table for ${bigcommerceOrderId}:`, err);
      }

      // Handle Refunded
      if (bcStatus === 'Refunded') {
        const refundRule = await storage.getClickCollectAutomationRule('bc_to_oscar_refunded');
        if (!refundRule?.enabled) {
          return { synced: false, bcStatus, oscarStatusBefore, oscarStatusAfter: oscarStatusBefore, message: 'BC → OSCAR refunded sync rule is disabled' };
        }

        const alreadyTerminal = ['refunded', 'cancelled', 'collected'].includes(oscarStatusBefore);
        if (alreadyTerminal) {
          return { synced: false, bcStatus, oscarStatusBefore, oscarStatusAfter: oscarStatusBefore, message: `Order already in "${oscarStatusBefore}" — no sync needed` };
        }

        await storage.updateClickCollectOrder(ccOrderId, { status: 'refunded' });

        await storage.createClickCollectActivity({
          orderId: ccOrderId,
          action: 'status_updated',
          performedByEmail: 'system (forced BC sync)',
          details: {
            previousStatus: oscarStatusBefore,
            newStatus: 'refunded',
            noteContent: `Force-synced from BigCommerce: order was Refunded`,
          },
        });

        console.log(`🔄 Force-synced BC order ${bigcommerceOrderId} "Refunded" → OSCAR "refunded"`);
        return { synced: true, bcStatus, oscarStatusBefore, oscarStatusAfter: 'refunded', message: `Order ${bigcommerceOrderId} force-synced from "${oscarStatusBefore}" → "refunded"` };
      }

      // Handle Shipped / Partially Shipped
      const shippedStatuses = ['Shipped', 'Partially Shipped'];
      if (shippedStatuses.includes(bcStatus)) {
        const alreadyReady = ['ready_for_collection', 'overdue', 'collected', 'refunded', 'cancelled', 'shipped'].includes(oscarStatusBefore);
        if (alreadyReady) {
          return {
            synced: false,
            bcStatus,
            oscarStatusBefore,
            oscarStatusAfter: oscarStatusBefore,
            message: `Order already in "${oscarStatusBefore}" — no sync needed`,
          };
        }

        await storage.updateClickCollectOrder(ccOrderId, {
          status: 'ready_for_collection',
          readyForCollectionAt: new Date(),
        });

        await storage.createClickCollectActivity({
          orderId: ccOrderId,
          action: 'status_updated',
          performedByEmail: 'system (forced BC sync)',
          details: {
            previousStatus: oscarStatusBefore,
            newStatus: 'ready_for_collection',
            noteContent: `Force-synced from BigCommerce status: ${bcStatus}`,
          },
        });

        // Re-fetch phone if missing
        if (!ccOrder.customerPhone) {
          const phone = await this.fetchBCOrderPhone(STORE_HASH, ACCESS_TOKEN, bigcommerceOrderId);
          if (phone) {
            await storage.updateClickCollectOrder(ccOrderId, { customerPhone: phone });
            console.log(`📞 Re-fetched phone from BC for order ${bigcommerceOrderId}: ${phone}`);
          }
        }

        return {
          synced: true,
          bcStatus,
          oscarStatusBefore,
          oscarStatusAfter: 'ready_for_collection',
          message: `Order ${bigcommerceOrderId} force-synced from "${oscarStatusBefore}" → "ready_for_collection"`,
        };
      }

      return {
        synced: false,
        bcStatus,
        oscarStatusBefore,
        oscarStatusAfter: oscarStatusBefore,
        message: `BC order is "${bcStatus}" — no automatic sync action for this status`,
      };
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unknown error';
      return { synced: false, bcStatus: '', oscarStatusBefore, oscarStatusAfter: oscarStatusBefore, message: `Error: ${msg}` };
    }
  }
}

export const clickCollectBCSync = new ClickCollectBCSync();
