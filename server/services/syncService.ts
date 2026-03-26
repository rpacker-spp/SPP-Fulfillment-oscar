import { storage } from "../storage";
import { 
  type InsertProduct, 
  type InsertSyncStatus, 
  type Order,
  type Product,
  type SyncStatus 
} from "@shared/schema";
import { db } from "../db";
import { orders, products } from "@shared/schema";
import { eq, gt, sql } from "drizzle-orm";
import { logOrderStatusChange } from "./order-status-logger";

// BigCommerce API client (simplified for sync service)
interface BigCommerceConfig {
  storeHash: string;
  accessToken: string;
}

class SyncService {
  private bigcommerceConfig: BigCommerceConfig;
  private isRunning = false;
  private currentSyncId: number | null = null;

  constructor() {
    this.bigcommerceConfig = {
      storeHash: process.env.BIGCOMMERCE_STORE_HASH || "",
      accessToken: process.env.BIGCOMMERCE_ACCESS_TOKEN || "",
    };
  }

  private async fetchFromBigCommerce(endpoint: string, retryCount = 0, useV3 = false): Promise<any> {
    const maxRetries = 3;
    const baseDelay = 1000; // 1 second
    
    try {
      // V3 API uses different base path structure
      const apiVersion = useV3 ? 'v3' : 'v2';
      
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      };
      
      // Both V2 and V3 use X-Auth-Token for authentication
      headers['X-Auth-Token'] = this.bigcommerceConfig.accessToken;
      
      const response = await fetch(
        `https://api.bigcommerce.com/stores/${this.bigcommerceConfig.storeHash}/${apiVersion}/${endpoint}`,
        { headers }
      );

      if (!response.ok) {
        if (response.status === 404 || response.status === 204) {
          // No content or not found - return empty array
          return [];
        }
        
        // Handle rate limiting with exponential backoff
        if (response.status === 429 && retryCount < maxRetries) {
          const retryAfter = parseInt(response.headers.get('Retry-After') || '30');
          const delay = Math.min(retryAfter * 1000, baseDelay * Math.pow(2, retryCount));
          console.log(`Rate limited. Retrying after ${delay}ms (attempt ${retryCount + 1}/${maxRetries})`);
          await new Promise(resolve => setTimeout(resolve, delay));
          return this.fetchFromBigCommerce(endpoint, retryCount + 1, useV3);
        }
        
        const errorText = await response.text();
        console.error(`BigCommerce API error: ${response.status} ${response.statusText}`, errorText.substring(0, 200));
        throw new Error(`BigCommerce API error: ${response.status} ${response.statusText}`);
      }

      const text = await response.text();
      if (!text || text.trim() === '') {
        // Empty response - no more data
        return [];
      }

      try {
        return JSON.parse(text);
      } catch (error) {
        console.error('Failed to parse BigCommerce response:', text.substring(0, 100));
        return [];
      }
    } catch (error) {
      if (retryCount < maxRetries && (error as Error).message.includes('fetch')) {
        // Network error - retry with exponential backoff
        const delay = baseDelay * Math.pow(2, retryCount);
        console.log(`Network error. Retrying after ${delay}ms (attempt ${retryCount + 1}/${maxRetries})`);
        await new Promise(resolve => setTimeout(resolve, delay));
        return this.fetchFromBigCommerce(endpoint, retryCount + 1, useV3);
      }
      throw error;
    }
  }

  async syncProducts(forceFullSync = false): Promise<SyncStatus> {
    if (this.isRunning) {
      throw new Error("Sync already in progress");
    }

    this.isRunning = true;
    
    // Create sync status record
    const syncRecord = await storage.createSyncStatus({
      syncType: forceFullSync ? 'products_full' : 'products_delta',
      status: 'running',
      startedAt: new Date(),
      createdBy: 'system'
    });
    
    this.currentSyncId = syncRecord.id;

    try {
      console.log(`Starting ${forceFullSync ? 'full' : 'delta'} product sync with enhanced variant support...`);
      
      let page = 1;
      let hasMore = true;
      let totalSynced = 0;
      let totalVariantsSynced = 0;
      let totalFailed = 0;
      const limit = 50; // Use smaller limit to avoid API issues
      
      // Get last sync time for delta sync
      let modifiedSince: Date | null = null;
      if (!forceFullSync) {
        const lastSync = await storage.getLatestSyncStatus('products_delta');
        if (lastSync?.completedAt) {
          modifiedSince = lastSync.completedAt;
        }
      }

      while (hasMore && page < 300) { // Increased limit to handle 7000+ products (300 pages × 50 = 15,000)
        try {
          // Build query params
          const params = new URLSearchParams({
            limit: limit.toString(),
            page: page.toString()
          });
          
          let deltaFilter = '';
          if (modifiedSince) {
            // Append date_modified:min directly to the URL string to avoid URLSearchParams
            // percent-encoding the colon to %3A, which BigCommerce rejects with a 400.
            deltaFilter = `&date_modified:min=${encodeURIComponent(modifiedSince.toISOString())}`;
          }

          // Fetch products from BigCommerce using V3 Catalog API for better data structure and images
          const response = await this.fetchFromBigCommerce(`catalog/products?include=images,variants&${params}${deltaFilter}`, 0, true);
          const bcProducts = response?.data || []; // V3 API returns {data: [...], meta: {...}}
          
          if (!Array.isArray(bcProducts) || bcProducts.length === 0) {
            hasMore = false;
            break;
          }

          // Transform and upsert products + their variants
          const productsToUpsert: InsertProduct[] = [];
          
          // Get all SKUs including variants for bin picking number preservation
          const allSkus: string[] = bcProducts.map(p => p.sku);
          
          // V3 API includes variants in the response, so extract them directly
          for (const product of bcProducts) {
            if (product.variants && Array.isArray(product.variants)) {
              console.log(`[Sync] Product ${product.id} (${product.sku}) has ${product.variants.length} variants (from V3 API)`);
              for (const variant of product.variants) {
                if (variant.sku && variant.sku !== product.sku) {
                  allSkus.push(variant.sku);
                }
              }
              totalVariantsSynced += product.variants.length;
            }
          }
          
          // Get existing products to preserve bin picking numbers
          const existingProducts = await storage.getProductsBySku(allSkus);
          const existingBinNumbers = existingProducts.reduce((acc, p) => {
            acc[p.sku] = p.binPickingNumber;
            return acc;
          }, {} as Record<string, string | null>);
          
          for (const product of bcProducts) {
            // Add the parent product, preserving existing bin number
            const existingBinNumber = existingBinNumbers[product.sku];
            const parentProduct = await this.transformProduct(product, existingBinNumber);
            productsToUpsert.push(parentProduct);
            
            // Process variants directly from V3 API response
            if (product.variants && Array.isArray(product.variants)) {
              console.log(`[Sync] Processing ${product.variants.length} variants for product ${product.id} (${product.name})`);
              
              for (const variant of product.variants) {
                if (variant.sku && variant.sku !== product.sku) {
                  // Get existing bin number for variant
                  const existingVariantBinNumber = existingBinNumbers[variant.sku];
                  
                  // Log variant barcode info for debugging
                  if (variant.upc || variant.gtin || variant.mpn) {
                    console.log(`[Sync] Variant ${variant.sku} has barcodes - UPC: ${variant.upc || 'none'}, GTIN: ${variant.gtin || 'none'}, MPN: ${variant.mpn || 'none'}`);
                  }
                  
                  // Create a variant product entry with its own SKU and VARIANT BigCommerce ID
                  // CRITICAL: Use variant.id for bigcommerce_id to avoid unique constraint conflicts
                  const variantProduct = await this.transformProduct({
                    ...product,
                    // IMPORTANT: Use variant ID to avoid bigcommerce_id unique constraint conflicts
                    id: variant.id,
                    sku: variant.sku,
                    name: `${product.name} (${variant.option_values?.map((ov: any) => ov.label || ov.option_display_name).join(', ') || 'Variant'})`,
                    price: variant.price || product.price,
                    sale_price: variant.sale_price || product.sale_price,
                    inventory_level: variant.inventory_level || product.inventory_level,
                    // CRITICAL: Use variant barcodes - V3 API provides these fields directly
                    upc: variant.upc || product.upc || null,
                    gtin: variant.gtin || product.gtin || null,
                    bin_picking_number: variant.bin_picking_number || product.bin_picking_number,
                    variant_options: variant.option_values || [],
                    // Pass images from parent product since variants don't have separate images
                    images: product.images || []
                  }, existingVariantBinNumber);
                  productsToUpsert.push(variantProduct);
                }
              }
            }
          }

          await storage.upsertProducts(productsToUpsert);
          totalSynced += productsToUpsert.length;

          // Check if we have more pages
          if (bcProducts.length < limit) {
            hasMore = false;
          } else {
            page++;
          }

          // Update sync progress
          await storage.updateSyncStatus(syncRecord.id, {
            recordsSynced: totalSynced
          });

        } catch (error) {
          console.error(`Error syncing products page ${page}:`, error);
          totalFailed++;
          
          // If we get a 400 error, it might be due to invalid page parameter
          if (error instanceof Error && error.message.includes('400')) {
            console.log('Stopping sync due to 400 error - likely reached end of products');
            hasMore = false;
          } else {
            // Continue with next page even if current page fails
            page++;
          }
        }
      }

      // Mark sync as completed
      await storage.updateSyncStatus(syncRecord.id, {
        status: 'completed',
        completedAt: new Date(),
        recordsSynced: totalSynced,
        recordsFailed: totalFailed,
        lastSyncAt: new Date()
      });

      console.log(`[Sync] Product sync completed. Total synced: ${totalSynced} (including ${totalVariantsSynced} variants), Failed: ${totalFailed}`);
      return await storage.getSyncStatus('products') as SyncStatus;

    } catch (error) {
      // Mark sync as failed
      await storage.updateSyncStatus(syncRecord.id, {
        status: 'failed',
        completedAt: new Date(),
        errorMessage: error instanceof Error ? error.message : 'Unknown error'
      });
      
      throw error;
    } finally {
      this.isRunning = false;
      this.currentSyncId = null;
    }
  }

  // Helper method to transform BigCommerce product data into InsertProduct format
  private async transformProduct(product: any, existingBinNumber?: string | null): Promise<InsertProduct> {
    // CRITICAL: Preserve existing bin picking numbers during sync!
    // Only use BigCommerce bin number if it exists AND is not empty
    let binPickingNumber: string | null = null;
    
    // First, try to get bin number from BigCommerce
    let bcBinNumber: string | null = null;
    
    // Check if bin_picking_number exists directly on product (V2 API field)
    if (product.bin_picking_number && product.bin_picking_number !== '') {
      bcBinNumber = product.bin_picking_number;
    }
    // Also check for alternate field names that might be used
    else if (product.binPickingNumber && product.binPickingNumber !== '') {
      bcBinNumber = product.binPickingNumber;
    }
    // Fallback to custom fields if needed (V3 API might use this)
    else if (product.custom_fields && Array.isArray(product.custom_fields)) {
      const binField = product.custom_fields.find((field: any) => 
        field.name?.toLowerCase().includes('bin') || 
        field.name?.toLowerCase().includes('picking') ||
        field.name?.toLowerCase() === 'location'
      );
      if (binField && binField.value && binField.value !== '') {
        bcBinNumber = binField.value;
      }
    }
    
    // Decision logic: Use BC bin number if it exists, otherwise preserve existing
    if (bcBinNumber) {
      binPickingNumber = bcBinNumber;
      if (existingBinNumber && existingBinNumber !== bcBinNumber) {
        console.log(`[Sync] Updating bin for SKU ${product.sku}: "${existingBinNumber}" -> "${bcBinNumber}"`);
      }
    } else if (existingBinNumber) {
      binPickingNumber = existingBinNumber;
      console.log(`[Sync] Preserving existing bin for SKU ${product.sku}: "${existingBinNumber}"`);
    } else {
      // No bin number from either source
      console.log(`[Sync] No bin number for SKU ${product.sku} (BC: empty, Local: none)`);
    }
    
    // Extract barcodes - check multiple possible field names
    const upc = product.upc || product.UPC || null;
    const gtin = product.gtin || product.GTIN || null;
    
    // Log if we found variant barcodes
    if ((upc || gtin) && product.sku) {
      console.log(`[Sync] Product ${product.sku} barcodes - UPC: ${upc || 'none'}, GTIN: ${gtin || 'none'}`);
    }
    
    // Process images from V3 API - they come as proper JSON arrays, no XML parsing needed!
    let processedImages: any[] = [];
    if (product.images && Array.isArray(product.images)) {
      processedImages = product.images.map((img: any) => ({
        id: img.id,
        product_id: img.product_id,
        image_file: img.image_file,
        zoom_url: img.url_zoom,          // V3 API uses url_zoom instead of zoom_url
        thumbnail_url: img.url_thumbnail, // V3 API uses url_thumbnail instead of thumbnail_url
        standard_url: img.url_standard,   // V3 API uses url_standard instead of standard_url
        tiny_url: img.url_tiny,          // V3 API uses url_tiny instead of tiny_url
        is_thumbnail: img.is_thumbnail === true,
        sort_order: parseInt(img.sort_order) || 0,
        description: img.description || '',
        date_created: img.date_created,
        date_modified: img.date_modified
      }));
      console.log(`[Sync] Processed ${processedImages.length} images for product ${product.sku} from V3 API`);
    }
    
    return {
      bigcommerceId: product.id,
      name: product.name,
      sku: product.sku,
      description: product.description || '',
      price: product.price?.toString() || '0',
      salePrice: product.sale_price?.toString(),
      inventoryLevel: product.inventory_level || 0,
      upc: upc,
      gtin: gtin,
      binPickingNumber: binPickingNumber,
      images: processedImages,
      customUrl: product.custom_url || null,
      variantOptions: product.variant_options || [],
      lastSyncedAt: new Date(),
      bigcommerceModifiedAt: product.date_modified ? new Date(product.date_modified) : null,
      isActive: product.is_visible
    };
  }

  // Method to forcefully stop all sync processes
  async stopAllSyncs(): Promise<void> {
    console.log('Forcefully stopping all sync processes...');
    this.isRunning = false;
    
    // If there's a current sync, mark it as failed
    if (this.currentSyncId) {
      try {
        await storage.updateSyncStatus(this.currentSyncId, {
          status: 'failed',
          completedAt: new Date(),
          errorMessage: 'Sync stopped manually'
        });
      } catch (error) {
        console.error('Error updating sync status on stop:', error);
      }
      this.currentSyncId = null;
    }
    
    console.log('All sync processes stopped');
  }

  async syncOrders(forceFullSync = false): Promise<SyncStatus> {
    if (this.isRunning) {
      throw new Error("Sync already in progress");
    }

    this.isRunning = true;
    
    // Create sync status record
    const syncRecord = await storage.createSyncStatus({
      syncType: forceFullSync ? 'orders_full' : 'orders_delta',
      status: 'running',
      startedAt: new Date(),
      createdBy: 'system'
    });
    
    this.currentSyncId = syncRecord.id;

    try {
      console.log(`Starting ${forceFullSync ? 'full' : 'delta'} order sync...`);
      
      let page = 1;
      let hasMore = true;
      let totalSynced = 0;
      let totalFailed = 0;
      const limit = 250;
      
      // Get last sync time for delta sync, or 3-month limit for full sync
      let modifiedSince: Date | null = null;
      let createdSince: Date | null = null;
      
      if (!forceFullSync) {
        // Delta sync: get both modified orders AND new orders created since last sync
        const lastSync = await storage.getLatestSyncStatus('orders_delta');
        if (lastSync?.completedAt) {
          modifiedSince = lastSync.completedAt;
          // CRITICAL FIX: Also get newly created orders since last sync
          createdSince = lastSync.completedAt;
        } else {
          // If no previous sync, get last 24 hours to catch recent orders
          createdSince = new Date();
          createdSince.setHours(createdSince.getHours() - 24);
        }
      } else {
        // Full sync: limit to last 3 months to avoid massive datasets
        createdSince = new Date();
        createdSince.setMonth(createdSince.getMonth() - 3);
        console.log(`[Order Sync] Full sync limited to orders created since: ${createdSince.toISOString()}`);
      }

      while (hasMore) {
        try {
          // Build query params
          const params = new URLSearchParams({
            limit: limit.toString(),
            page: page.toString()
          });
          
          if (modifiedSince) {
            // BigCommerce expects min_date_modified in RFC 2822 format
            params.append('min_date_modified', modifiedSince.toISOString().split('.')[0] + 'Z');
          }
          
          if (createdSince) {
            // Get orders created since this date (for both delta and full syncs)
            params.append('min_date_created', createdSince.toISOString().split('.')[0] + 'Z');
          }

          // Fetch orders from BigCommerce with detailed logging
          console.log(`[Order Sync] Fetching orders from: orders?${params}`);
          const bcOrders = await this.fetchFromBigCommerce(`orders?${params}`);
          
          if (!Array.isArray(bcOrders) || bcOrders.length === 0) {
            hasMore = false;
            break;
          }

          // Add delay between requests to respect rate limits
          await new Promise(resolve => setTimeout(resolve, 200)); // 200ms delay

          // Process each order
          for (const bcOrder of bcOrders) {
            try {
              // Fetch order products with rate limiting
              const orderProducts = await this.fetchFromBigCommerce(`orders/${bcOrder.id}/products`);
              
              // Small delay between order product requests
              await new Promise(resolve => setTimeout(resolve, 100)); // 100ms delay
              
              // Transform order data with all pricing details and bin picking numbers
              const orderItems = await Promise.all(orderProducts.map(async (product: any) => {
                // Look up bin picking number from our products table
                let binPickingNumber = null;
                const localProduct = await storage.getProductBySku(product.sku);
                if (localProduct) {
                  binPickingNumber = localProduct.binPickingNumber;
                }
                
                return {
                  product_id: product.product_id,
                  name: product.name,
                  sku: product.sku,
                  quantity: product.quantity,
                  base_price: product.base_price,
                  price_inc_tax: product.price_inc_tax,
                  price_ex_tax: product.price_ex_tax,
                  total_inc_tax: product.total_inc_tax,
                  total_ex_tax: product.total_ex_tax,
                  binPickingNumber: binPickingNumber
                };
              }));

              // Extract shipping method and fetch additional order data
              let shippingMethod = '';
              let shippingAddresses: any[] = [];
              let shipments: any[] = [];
              
              // Fetch shipping addresses
              try {
                shippingAddresses = await this.fetchFromBigCommerce(`orders/${bcOrder.id}/shipping_addresses`);
                if (shippingAddresses && shippingAddresses.length > 0) {
                  shippingMethod = shippingAddresses[0].shipping_method || '';
                }
              } catch (error) {
                console.log(`Could not fetch shipping addresses for order ${bcOrder.id}`);
              }
              
              // Fetch shipments for tracking info
              if (['Completed', 'Shipped'].includes(bcOrder.status)) {
                try {
                  shipments = await this.fetchFromBigCommerce(`orders/${bcOrder.id}/shipments`);
                } catch (error) {
                  console.log(`Could not fetch shipments for order ${bcOrder.id}`);
                }
              }
              
              // Get primary shipping and shipment data
              const primaryShipping = shippingAddresses.length > 0 ? shippingAddresses[0] : null;
              const firstShipment = shipments.length > 0 ? shipments[0] : null;

              // Check if order exists
              const existingOrder = await storage.getOrderByBigCommerceId(bcOrder.id.toString());
              
              // Preserve manual order flags from fulfillment logs when updating existing orders
              let finalOrderItems = orderItems;
              if (existingOrder) {
                // Get the latest fulfillment log for this order to preserve manual flags
                const latestFulfillmentLog = await storage.getLatestFulfillmentLogForOrder(bcOrder.id.toString());
                
                if (latestFulfillmentLog && latestFulfillmentLog.items) {
                  console.log(`[Flag Preservation] Preserving manual flags for order ${bcOrder.id}`);
                  
                  // Create a map of existing manual flags by SKU
                  const existingFlags: Record<string, string> = {};
                  
                  if (Array.isArray(latestFulfillmentLog.items)) {
                    for (const item of latestFulfillmentLog.items) {
                      if (item.sku && item.manualOrderFlag) {
                        existingFlags[item.sku] = item.manualOrderFlag;
                      }
                    }
                  }
                  
                  // Merge BigCommerce data with preserved flags
                  finalOrderItems = orderItems.map(item => {
                    const preservedFlag = existingFlags[item.sku];
                    if (preservedFlag) {
                      console.log(`[Flag Preservation] Preserving ${preservedFlag} flag for SKU ${item.sku}`);
                      return {
                        ...item,
                        manualOrderFlag: preservedFlag
                      };
                    }
                    return item;
                  });
                  
                  console.log(`[Flag Preservation] Preserved ${Object.keys(existingFlags).length} manual flags for order ${bcOrder.id}`);
                }
                
                // Log status change if status differs
                if (existingOrder.orderStatus !== bcOrder.status) {
                  await logOrderStatusChange(
                    bcOrder.id.toString(),
                    existingOrder.orderStatus,
                    bcOrder.status,
                    'background_sync',
                    {
                      bigcommerceModifiedAt: bcOrder.date_modified,
                      syncVersion: (existingOrder.syncVersion || 0) + 1,
                      notes: 'Background sync detected status change'
                    }
                  );
                }
                
                // Update existing order with all comprehensive details
                await db
                  .update(orders)
                  .set({
                    customerName: `${bcOrder.billing_address.first_name} ${bcOrder.billing_address.last_name}`,
                    customerEmail: bcOrder.billing_address.email,
                    items: finalOrderItems,
                    lastSyncedAt: new Date(),
                    syncVersion: sql`${orders.syncVersion} + 1`,
                    bigcommerceModifiedAt: new Date(bcOrder.date_modified),
                    orderStatus: bcOrder.status,
                    orderTotal: bcOrder.total_inc_tax?.toString(),
                    shippingMethod: shippingMethod,
                    paymentMethod: bcOrder.payment_method || null,
                    // Financial details
                    subtotalExTax: bcOrder.subtotal_ex_tax?.toString(),
                    subtotalIncTax: bcOrder.subtotal_inc_tax?.toString(),
                    totalExTax: bcOrder.total_ex_tax?.toString(),
                    totalIncTax: bcOrder.total_inc_tax?.toString(),
                    shippingCostExTax: bcOrder.shipping_cost_ex_tax?.toString(),
                    shippingCostIncTax: bcOrder.shipping_cost_inc_tax?.toString(),
                    // Billing address
                    billingFirstName: bcOrder.billing_address?.first_name || null,
                    billingLastName: bcOrder.billing_address?.last_name || null,
                    billingCompany: bcOrder.billing_address?.company || null,
                    billingStreet1: bcOrder.billing_address?.street_1 || null,
                    billingStreet2: bcOrder.billing_address?.street_2 || null,
                    billingCity: bcOrder.billing_address?.city || null,
                    billingState: bcOrder.billing_address?.state || null,
                    billingZip: bcOrder.billing_address?.zip || null,
                    billingCountry: bcOrder.billing_address?.country || null,
                    billingPhone: bcOrder.billing_address?.phone || null,
                    // Shipping address
                    shippingFirstName: primaryShipping?.first_name || null,
                    shippingLastName: primaryShipping?.last_name || null,
                    shippingCompany: primaryShipping?.company || null,
                    shippingStreet1: primaryShipping?.street_1 || null,
                    shippingStreet2: primaryShipping?.street_2 || null,
                    shippingCity: primaryShipping?.city || null,
                    shippingState: primaryShipping?.state || null,
                    shippingZip: primaryShipping?.zip || null,
                    shippingCountry: primaryShipping?.country || null,
                    shippingPhone: primaryShipping?.phone || null,
                    // Tracking info
                    trackingNumber: firstShipment?.tracking_number || null,
                    carrier: firstShipment?.shipping_provider || null,
                    dateShipped: firstShipment?.date_created ? new Date(firstShipment.date_created) : null,
                    // Order dates
                    dateCreated: bcOrder.date_created ? new Date(bcOrder.date_created) : null,
                    dateModified: bcOrder.date_modified ? new Date(bcOrder.date_modified) : null
                  })
                  .where(eq(orders.bigcommerceOrderId, bcOrder.id.toString()));
              } else {
                // Create new order with all comprehensive details
                await storage.createOrder({
                  bigcommerceOrderId: bcOrder.id.toString(),
                  customerName: `${bcOrder.billing_address.first_name} ${bcOrder.billing_address.last_name}`,
                  customerEmail: bcOrder.billing_address.email,
                  items: orderItems,
                  communicationStatus: 'Not Contacted',
                  lastSyncedAt: new Date(),
                  bigcommerceModifiedAt: new Date(bcOrder.date_modified),
                  orderStatus: bcOrder.status,
                  orderTotal: bcOrder.total_inc_tax?.toString(),
                  shippingMethod: shippingMethod,
                  paymentMethod: bcOrder.payment_method || null,
                  // Financial details
                  subtotalExTax: bcOrder.subtotal_ex_tax?.toString(),
                  subtotalIncTax: bcOrder.subtotal_inc_tax?.toString(),
                  totalExTax: bcOrder.total_ex_tax?.toString(),
                  totalIncTax: bcOrder.total_inc_tax?.toString(),
                  shippingCostExTax: bcOrder.shipping_cost_ex_tax?.toString(),
                  shippingCostIncTax: bcOrder.shipping_cost_inc_tax?.toString(),
                  // Billing address
                  billingFirstName: bcOrder.billing_address?.first_name || null,
                  billingLastName: bcOrder.billing_address?.last_name || null,
                  billingCompany: bcOrder.billing_address?.company || null,
                  billingStreet1: bcOrder.billing_address?.street_1 || null,
                  billingStreet2: bcOrder.billing_address?.street_2 || null,
                  billingCity: bcOrder.billing_address?.city || null,
                  billingState: bcOrder.billing_address?.state || null,
                  billingZip: bcOrder.billing_address?.zip || null,
                  billingCountry: bcOrder.billing_address?.country || null,
                  billingPhone: bcOrder.billing_address?.phone || null,
                  // Shipping address
                  shippingFirstName: primaryShipping?.first_name || null,
                  shippingLastName: primaryShipping?.last_name || null,
                  shippingCompany: primaryShipping?.company || null,
                  shippingStreet1: primaryShipping?.street_1 || null,
                  shippingStreet2: primaryShipping?.street_2 || null,
                  shippingCity: primaryShipping?.city || null,
                  shippingState: primaryShipping?.state || null,
                  shippingZip: primaryShipping?.zip || null,
                  shippingCountry: primaryShipping?.country || null,
                  shippingPhone: primaryShipping?.phone || null,
                  // Tracking info
                  trackingNumber: firstShipment?.tracking_number || null,
                  carrier: firstShipment?.shipping_provider || null,
                  dateShipped: firstShipment?.date_created ? new Date(firstShipment.date_created) : null,
                  // Order dates
                  dateCreated: bcOrder.date_created ? new Date(bcOrder.date_created) : null,
                  dateModified: bcOrder.date_modified ? new Date(bcOrder.date_modified) : null
                });
              }
              
              totalSynced++;
              
              // Log progress every 100 orders
              if (totalSynced % 100 === 0) {
                console.log(`[Order Sync] Progress: ${totalSynced} orders synced`);
              }
            } catch (error) {
              console.error(`Error syncing order ${bcOrder.id}:`, error);
              totalFailed++;
            }
          }

          // Check if we have more pages
          if (bcOrders.length < limit) {
            hasMore = false;
          } else {
            page++;
          }

          // Update sync progress after each page
          await storage.updateSyncStatus(syncRecord.id, {
            recordsSynced: totalSynced,
            recordsFailed: totalFailed
          });
          
          console.log(`[Order Sync] Page ${page - 1} complete. Total synced: ${totalSynced}`);

        } catch (error) {
          console.error(`Error syncing orders page ${page}:`, error);
          totalFailed++;
          page++;
        }
      }

      // Mark sync as completed
      await storage.updateSyncStatus(syncRecord.id, {
        status: 'completed',
        completedAt: new Date(),
        recordsSynced: totalSynced,
        recordsFailed: totalFailed,
        lastSyncAt: new Date()
      });

      console.log(`Order sync completed. Synced: ${totalSynced}, Failed: ${totalFailed}`);
      return await storage.getSyncStatus('orders') as SyncStatus;

    } catch (error) {
      // Mark sync as failed
      await storage.updateSyncStatus(syncRecord.id, {
        status: 'failed',
        completedAt: new Date(),
        errorMessage: error instanceof Error ? error.message : 'Unknown error'
      });
      
      throw error;
    } finally {
      this.isRunning = false;
      this.currentSyncId = null;
    }
  }

  async getProductFromCache(identifier: string, type: 'sku' | 'gtin' | 'upc' | 'id'): Promise<Product | null> {
    try {
      let product: Product | undefined;
      
      switch (type) {
        case 'sku':
          product = await storage.getProductBySku(identifier);
          break;
        case 'gtin':
          product = await storage.getProductByGtin(identifier);
          break;
        case 'upc':
          product = await storage.getProductByUpc(identifier);
          break;
        case 'id':
          const id = parseInt(identifier);
          if (!isNaN(id)) {
            product = await storage.getProductByBigCommerceId(id);
          }
          break;
      }
      
      if (product) {
        // Check if data is stale (older than 24 hours)
        const isStale = product.lastSyncedAt 
          ? new Date().getTime() - new Date(product.lastSyncedAt).getTime() > 24 * 60 * 60 * 1000
          : true;
          
        if (isStale) {
          // Trigger background sync for this specific product
          this.syncSingleProduct(product.bigcommerceId).catch(console.error);
        }
        
        return product;
      }
      
      return null;
    } catch (error) {
      console.error('Error fetching product from cache:', error);
      return null;
    }
  }

  async searchProductByBarcodeFromCache(barcode: string): Promise<Product | null> {
    console.log(`[SyncService] Comprehensive barcode cache search for: ${barcode}`);
    try {
      const product = await storage.searchProductByBarcode(barcode);
      return product || null;
    } catch (error) {
      console.error('Error searching product by barcode from cache:', error);
      return null;
    }
  }

  private async syncSingleProduct(bigcommerceId: number): Promise<void> {
    try {
      const response = await this.fetchFromBigCommerce(`products/${bigcommerceId}`, 0, true);
      const bcProduct = response?.data;
      
      if (bcProduct) {
        // Extract bin picking number directly from product (V3 API includes it by default)
        const binPickingNumber = bcProduct.bin_picking_number || null;
        
        const productData: InsertProduct = {
          bigcommerceId: bcProduct.id,
          name: bcProduct.name,
          sku: bcProduct.sku,
          description: bcProduct.description || '',
          price: bcProduct.price?.toString() || '0',
          salePrice: bcProduct.sale_price?.toString(),
          inventoryLevel: bcProduct.inventory_level || 0,
          upc: bcProduct.upc || null,
          gtin: bcProduct.gtin || null,
          binPickingNumber: binPickingNumber,
          images: bcProduct.images || [],
          customUrl: bcProduct.custom_url || null,
          variantOptions: bcProduct.variant_options || [],
          lastSyncedAt: new Date(),
          bigcommerceModifiedAt: bcProduct.date_modified ? new Date(bcProduct.date_modified) : null,
          isActive: bcProduct.is_visible
        };
        
        await storage.upsertProduct(productData);
      }
    } catch (error) {
      console.error(`Error syncing single product ${bigcommerceId}:`, error);
    }
  }

  /**
   * Sync specific products by their SKUs from BigCommerce
   */
  async syncProductsBySku(skus: string[]): Promise<{
    success: number;
    failed: number;
    errors: string[];
  }> {
    console.log(`Starting sync for ${skus.length} specific SKUs...`);
    
    let success = 0;
    let failed = 0;
    const errors: string[] = [];
    
    for (const sku of skus) {
      try {
        console.log(`Searching for product with SKU: ${sku}`);
        
        // Search for product by SKU using V2 API (which returns bin_picking_number directly)
        const response = await this.fetchFromBigCommerce(`products?sku=${encodeURIComponent(sku)}`, 0, false);
        const bcProducts = response || [];
        
        if (bcProducts.length === 0) {
          // V2 products?sku=... only matches parent SKUs. Try V3 catalog/variants?sku=... for variant SKUs.
          console.log(`No parent product found for SKU: ${sku}, trying V3 variants API...`);
          
          const variantResponse = await this.fetchFromBigCommerce(`catalog/variants?sku=${encodeURIComponent(sku)}`, 0, true);
          const variants = variantResponse?.data || [];
          
          if (variants.length === 0) {
            console.log(`No variant found for SKU: ${sku}`);
            failed++;
            errors.push(`Product not found for SKU: ${sku}`);
            continue;
          }
          
          const variant = variants[0];
          console.log(`Found variant for SKU: ${sku}, product_id: ${variant.product_id}`);
          
          // Fetch the parent product to get name, images, and bin_picking_number
          const parentResponse = await this.fetchFromBigCommerce(`catalog/products/${variant.product_id}?include=images`, 0, true);
          const parentProduct = parentResponse?.data || parentResponse;
          
          if (!parentProduct || !parentProduct.id) {
            console.log(`Could not fetch parent product for variant SKU: ${sku}`);
            failed++;
            errors.push(`Parent product not found for variant SKU: ${sku}`);
            continue;
          }
          
          const variantBinPickingNumber = variant.bin_picking_number || parentProduct.bin_picking_number || null;
          const variantName = `${parentProduct.name} (${variant.option_values?.map((ov: any) => ov.label || ov.option_display_name).join(', ') || 'Variant'})`;
          
          console.log(`Found variant ${sku}: parent="${parentProduct.name}", bin="${variantBinPickingNumber}"`);
          
          const variantProductData: InsertProduct = {
            bigcommerceId: variant.id,
            name: variantName,
            sku: variant.sku,
            description: parentProduct.description || '',
            price: (variant.price ?? parentProduct.price)?.toString() || '0',
            salePrice: (variant.sale_price ?? parentProduct.sale_price)?.toString(),
            inventoryLevel: variant.inventory_level ?? parentProduct.inventory_level ?? 0,
            upc: variant.upc || parentProduct.upc || null,
            gtin: variant.gtin || parentProduct.gtin || null,
            binPickingNumber: variantBinPickingNumber,
            images: parentProduct.images || [],
            customUrl: parentProduct.custom_url || null,
            variantOptions: variant.option_values || [],
            lastSyncedAt: new Date(),
            bigcommerceModifiedAt: parentProduct.date_modified ? new Date(parentProduct.date_modified) : null,
            isActive: parentProduct.is_visible
          };
          
          await storage.upsertProduct(variantProductData);
          success++;
          
          console.log(`Successfully synced variant ${sku}${variantBinPickingNumber ? ` with bin: ${variantBinPickingNumber}` : ''}`);
          
          // Small delay to avoid rate limiting
          await new Promise(resolve => setTimeout(resolve, 200));
          continue;
        }
        
        // Take the first match (should be unique by SKU)
        const bcProduct = bcProducts[0];
        
        // Extract bin picking number - it's a direct field on the product in V2 API
        let binPickingNumber = null;
        
        // Check if bin_picking_number exists directly on product (V2 API field)
        if (bcProduct.bin_picking_number) {
          binPickingNumber = bcProduct.bin_picking_number;
        }
        // Also check for alternate field names that might be used
        else if (bcProduct.binPickingNumber) {
          binPickingNumber = bcProduct.binPickingNumber;
        }
        // Fallback to custom fields if needed (V3 API might use this)
        else if (bcProduct.custom_fields && Array.isArray(bcProduct.custom_fields)) {
          const binField = bcProduct.custom_fields.find((field: any) => 
            field.name?.toLowerCase().includes('bin') || 
            field.name?.toLowerCase().includes('picking') ||
            field.name?.toLowerCase() === 'location'
          );
          if (binField) {
            binPickingNumber = binField.value;
          }
        }
        
        console.log(`Found product ${sku}: bin_picking_number="${bcProduct.bin_picking_number}", extracted="${binPickingNumber}"`);
        
        const productData: InsertProduct = {
          bigcommerceId: bcProduct.id,
          name: bcProduct.name,
          sku: bcProduct.sku,
          description: bcProduct.description || '',
          price: bcProduct.price?.toString() || '0',
          salePrice: bcProduct.sale_price?.toString(),
          inventoryLevel: bcProduct.inventory_level || 0,
          upc: bcProduct.upc || null,
          gtin: bcProduct.gtin || null,
          binPickingNumber: binPickingNumber,
          images: bcProduct.images || [],
          customUrl: bcProduct.custom_url || null,
          variantOptions: bcProduct.variant_options || [],
          lastSyncedAt: new Date(),
          bigcommerceModifiedAt: bcProduct.date_modified ? new Date(bcProduct.date_modified) : null,
          isActive: bcProduct.is_visible
        };
        
        await storage.upsertProduct(productData);
        success++;
        
        console.log(`Successfully synced product ${sku}${binPickingNumber ? ` with bin: ${binPickingNumber}` : ''}`);
        
      } catch (error) {
        console.error(`Error syncing product ${sku}:`, error);
        failed++;
        errors.push(`Error syncing ${sku}: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
      
      // Small delay to avoid rate limiting
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    
    console.log(`SKU sync completed: ${success} success, ${failed} failed`);
    
    return {
      success,
      failed,
      errors
    };
  }

  async getSyncStatus(): Promise<{
    products: SyncStatus | null;
    orders: SyncStatus | null;
    variants: SyncStatus | null;
    activeSyncs: SyncStatus[];
  }> {
    const [products, orders, variants, activeSyncs] = await Promise.all([
      storage.getLatestSyncStatus('products_delta'),
      storage.getLatestSyncStatus('orders_delta'),
      storage.getLatestSyncStatus('variants_gradual'),
      storage.getActiveSyncs()
    ]);
    
    return {
      products: products || null,
      orders: orders || null,
      variants: variants || null,
      activeSyncs
    };
  }

  // Method to reset sync service state (useful when database syncs are cleared)
  async resetSyncState(): Promise<void> {
    console.log('[Sync] Resetting sync service state...');
    this.isRunning = false;
    this.currentSyncId = null;
    
    // Also clear any stuck syncs in database
    const activeSyncs = await storage.getActiveSyncs();
    if (activeSyncs.length > 0) {
      console.log(`[Sync] Found ${activeSyncs.length} stuck syncs, marking as failed...`);
      // Mark all running syncs as failed
      await db.execute(sql`
        UPDATE sync_status 
        SET status = 'failed', 
            completed_at = NOW(),
            error_message = 'Sync process was reset due to stuck state'
        WHERE status = 'running'
      `);
    }
    
    console.log('[Sync] Sync service state reset complete');
  }
}

export const syncService = new SyncService();