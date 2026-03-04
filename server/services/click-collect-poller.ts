import { storage } from '../storage';

interface BigCommerceOrder {
  id: number;
  status: string;
  billing_address?: {
    first_name?: string;
    last_name?: string;
    email?: string;
    phone?: string;
  };
  shipping_addresses?: Array<{
    shipping_method?: string;
    phone?: string;
  }>;
}

class ClickCollectPoller {
  private intervalId: NodeJS.Timeout | null = null;
  private isRunning = false;
  private lastCheck: Date | null = null;

  async pollForOrders() {
    if (this.isRunning) {
      console.log('⏭️  Click & Collect polling already in progress, skipping...');
      return;
    }

    this.isRunning = true;
    const STORE_HASH = process.env.BIGCOMMERCE_STORE_HASH || process.env.BC_STORE_HASH || '';
    const ACCESS_TOKEN = process.env.BIGCOMMERCE_ACCESS_TOKEN || process.env.BC_ACCESS_TOKEN || '';

    if (!STORE_HASH || !ACCESS_TOKEN) {
      console.error('❌ BigCommerce credentials not configured');
      this.isRunning = false;
      return;
    }

    try {
      console.log('🔄 Polling for new Click & Collect orders...');
      
      const minDateCreated = new Date(Date.now() - 15 * 60 * 1000).toISOString();
      const excludedStatuses = ['Incomplete', 'Declined', 'Cancelled', 'Disputed', 'Refunded', 'Awaiting Payment'];
      
      const url = `https://api.bigcommerce.com/stores/${STORE_HASH}/v2/orders?limit=250&min_date_created=${encodeURIComponent(minDateCreated)}&sort=date_created:desc`;
      
      const response = await fetch(url, {
        headers: {
          'X-Auth-Token': ACCESS_TOKEN,
          'Accept': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`BigCommerce API error: ${response.status} ${response.statusText}`);
      }

      const responseText = await response.text();
      if (!responseText || responseText.trim() === '') {
        console.log('✅ Click & Collect polling complete: 0 new orders detected (empty response)');
        this.isRunning = false;
        await this.checkBCStatusSync(STORE_HASH, ACCESS_TOKEN);
        return;
      }

      const orders: BigCommerceOrder[] = JSON.parse(responseText);
      let newOrders = 0;

      for (const order of orders) {
        if (excludedStatuses.includes(order.status)) {
          continue;
        }

        let shippingMethod = '';
        let fetchedShippingPhone = '';
        try {
          const shippingUrl = `https://api.bigcommerce.com/stores/${STORE_HASH}/v2/orders/${order.id}/shipping_addresses`;
          const shippingResponse = await fetch(shippingUrl, {
            headers: {
              'X-Auth-Token': ACCESS_TOKEN,
              'Accept': 'application/json',
            },
          });
          
          if (shippingResponse.ok) {
            const shippingAddresses = await shippingResponse.json();
            shippingMethod = shippingAddresses[0]?.shipping_method || '';
            fetchedShippingPhone = shippingAddresses[0]?.phone || '';
          }
        } catch (error) {
          console.error(`⚠️ Failed to fetch shipping addresses for order ${order.id}:`, error);
        }

        const isClickCollect = /ship\s*to\s*store|click\s*and\s*collect|click\s*&\s*collect/i.test(shippingMethod);

        if (isClickCollect) {
          const exists = await storage.getClickCollectOrderByBigCommerceId(order.id.toString());
          
          if (!exists) {
            const customerName = `${order.billing_address?.first_name || ''} ${order.billing_address?.last_name || ''}`.trim();
            const customerEmail = order.billing_address?.email || '';
            const customerPhone = fetchedShippingPhone || order.billing_address?.phone || '';

            const ccOrder = await storage.createClickCollectOrder({
              bigcommerceOrderId: order.id.toString(),
              orderNumber: order.id.toString(),
              customerName,
              customerEmail,
              customerPhone,
              shippingMethod,
              status: 'order_confirmed',
              isDownstairs: false,
              remindersSent: 0,
            });

            await storage.createClickCollectActivity({
              orderId: ccOrder.id,
              action: 'order_created',
              performedByEmail: 'system',
              details: {
                newStatus: 'order_confirmed',
                noteContent: `Order detected by polling service with shipping method: ${shippingMethod}`,
              },
            });

            newOrders++;
            console.log(`🆕 Created Click & Collect order ${order.id} via polling`);
          }
        }
      }

      this.lastCheck = new Date();
      console.log(`✅ Click & Collect polling complete: ${newOrders} new orders detected`);

      await this.checkBCStatusSync(STORE_HASH, ACCESS_TOKEN);
    } catch (error) {
      console.error('❌ Click & Collect polling error:', error);
    } finally {
      this.isRunning = false;
    }
  }

  private async checkBCStatusSync(storeHash: string, accessToken: string) {
    try {
      const rule = await storage.getClickCollectAutomationRule('bc_to_oscar_status');
      if (!rule?.enabled) {
        return;
      }

      const confirmedOrders = await storage.getClickCollectOrders('order_confirmed');
      const pendingDispatchOrders = await storage.getClickCollectOrders('pending_dispatch');
      const ccOrders = [...(confirmedOrders || []), ...(pendingDispatchOrders || [])];
      if (ccOrders.length === 0) {
        return;
      }

      console.log(`🔄 Checking ${ccOrders.length} eligible orders for BC status sync...`);
      let syncedCount = 0;

      for (const ccOrder of ccOrders) {
        try {
          const bcUrl = `https://api.bigcommerce.com/stores/${storeHash}/v2/orders/${ccOrder.bigcommerceOrderId}`;
          const bcResponse = await fetch(bcUrl, {
            headers: {
              'X-Auth-Token': accessToken,
              'Accept': 'application/json',
            },
          });

          if (!bcResponse.ok) {
            console.warn(`⚠️ Could not fetch BC order ${ccOrder.bigcommerceOrderId}: ${bcResponse.status}`);
            continue;
          }

          const bcOrder = await bcResponse.json();
          const bcStatus = bcOrder.status;

          if (bcStatus === 'Shipped' || bcStatus === 'Partially Shipped') {
            const { clickCollectBCSync } = await import('./click-collect-bc-sync');
            const result = await clickCollectBCSync.checkAndSyncBCStatusToOscar(
              ccOrder.bigcommerceOrderId,
              bcStatus,
              ccOrder.id,
              ccOrder.status
            );
            if (result.synced) {
              syncedCount++;
            }
          }
        } catch (error) {
          console.error(`❌ Error checking BC status for order ${ccOrder.bigcommerceOrderId}:`, error);
        }
      }

      if (syncedCount > 0) {
        console.log(`✅ BC → OSCAR status sync: ${syncedCount} orders updated to ready_for_collection`);
      }
    } catch (error) {
      console.error('❌ Error in BC status sync check:', error);
    }
  }

  start() {
    if (this.intervalId) {
      console.log('⚠️  Click & Collect poller already running');
      return;
    }

    console.log('🚀 Starting Click & Collect polling service (10-minute interval)');
    
    this.pollForOrders();
    
    this.intervalId = setInterval(() => {
      this.pollForOrders();
    }, 10 * 60 * 1000);

    console.log('✅ Click & Collect poller started');
  }

  stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
      console.log('⏹️  Click & Collect poller stopped');
    }
  }

  getStatus() {
    return {
      running: this.intervalId !== null,
      isPolling: this.isRunning,
      lastCheck: this.lastCheck,
    };
  }
}

export const clickCollectPoller = new ClickCollectPoller();
