import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertOrderSchema, insertFulfillmentLogSchema, type BigCommerceOrder, type BigCommerceProduct, type BigCommerceProductDetails } from "@shared/schema";
import { setupAuth, isAuthenticated } from "./replitAuth";
import { z } from "zod";

export async function registerRoutes(app: Express): Promise<Server> {
  // Auth middleware
  await setupAuth(app);

  // Auth routes
  app.get('/api/auth/user', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      res.json(user);
    } catch (error) {
      console.error("Error fetching user:", error);
      res.status(500).json({ message: "Failed to fetch user" });
    }
  });

  // Test BigCommerce API connection
  app.get('/api/bigcommerce/test', isAuthenticated, async (req, res) => {
    try {
      const clientId = process.env.BIGCOMMERCE_CLIENT_ID;
      const accessToken = process.env.BIGCOMMERCE_ACCESS_TOKEN;
      const apiPath = process.env.BIGCOMMERCE_API_PATH;
      
      if (!clientId || !accessToken || !apiPath) {
        return res.status(500).json({ 
          message: "BigCommerce API credentials not configured",
          details: {
            clientId: !!clientId,
            accessToken: !!accessToken,
            apiPath: !!apiPath,
            envVars: {
              BIGCOMMERCE_CLIENT_ID: !!process.env.BIGCOMMERCE_CLIENT_ID,
              BIGCOMMERCE_ACCESS_TOKEN: !!process.env.BIGCOMMERCE_ACCESS_TOKEN,
              BIGCOMMERCE_API_PATH: !!process.env.BIGCOMMERCE_API_PATH
            }
          }
        });
      }

      console.log('BigCommerce API Test - Using credentials:', {
        clientId: clientId ? clientId.substring(0, 8) + '...' : 'missing',
        accessToken: accessToken ? accessToken.substring(0, 8) + '...' : 'missing',
        apiPath: apiPath
      });

      // Test different API endpoints to identify credential type
      let testResponse;
      let testUrl;
      
      // Test v3 API with store-level credentials (use correct endpoint)
      testUrl = `${apiPath}store`;
      testResponse = await fetch(testUrl, {
        headers: {
          'X-Auth-Client': clientId,
          'X-Auth-Token': accessToken,
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        }
      });

      if (!testResponse.ok) {
        const errorText = await testResponse.text();
        console.error('BigCommerce API Error Details:', {
          status: testResponse.status,
          statusText: testResponse.statusText,
          testedUrl: testUrl,
          originalApiPath: apiPath,
          errorBody: errorText
        });
        
        return res.status(500).json({ 
          message: `BigCommerce API error: ${testResponse.status} ${testResponse.statusText}`,
          details: { 
            status: testResponse.status,
            statusText: testResponse.statusText,
            testedUrl: testUrl,
            apiPath: apiPath,
            hasClientId: !!clientId,
            hasToken: !!accessToken,
            errorBody: errorText,
            possibleSolutions: [
              "Check if API path is correct (should include store hash)",
              "Verify access token is valid and not expired", 
              "Ensure client ID matches the app that generated the token",
              "Check if using correct API version (v2 vs v3)",
              "Verify API scopes include required permissions"
            ]
          }
        });
      }

      const storeData = await testResponse.json();
      res.json({ 
        message: "BigCommerce API connection successful",
        store: {
          name: storeData.name,
          domain: storeData.domain
        }
      });

    } catch (error) {
      console.error('BigCommerce API test error:', error);
      res.status(500).json({ 
        message: "Failed to test BigCommerce API connection",
        error: error instanceof Error ? error.message : "Unknown error"
      });
    }
  });
  
  // BigCommerce API integration (protected routes)
  app.get("/api/orders/:orderId", isAuthenticated, async (req, res) => {
    try {
      const { orderId } = req.params;
      
      // Check if order exists in local storage first
      const existingOrder = await storage.getOrderByBigCommerceId(orderId);
      if (existingOrder) {
        return res.json(existingOrder);
      }

      // Fetch from BigCommerce API using new environment variables
      const clientId = process.env.BIGCOMMERCE_CLIENT_ID;
      const accessToken = process.env.BIGCOMMERCE_ACCESS_TOKEN;
      const apiPath = process.env.BIGCOMMERCE_API_PATH;
      
      if (!clientId || !accessToken || !apiPath) {
        return res.status(500).json({ 
          message: "BigCommerce API credentials not configured. Please set BIGCOMMERCE_CLIENT_ID, BIGCOMMERCE_ACCESS_TOKEN, and BIGCOMMERCE_API_PATH environment variables." 
        });
      }

      // Fetch order details (orders are in v2 API)
      const orderResponse = await fetch(
        `${apiPath.replace('/v3/', '/v2/')}orders/${orderId}`,
        {
          headers: {
            'X-Auth-Client': clientId,
            'X-Auth-Token': accessToken,
            'Content-Type': 'application/json',
            'Accept': 'application/json'
          }
        }
      );

      if (!orderResponse.ok) {
        if (orderResponse.status === 404) {
          return res.status(404).json({ message: `Order ${orderId} not found` });
        }
        throw new Error(`BigCommerce API error: ${orderResponse.status}`);
      }

      const orderData: BigCommerceOrder = await orderResponse.json();

      // Fetch order products
      const productsResponse = await fetch(
        `${apiPath.replace('/v3/', '/v2/')}orders/${orderId}/products`,
        {
          headers: {
            'X-Auth-Client': clientId,
            'X-Auth-Token': accessToken,
            'Content-Type': 'application/json',
            'Accept': 'application/json'
          }
        }
      );

      if (!productsResponse.ok) {
        throw new Error(`BigCommerce API error: ${productsResponse.status}`);
      }

      const productsData: BigCommerceProduct[] = await productsResponse.json();

      // Fetch shipping addresses
      const shippingResponse = await fetch(
        `${apiPath.replace('/v3/', '/v2/')}orders/${orderId}/shipping_addresses`,
        {
          headers: {
            'X-Auth-Client': clientId,
            'X-Auth-Token': accessToken,
            'Content-Type': 'application/json',
            'Accept': 'application/json'
          }
        }
      );

      let shippingData = [];
      if (shippingResponse.ok) {
        shippingData = await shippingResponse.json();
      }

      // Create local order record
      const orderToInsert = insertOrderSchema.parse({
        bigcommerceOrderId: orderId,
        customerName: `${orderData.billing_address.first_name} ${orderData.billing_address.last_name}`,
        customerEmail: orderData.billing_address.email,
        items: productsData.map(product => ({
          sku: product.sku,
          name: product.name,
          quantity: product.quantity,
          productId: product.product_id.toString()
        }))
      });

      const savedOrder = await storage.createOrder(orderToInsert);
      
      // Enhanced response with shipping information
      const enhancedOrder = {
        ...savedOrder,
        bigcommerceData: {
          orderDetails: {
            id: orderData.id,
            status: orderData.status,
            date_created: (orderData as any).date_created,
            date_modified: (orderData as any).date_modified,
            subtotal_ex_tax: (orderData as any).subtotal_ex_tax,
            subtotal_inc_tax: (orderData as any).subtotal_inc_tax,
            total_ex_tax: (orderData as any).total_ex_tax,
            total_inc_tax: (orderData as any).total_inc_tax,
            shipping_cost_ex_tax: (orderData as any).shipping_cost_ex_tax,
            shipping_cost_inc_tax: (orderData as any).shipping_cost_inc_tax
          },
          billingAddress: orderData.billing_address,
          shippingAddresses: shippingData,
          products: productsData
        }
      };
      
      res.json(enhancedOrder);

    } catch (error) {
      console.error('Error fetching order:', error);
      res.status(500).json({ 
        message: error instanceof Error ? error.message : "Failed to fetch order from BigCommerce" 
      });
    }
  });

  // Get fulfillment logs
  app.get("/api/fulfillment-logs", isAuthenticated, async (req, res) => {
    try {
      const { search } = req.query;
      
      let logs;
      if (search && typeof search === 'string') {
        logs = await storage.searchFulfillmentLogs(search);
      } else {
        logs = await storage.getFulfillmentLogs();
      }
      
      res.json(logs);
    } catch (error) {
      console.error('Error fetching fulfillment logs:', error);
      res.status(500).json({ message: "Failed to fetch fulfillment logs" });
    }
  });

  // Get fulfillment logs for specific order
  app.get("/api/fulfillment-logs/order/:orderId", isAuthenticated, async (req, res) => {
    try {
      const { orderId } = req.params;
      const logs = await storage.getFulfillmentLogsByOrderId(orderId);
      res.json(logs);
    } catch (error) {
      console.error('Error fetching order fulfillment logs:', error);
      res.status(500).json({ message: "Failed to fetch order fulfillment logs" });
    }
  });

  // Create fulfillment log
  app.post("/api/fulfillment-logs", isAuthenticated, async (req, res) => {
    try {
      const logData = insertFulfillmentLogSchema.parse(req.body);
      const savedLog = await storage.createFulfillmentLog(logData);
      res.status(201).json(savedLog);
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ message: "Invalid fulfillment log data", errors: error.errors });
      } else {
        console.error('Error creating fulfillment log:', error);
        res.status(500).json({ message: "Failed to create fulfillment log" });
      }
    }
  });

  // Product lookup by SKU or barcode
  app.get("/api/products/lookup/:identifier", isAuthenticated, async (req, res) => {
    try {
      const { identifier } = req.params;
      
      const clientId = process.env.BIGCOMMERCE_CLIENT_ID;
      const accessToken = process.env.BIGCOMMERCE_ACCESS_TOKEN;
      const apiPath = process.env.BIGCOMMERCE_API_PATH;
      
      if (!clientId || !accessToken || !apiPath) {
        return res.status(500).json({ 
          message: "BigCommerce API credentials not configured. Please set BIGCOMMERCE_CLIENT_ID, BIGCOMMERCE_ACCESS_TOKEN, and BIGCOMMERCE_API_PATH environment variables." 
        });
      }

      // Search for product by SKU first (parent products)
      let productResponse = await fetch(
        `${apiPath}catalog/products?sku=${encodeURIComponent(identifier)}`,
        {
          headers: {
            'X-Auth-Client': clientId,
            'X-Auth-Token': accessToken,
            'Content-Type': 'application/json',
            'Accept': 'application/json'
          }
        }
      );

      let products = [];
      let foundVariant: any = null;
      
      if (productResponse.ok) {
        const data = await productResponse.json();
        products = data.data || [];
      }

      // If no parent product found by SKU, search product variants
      if (products.length === 0) {
        console.log(`Searching variants for SKU: ${identifier}`);
        
        // Try multiple approaches to find variants
        let variantResponse = await fetch(
          `${apiPath}catalog/products/variants?sku=${encodeURIComponent(identifier)}`,
          {
            headers: {
              'X-Auth-Client': clientId,
              'X-Auth-Token': accessToken,
              'Content-Type': 'application/json',
              'Accept': 'application/json'
            }
          }
        );

        // If direct SKU search fails, try searching without the sku parameter and filter manually
        if (!variantResponse.ok) {
          console.log(`Direct variant SKU search failed, trying broader search`);
          variantResponse = await fetch(
            `${apiPath}catalog/products/variants?limit=250`,
            {
              headers: {
                'X-Auth-Client': clientId,
                'X-Auth-Token': accessToken,
                'Content-Type': 'application/json',
                'Accept': 'application/json'
              }
            }
          );
        }

        console.log(`Variant search response status: ${variantResponse.status}`);
        
        if (variantResponse.ok) {
          const variantData = await variantResponse.json();
          let variants = variantData.data || [];
          console.log(`Found ${variants.length} total variants`);
          
          // If we did a broad search, filter by SKU manually
          if (variants.length > 0 && !variantResponse.url.includes(`sku=${encodeURIComponent(identifier)}`)) {
            variants = variants.filter((variant: any) => 
              variant.sku && variant.sku.toLowerCase() === identifier.toLowerCase()
            );
            console.log(`After SKU filtering: ${variants.length} variants`);
          }
          
          if (variants.length > 0) {
            foundVariant = variants[0];
            console.log(`Found variant for product ID: ${foundVariant.product_id}`);
            
            // Get variant option values for display
            if (foundVariant.option_values && foundVariant.option_values.length > 0) {
              console.log(`Processing ${foundVariant.option_values.length} option values`);
              const optionDetailsPromises = foundVariant.option_values.map(async (optionValue: any) => {
                const optionResponse = await fetch(
                  `${apiPath}catalog/products/${foundVariant.product_id}/options/${optionValue.option_id}`,
                  {
                    headers: {
                      'X-Auth-Client': clientId,
                      'X-Auth-Token': accessToken,
                      'Content-Type': 'application/json',
                      'Accept': 'application/json'
                    }
                  }
                );
                
                if (optionResponse.ok) {
                  const optionData = await optionResponse.json();
                  return {
                    option_name: optionData.data.display_name,
                    option_value: optionValue.label
                  };
                }
                return null;
              });
              
              const optionDetails = await Promise.all(optionDetailsPromises);
              foundVariant.option_details = optionDetails.filter(Boolean);
              console.log(`Processed option details:`, foundVariant.option_details);
            }
            
            // Get the parent product for the variant
            const parentResponse = await fetch(
              `${apiPath}catalog/products/${foundVariant.product_id}`,
              {
                headers: {
                  'X-Auth-Client': clientId,
                  'X-Auth-Token': accessToken,
                  'Content-Type': 'application/json',
                  'Accept': 'application/json'
                }
              }
            );

            if (parentResponse.ok) {
              const parentData = await parentResponse.json();
              products = [parentData.data];
              console.log(`Retrieved parent product: ${parentData.data.name}`);
            }
          }
        } else {
          console.log(`Variant search failed with status: ${variantResponse.status}`);
          const errorText = await variantResponse.text();
          console.log(`Variant search error: ${errorText}`);
        }
      }

      // If no product found by SKU, try searching by UPC
      if (products.length === 0) {
        productResponse = await fetch(
          `${apiPath}catalog/products?upc=${encodeURIComponent(identifier)}`,
          {
            headers: {
              'X-Auth-Client': clientId,
              'X-Auth-Token': accessToken,
              'Content-Type': 'application/json',
              'Accept': 'application/json'
            }
          }
        );

        if (productResponse.ok) {
          const data = await productResponse.json();
          products = data.data || [];
        }
      }

      // If still no product found, try searching by GTIN
      if (products.length === 0) {
        productResponse = await fetch(
          `${apiPath}catalog/products?gtin=${encodeURIComponent(identifier)}`,
          {
            headers: {
              'X-Auth-Client': clientId,
              'X-Auth-Token': accessToken,
              'Content-Type': 'application/json',
              'Accept': 'application/json'
            }
          }
        );

        if (productResponse.ok) {
          const data = await productResponse.json();
          products = data.data || [];
        }
      }

      if (products.length === 0) {
        return res.status(404).json({ message: `Product not found for identifier: ${identifier}` });
      }

      const product = products[0];

      // Get product images
      const imagesResponse = await fetch(
        `${apiPath}catalog/products/${product.id}/images`,
        {
          headers: {
            'X-Auth-Client': clientId,
            'X-Auth-Token': accessToken,
            'Content-Type': 'application/json',
            'Accept': 'application/json'
          }
        }
      );

      let images = [];
      if (imagesResponse.ok) {
        const imagesData = await imagesResponse.json();
        images = imagesData.data || [];
      }

      // Format the response - use variant data if found, otherwise parent product data
      const productDetails: BigCommerceProductDetails = {
        id: product.id,
        name: foundVariant ? `${product.name} (${foundVariant.sku})` : product.name,
        sku: foundVariant ? foundVariant.sku : product.sku,
        description: product.description || '',
        price: foundVariant ? parseFloat(foundVariant.price || product.price || '0') : parseFloat(product.price || '0'),
        sale_price: foundVariant ? 
          (foundVariant.sale_price ? parseFloat(foundVariant.sale_price) : undefined) : 
          (product.sale_price ? parseFloat(product.sale_price) : undefined),
        inventory_level: foundVariant ? foundVariant.inventory_level : product.inventory_level,
        upc: foundVariant ? (foundVariant.upc || product.upc) : product.upc,
        gtin: foundVariant ? (foundVariant.gtin || product.gtin) : product.gtin,
        bin_picking_number: foundVariant ? (foundVariant.bin_picking_number || product.bin_picking_number) : product.bin_picking_number,
        images: images.map((img: any) => ({
          id: img.id,
          product_id: img.product_id,
          image_file: img.image_file,
          is_thumbnail: img.is_thumbnail,
          sort_order: img.sort_order,
          description: img.description || '',
          image_url: img.url_standard || img.url_thumbnail || '',
          standard_url: img.url_standard,
          thumbnail_url: img.url_thumbnail,
          tiny_url: img.url_tiny,
          zoom_url: img.url_zoom
        })),
        custom_url: product.custom_url,
        variant_options: foundVariant ? foundVariant.option_details : undefined
      };

      res.json(productDetails);

    } catch (error) {
      console.error('Error looking up product:', error);
      res.status(500).json({ 
        message: error instanceof Error ? error.message : "Failed to lookup product" 
      });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
