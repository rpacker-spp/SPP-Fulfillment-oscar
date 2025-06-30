import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertOrderSchema, insertFulfillmentLogSchema, type BigCommerceOrder, type BigCommerceProduct } from "@shared/schema";
import { z } from "zod";

export async function registerRoutes(app: Express): Promise<Server> {
  
  // BigCommerce API integration
  app.get("/api/orders/:orderId", async (req, res) => {
    try {
      const { orderId } = req.params;
      
      // Check if order exists in local storage first
      const existingOrder = await storage.getOrderByBigCommerceId(orderId);
      if (existingOrder) {
        return res.json(existingOrder);
      }

      // Fetch from BigCommerce API
      const storeHash = process.env.VITE_BC_STORE_HASH || process.env.BC_STORE_HASH;
      const accessToken = process.env.VITE_BC_ACCESS_TOKEN || process.env.BC_ACCESS_TOKEN;
      
      if (!storeHash || !accessToken) {
        return res.status(500).json({ 
          message: "BigCommerce API credentials not configured. Please set BC_STORE_HASH and BC_ACCESS_TOKEN environment variables." 
        });
      }

      // Fetch order details
      const orderResponse = await fetch(
        `https://api.bigcommerce.com/stores/${storeHash}/v2/orders/${orderId}`,
        {
          headers: {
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
        `https://api.bigcommerce.com/stores/${storeHash}/v2/orders/${orderId}/products`,
        {
          headers: {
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
      res.json(savedOrder);

    } catch (error) {
      console.error('Error fetching order:', error);
      res.status(500).json({ 
        message: error instanceof Error ? error.message : "Failed to fetch order from BigCommerce" 
      });
    }
  });

  // Get fulfillment logs
  app.get("/api/fulfillment-logs", async (req, res) => {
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
  app.get("/api/fulfillment-logs/order/:orderId", async (req, res) => {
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
  app.post("/api/fulfillment-logs", async (req, res) => {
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

  const httpServer = createServer(app);
  return httpServer;
}
