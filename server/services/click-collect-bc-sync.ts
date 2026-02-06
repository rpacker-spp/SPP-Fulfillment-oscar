import { storage } from '../storage';

const BC_STATUS_AWAITING_PICKUP = 8;
const BC_STATUS_COMPLETED = 10;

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

  async updateOrderToAwaitingPickup(bigcommerceOrderId: string): Promise<{ success: boolean; message: string }> {
    const rule = await storage.getClickCollectAutomationRule('oscar_to_bc_shipment');
    if (!rule?.enabled) {
      return { success: false, message: 'OSCAR → BigCommerce status sync rule is disabled' };
    }

    const { STORE_HASH, ACCESS_TOKEN } = this.getCredentials();
    if (!STORE_HASH || !ACCESS_TOKEN) {
      return { success: false, message: 'BigCommerce credentials not configured' };
    }

    try {
      const result = await this.updateBCOrderStatus(STORE_HASH, ACCESS_TOKEN, bigcommerceOrderId, BC_STATUS_AWAITING_PICKUP);
      if (result.success) {
        console.log(`✅ Updated BigCommerce order ${bigcommerceOrderId} to "Awaiting Pickup"`);
      }
      return result;
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      console.error(`❌ Error updating BC order ${bigcommerceOrderId} to Awaiting Pickup:`, error);
      return { success: false, message: `Failed to update order status: ${errorMsg}` };
    }
  }

  async updateOrderToCompleted(bigcommerceOrderId: string): Promise<{ success: boolean; message: string }> {
    const rule = await storage.getClickCollectAutomationRule('oscar_to_bc_shipment');
    if (!rule?.enabled) {
      return { success: false, message: 'OSCAR → BigCommerce status sync rule is disabled' };
    }

    const { STORE_HASH, ACCESS_TOKEN } = this.getCredentials();
    if (!STORE_HASH || !ACCESS_TOKEN) {
      return { success: false, message: 'BigCommerce credentials not configured' };
    }

    try {
      const result = await this.updateBCOrderStatus(STORE_HASH, ACCESS_TOKEN, bigcommerceOrderId, BC_STATUS_COMPLETED);
      if (result.success) {
        console.log(`✅ Updated BigCommerce order ${bigcommerceOrderId} to "Completed"`);
      }
      return result;
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      console.error(`❌ Error updating BC order ${bigcommerceOrderId} to Completed:`, error);
      return { success: false, message: `Failed to update order status: ${errorMsg}` };
    }
  }

  async checkAndSyncBCStatusToOscar(bigcommerceOrderId: string, bcStatus: string, ccOrderId: number, currentOscarStatus: string): Promise<{ synced: boolean; message: string }> {
    const rule = await storage.getClickCollectAutomationRule('bc_to_oscar_status');
    if (!rule?.enabled) {
      return { synced: false, message: 'BigCommerce → OSCAR status sync rule is disabled' };
    }

    const awaitingPickupStatuses = ['Awaiting Pickup'];
    const eligibleOscarStatuses = ['order_confirmed', 'pending_dispatch'];

    if (awaitingPickupStatuses.includes(bcStatus) && eligibleOscarStatuses.includes(currentOscarStatus)) {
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
}

export const clickCollectBCSync = new ClickCollectBCSync();
