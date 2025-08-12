import type { Express, Request } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { sendPickListToSlack } from "./slack";
import { 
  insertOrderSchema, 
  insertFulfillmentLogSchema, 
  insertPickListSchema, 
  insertPickListItemSchema,
  insertB2bQuoteSchema,
  insertB2bQuoteItemSchema,
  insertB2bQuoteRuleSchema,
  type BigCommerceOrder, 
  type BigCommerceProduct, 
  type BigCommerceProductDetails,
  type User,
  type AuthorizedUser,
  products
} from "@shared/schema";
import { setupAuth, isAuthenticated } from "./replitAuth";
import { hashPassword, generateResetToken, generateTemporaryPassword } from "./auth-utils";
import { sendPasswordResetEmail, sendWelcomeEmail } from "./email-service";
import { z } from "zod";
import passport from "passport";
import { toZonedTime, fromZonedTime, format } from 'date-fns-tz';
import { ShippingConsignmentsService, B2BShippingService } from './shipping-consignments';
import OpenAI from "openai";

// Initialize OpenAI client
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// Use the AuthorizedUser type for authenticated requests
declare global {
  namespace Express {
    interface Request {
      user?: AuthorizedUser;
    }
  }
}

// Admin middleware
async function requireAdmin(req: Request, res: any, next: any) {
  try {
    const currentUserEmail = req.user?.email;
    if (!currentUserEmail) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const currentUser = await storage.getAuthorizedUserByEmail(currentUserEmail);
    if (!currentUser || currentUser.role !== 'admin') {
      return res.status(403).json({ message: "Admin access required" });
    }

    next();
  } catch (error) {
    return res.status(500).json({ message: "Internal server error" });
  }
}

// Helper functions for BigCommerce orders
function getScanStatusForOrder(orderId: string, fulfillmentLogs: any[]): string {
  const logs = fulfillmentLogs.filter(log => log.orderId === orderId);
  if (logs.length === 0) return "Not Scanned";
  
  const latestLog = logs[0]; // Logs are sorted by timestamp desc
  if (latestLog.status === 'fulfilled') return 'Scanned';
  
  // For partial/incomplete, check if any items have been scanned or manually entered
  if (latestLog.status === 'partial' || latestLog.status === 'incomplete') {
    const hasAnyProgress = latestLog.items && latestLog.items.some((item: any) => 
      (item.scanned && item.scanned > 0) || (item.manual && item.manual > 0)
    );
    return hasAnyProgress ? 'Partial' : 'Incomplete';
  }
  
  return 'Incomplete';
}

async function getFulfillmentDetailsForOrder(orderId: string, fulfillmentLogs: any[]): Promise<any | null> {
  const logs = fulfillmentLogs.filter(log => log.orderId === orderId);
  if (logs.length === 0) return null;
  
  const fulfilledLog = logs.find(log => log.status === 'fulfilled');
  if (!fulfilledLog) return null;
  
  // Get proper user display name
  let userDisplay = 'Unknown User';
  if (fulfilledLog.completedBy) {
    const user = await storage.getUser(fulfilledLog.completedBy);
    userDisplay = user ? (user.firstName && user.lastName ? 
      `${user.firstName} ${user.lastName}` : 
      user.email || fulfilledLog.completedBy) : fulfilledLog.completedBy;
  }
  
  return {
    timestamp: fulfilledLog.timestamp,
    completedBy: userDisplay
  };
}

export async function registerRoutes(app: Express): Promise<Server> {
  // Auth middleware
  await setupAuth(app);

  // Auth routes
  app.get('/api/auth/user', isAuthenticated, async (req: any, res) => {
    try {
      const authorizedUser = req.user;
      console.log('AUTH DEBUG - req.user:', JSON.stringify(authorizedUser, null, 2));
      
      // Convert to User format for frontend
      const userId = authorizedUser.id.toString();
      const user = {
        id: userId,
        email: authorizedUser.email,
        firstName: authorizedUser.name ? authorizedUser.name.split(' ')[0] : null,
        lastName: authorizedUser.name ? authorizedUser.name.split(' ').slice(1).join(' ') : null,
        profileImageUrl: authorizedUser.profilePicture || null,
        role: authorizedUser.role, // Include the role from authorized_users table
        createdAt: authorizedUser.createdAt,
        updatedAt: new Date()
      };

      console.log('AUTH DEBUG - user to return:', JSON.stringify(user, null, 2));

      // Upsert to main users table for consistency
      await storage.upsertUser(user);
      
      res.json(user);
    } catch (error) {
      console.error("Error fetching user:", error);
      res.status(500).json({ message: "Failed to fetch user" });
    }
  });

  // Auth status endpoint for Replit Auth tab
  app.get('/api/auth/status', (req: any, res) => {
    res.json({
      configured: true,
      provider: 'replit',
      loginUrl: '/api/login',
      logoutUrl: '/api/logout',
      callbackUrl: '/api/callback',
      isAuthenticated: !!req.session?.user,
      endpoints: {
        login: '/api/login',
        logout: '/api/logout',
        callback: '/api/callback',
        user: '/api/auth/user'
      }
    });
  });

  // Debug endpoint for OAuth configuration
  app.get('/api/auth/debug', (req: any, res) => {
    const protocol = req.get('x-forwarded-proto') || req.protocol || 'https';
    const host = req.get('host');
    const callbackUrl = `${protocol}://${host}/api/auth/google/callback`;
    
    res.json({
      currentDomain: host,
      protocol: protocol,
      callbackUrl: callbackUrl,
      googleClientConfigured: !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
      headers: {
        'x-forwarded-proto': req.get('x-forwarded-proto'),
        'host': req.get('host')
      }
    });
  });

  // Local login route
  app.post('/api/auth/login', (req, res, next) => {
    passport.authenticate('local', (err: any, user: any, info: any) => {
      if (err) {
        return res.status(500).json({ message: 'Authentication error' });
      }
      if (!user) {
        return res.status(401).json({ message: info?.message || 'Authentication failed' });
      }
      
      req.logIn(user, (err) => {
        if (err) {
          return res.status(500).json({ message: 'Login error' });
        }
        return res.json({ message: 'Login successful', user: { email: user.email, name: user.name } });
      });
    })(req, res, next);
  });

  // Change password route
  app.post('/api/auth/change-password', isAuthenticated, async (req: any, res) => {
    try {
      const { currentPassword, newPassword } = req.body;
      const userId = req.user.id;

      if (!currentPassword || !newPassword) {
        return res.status(400).json({ message: 'Current password and new password are required' });
      }

      // Get current user from authorized users
      const user = await storage.getAuthorizedUsers().then(users => 
        users.find(u => u.id === userId)
      );

      if (!user || !user.hashedPassword) {
        return res.status(400).json({ message: 'User not found or no password set' });
      }

      // Verify current password
      const { verifyPassword, hashPassword } = await import('./auth-utils');
      const isCurrentPasswordValid = await verifyPassword(currentPassword, user.hashedPassword);
      
      if (!isCurrentPasswordValid) {
        return res.status(400).json({ message: 'Current password is incorrect' });
      }

      // Hash new password
      const hashedNewPassword = await hashPassword(newPassword);

      // Update password
      await storage.updateAuthorizedUser(userId, {
        hashedPassword: hashedNewPassword,
      });

      res.json({ message: 'Password changed successfully' });
    } catch (error) {
      console.error('Error changing password:', error);
      res.status(500).json({ message: 'Failed to change password' });
    }
  });

  // Google OAuth routes
  app.get('/api/auth/google', passport.authenticate('google', { scope: ['profile', 'email'] }));

  app.get('/api/auth/google/callback',
    (req, res, next) => {
      passport.authenticate('google', (err: any, user: any, info: any) => {
        if (err) {
          console.error('Google OAuth error:', err);
          return res.redirect('/login?error=auth_failed');
        }
        if (!user) {
          console.error('Google OAuth failed - no user:', info);
          if (info?.message === 'Email not authorized') {
            return res.redirect('/login?error=unauthorized');
          } else if (info?.message === 'Account is inactive') {
            return res.redirect('/login?error=inactive');
          }
          return res.redirect('/login?error=auth_failed');
        }
        
        req.logIn(user, (err) => {
          if (err) {
            console.error('Login error after Google OAuth:', err);
            return res.redirect('/login?error=auth_failed');
          }
          return res.redirect('/');
        });
      })(req, res, next);
    }
  );

  // Logout endpoints
  app.post("/api/auth/logout", (req, res) => {
    req.logout(() => {
      req.session.destroy(() => {
        res.json({ message: 'Logged out successfully' });
      });
    });
  });

  app.get("/api/logout", (req, res) => {
    req.logout(() => {
      req.session.destroy(() => {
        res.redirect("/");
      });
    });
  });

  // Legacy login endpoint (for backward compatibility)
  app.get("/api/login", (req, res) => {
    res.redirect('/login');
  });

  // Profile management routes
  app.put('/api/profile', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.id;
      const { firstName, lastName, email } = req.body;

      const updatedUser = await storage.updateUser(userId, {
        firstName,
        lastName,
        email,
        updatedAt: new Date(),
      });

      res.json(updatedUser);
    } catch (error) {
      console.error("Error updating profile:", error);
      res.status(500).json({ message: "Failed to update profile" });
    }
  });

  app.put('/api/profile/password', isAuthenticated, async (req: any, res) => {
    try {
      const { currentPassword, newPassword } = req.body;
      
      // Note: In a real application, you would verify the current password
      // and hash the new password before storing it. Since we're using OAuth,
      // password changes would typically be handled by the OAuth provider.
      res.status(501).json({ 
        message: "Password changes are handled through your OAuth provider (Replit Auth)" 
      });
    } catch (error) {
      console.error("Error changing password:", error);
      res.status(500).json({ message: "Failed to change password" });
    }
  });

  app.post('/api/profile/avatar', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.id;
      
      // Note: In a real application, you would handle file upload
      // For now, we'll simulate avatar upload with a placeholder
      const avatarUrl = `https://api.dicebear.com/7.x/initials/svg?seed=${userId}&backgroundColor=3b82f6`;
      
      const updatedUser = await storage.updateUser(userId, {
        profileImageUrl: avatarUrl,
        updatedAt: new Date(),
      });

      res.json({ profileImageUrl: avatarUrl, user: updatedUser });
    } catch (error) {
      console.error("Error uploading avatar:", error);
      res.status(500).json({ message: "Failed to upload avatar" });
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
      
      // Get BigCommerce credentials
      const clientId = process.env.BIGCOMMERCE_CLIENT_ID;
      const accessToken = process.env.BIGCOMMERCE_ACCESS_TOKEN;
      const apiPath = process.env.BIGCOMMERCE_API_PATH;
      
      // Check if order exists in local storage first
      const existingOrder = await storage.getOrderByBigCommerceId(orderId);
      if (existingOrder) {
        // Use locally synced data - trust the sync process instead of making API calls
        console.log('Returning locally synced order for', orderId);
        
        // Determine order status capabilities based on synced data
        const fulfillableStatuses = ['Order Confirmed', 'Awaiting Shipment', 'Awaiting Fulfillment'];
        const completedStatuses = ['Completed', 'Shipped'];
        const blockedStatuses = ['Cancelled', 'Refunded', 'Partial Refund', 'Incomplete'];
        const orderStatus = existingOrder.orderStatus || 'Unknown';
        
        const canFulfill = fulfillableStatuses.some(status => 
          status.toLowerCase() === orderStatus.toLowerCase()
        );
        
        const isCompleted = completedStatuses.some(status => 
          status.toLowerCase() === orderStatus.toLowerCase()
        );
        
        const isBlocked = blockedStatuses.some(status => 
          status.toLowerCase() === orderStatus.toLowerCase()
        );
        
        // Return the locally synced order with status flags and all saved details
        const enhancedOrder = {
          ...existingOrder,
          canFulfill,
          canView: true,
          isBlocked,
          orderStatus: existingOrder.orderStatus || orderStatus
        };
        
        // Ensure bigcommerceData structure exists for backward compatibility
        if (!enhancedOrder.bigcommerceData) {
          enhancedOrder.bigcommerceData = {
            orderDetails: {
              id: parseInt(orderId),
              status: existingOrder.orderStatus || orderStatus,
              date_created: existingOrder.dateCreated || existingOrder.createdAt,
              date_modified: existingOrder.dateModified || existingOrder.updatedAt,
              subtotal_ex_tax: existingOrder.subtotalExTax,
              subtotal_inc_tax: existingOrder.subtotalIncTax,
              total_ex_tax: existingOrder.totalExTax,
              total_inc_tax: existingOrder.totalIncTax,
              shipping_cost_ex_tax: existingOrder.shippingCostExTax,
              shipping_cost_inc_tax: existingOrder.shippingCostIncTax
            },
            billingAddress: {
              first_name: existingOrder.billingFirstName || existingOrder.customerName?.split(' ')[0] || 'Unknown',
              last_name: existingOrder.billingLastName || existingOrder.customerName?.split(' ').slice(1).join(' ') || '',
              email: existingOrder.customerEmail || 'unknown@email.com',
              company: existingOrder.billingCompany,
              street_1: existingOrder.billingStreet1,
              street_2: existingOrder.billingStreet2,
              city: existingOrder.billingCity,
              state: existingOrder.billingState,
              zip: existingOrder.billingZip,
              country: existingOrder.billingCountry,
              phone: existingOrder.billingPhone
            },
            shippingAddresses: existingOrder.shippingFirstName ? [{
              first_name: existingOrder.shippingFirstName,
              last_name: existingOrder.shippingLastName,
              company: existingOrder.shippingCompany,
              street_1: existingOrder.shippingStreet1,
              street_2: existingOrder.shippingStreet2,
              city: existingOrder.shippingCity,
              state: existingOrder.shippingState,
              zip: existingOrder.shippingZip,
              country: existingOrder.shippingCountry,
              phone: existingOrder.shippingPhone,
              shipping_method: existingOrder.shippingMethod
            }] : [],
            shipments: existingOrder.trackingNumber ? [{
              tracking_number: existingOrder.trackingNumber,
              shipping_provider: existingOrder.carrier,
              date_created: existingOrder.dateShipped
            }] : [],
            products: existingOrder.items || []
          };
        }
        
        return res.json(enhancedOrder);
      }
      


      // Fetch from BigCommerce API using environment variables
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

      // Check order status and determine access level
      const fulfillableStatuses = ['Order Confirmed', 'Awaiting Shipment', 'Awaiting Fulfillment'];
      const completedStatuses = ['Completed', 'Shipped'];
      const blockedStatuses = ['Cancelled', 'Refunded', 'Partial Refund', 'Incomplete'];
      const orderStatus = orderData.status?.trim() || '';
      
      console.log(`Order ${orderId} status check: "${orderStatus}" (type: ${typeof orderStatus})`);
      console.log('Fulfillable statuses:', fulfillableStatuses);
      console.log('Completed statuses:', completedStatuses);
      console.log('Blocked statuses:', blockedStatuses);
      
      // Case-insensitive comparison to handle potential formatting differences
      const canFulfill = fulfillableStatuses.some(status => 
        status.toLowerCase() === orderStatus.toLowerCase()
      );
      
      const isCompleted = completedStatuses.some(status => 
        status.toLowerCase() === orderStatus.toLowerCase()
      );
      
      const isBlocked = blockedStatuses.some(status => 
        status.toLowerCase() === orderStatus.toLowerCase()
      );
      
      console.log('Can fulfill:', canFulfill);
      console.log('Is completed:', isCompleted);
      console.log('Is blocked:', isBlocked);
      
      // Allow viewing of all orders including cancelled/refunded, but control fulfillment access
      const canView = canFulfill || isCompleted || isBlocked;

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

      // Fetch shipment data for completed/shipped orders
      let shipmentData = [];
      if (['Completed', 'Shipped'].some(status => status.toLowerCase() === orderStatus.toLowerCase())) {
        try {
          const shipmentResponse = await fetch(
            `${apiPath.replace('/v3/', '/v2/')}orders/${orderId}/shipments`,
            {
              headers: {
                'X-Auth-Client': clientId,
                'X-Auth-Token': accessToken,
                'Content-Type': 'application/json',
                'Accept': 'application/json'
              }
            }
          );

          if (shipmentResponse.ok) {
            const responseText = await shipmentResponse.text();
            if (responseText.trim()) {
              shipmentData = JSON.parse(responseText);
            }
          }
        } catch (error) {
          console.warn('Failed to fetch shipment data:', error);
        }
      }

      // Create local order record with all comprehensive details
      const primaryShipping = shippingData && shippingData.length > 0 ? shippingData[0] : null;
      const firstShipment = shipmentData && shipmentData.length > 0 ? shipmentData[0] : null;
      
      const orderToInsert = insertOrderSchema.parse({
        bigcommerceOrderId: orderId,
        customerName: `${orderData.billing_address.first_name} ${orderData.billing_address.last_name}`,
        customerEmail: orderData.billing_address.email,
        items: await Promise.all(productsData.map(async product => {
          // Look up bin picking number from our products table
          let binPickingNumber = null;
          const localProduct = await storage.getProductBySku(product.sku);
          if (localProduct) {
            binPickingNumber = localProduct.binPickingNumber;
          }
          
          return {
            sku: product.sku,
            name: product.name,
            quantity: product.quantity,
            productId: product.product_id.toString(),
            product_id: product.product_id.toString(),
            price_inc_tax: product.price_inc_tax,
            price_ex_tax: product.price_ex_tax,
            total_inc_tax: product.total_inc_tax,
            total_ex_tax: product.total_ex_tax,
            binPickingNumber: binPickingNumber
          };
        })),
        orderStatus: orderData.status,
        orderTotal: (orderData as any).total_inc_tax,
        shippingMethod: primaryShipping?.shipping_method || null,
        // Financial details
        subtotalExTax: (orderData as any).subtotal_ex_tax,
        subtotalIncTax: (orderData as any).subtotal_inc_tax,
        totalExTax: (orderData as any).total_ex_tax,
        totalIncTax: (orderData as any).total_inc_tax,
        shippingCostExTax: (orderData as any).shipping_cost_ex_tax,
        shippingCostIncTax: (orderData as any).shipping_cost_inc_tax,
        // Billing address
        billingFirstName: orderData.billing_address?.first_name || null,
        billingLastName: orderData.billing_address?.last_name || null,
        billingCompany: orderData.billing_address?.company || null,
        billingStreet1: orderData.billing_address?.street_1 || null,
        billingStreet2: orderData.billing_address?.street_2 || null,
        billingCity: orderData.billing_address?.city || null,
        billingState: orderData.billing_address?.state || null,
        billingZip: orderData.billing_address?.zip || null,
        billingCountry: orderData.billing_address?.country || null,
        billingPhone: orderData.billing_address?.phone || null,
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
        dateCreated: (orderData as any).date_created ? new Date((orderData as any).date_created) : null,
        dateModified: (orderData as any).date_modified ? new Date((orderData as any).date_modified) : null
      });

      const savedOrder = await storage.createOrder(orderToInsert);
      
      // Enhanced response with shipping information
      const enhancedOrder = {
        ...savedOrder,
        canFulfill: canFulfill,
        canView: canView,
        isBlocked: isBlocked,
        orderStatus: orderStatus,
        bigcommerceData: {
          orderDetails: {
            id: orderData.id,
            status: orderData.status,
            date_created: (orderData as any).date_created,
            date_modified: (orderData as any).date_modified,
            date_shipped: (orderData as any).date_shipped,
            subtotal_ex_tax: (orderData as any).subtotal_ex_tax,
            subtotal_inc_tax: (orderData as any).subtotal_inc_tax,
            total_ex_tax: (orderData as any).total_ex_tax,
            total_inc_tax: (orderData as any).total_inc_tax,
            shipping_cost_ex_tax: (orderData as any).shipping_cost_ex_tax,
            shipping_cost_inc_tax: (orderData as any).shipping_cost_inc_tax,
            shipping_addresses: shippingData
          },
          billingAddress: orderData.billing_address,
          shippingAddresses: shippingData,
          shipments: shipmentData,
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

  // Get all orders from local storage
  app.get("/api/orders", isAuthenticated, async (req, res) => {
    try {
      const orders = await storage.getAllOrders();
      // Return orders with local database data only - no BigCommerce API calls
      res.json(orders);
    } catch (error) {
      console.error('Error fetching orders:', error);
      res.status(500).json({ message: "Failed to fetch orders" });
    }
  });

  // Update order communication status
  app.put("/api/orders/:orderId/communication-status", isAuthenticated, async (req, res) => {
    try {
      const { orderId } = req.params;
      const { status } = req.body;

      // Validate status
      const validStatuses = ["Not Contacted", "Customer Contacted", "Awaiting Response", "Manual Verification Required"];
      if (!validStatuses.includes(status)) {
        return res.status(400).json({ message: "Invalid communication status" });
      }

      const updatedOrder = await storage.updateOrderCommunicationStatus(orderId, status);
      res.json(updatedOrder);
    } catch (error) {
      console.error('Error updating communication status:', error);
      res.status(500).json({ message: "Failed to update communication status" });
    }
  });

  // Fetch BigCommerce status for multiple orders
  app.post("/api/orders/bc-status", isAuthenticated, async (req, res) => {
    try {
      const { orderIds } = req.body;
      
      if (!Array.isArray(orderIds) || orderIds.length === 0) {
        return res.status(400).json({ message: "Order IDs array is required" });
      }

      // Limit to 20 orders at a time to avoid rate limiting
      const limitedOrderIds = orderIds.slice(0, 20);
      
      const clientId = process.env.BIGCOMMERCE_CLIENT_ID;
      const accessToken = process.env.BIGCOMMERCE_ACCESS_TOKEN;
      const apiPath = process.env.BIGCOMMERCE_API_PATH;
      
      if (!clientId || !accessToken || !apiPath) {
        return res.status(200).json({ statuses: {} });
      }

      const statuses: Record<string, string> = {};
      
      // Fetch status for each order with rate limiting
      for (const orderId of limitedOrderIds) {
        try {
          const response = await fetch(`${apiPath.replace('/v3/', '/v2/')}orders/${orderId}`, {
            headers: {
              'X-Auth-Client': clientId,
              'X-Auth-Token': accessToken,
              'Content-Type': 'application/json',
              'Accept': 'application/json'
            }
          });

          if (response.ok) {
            const orderData = await response.json();
            statuses[orderId] = orderData.status;
          }
          
          // Small delay to avoid rate limiting
          await new Promise(resolve => setTimeout(resolve, 50));
        } catch (error) {
          console.error(`Failed to fetch BC status for order ${orderId}:`, error);
        }
      }

      res.json({ statuses });
    } catch (error) {
      console.error('Error fetching BC statuses:', error);
      res.status(500).json({ message: "Failed to fetch BC statuses" });
    }
  });

  // Fetch BigCommerce product pricing for an order
  app.get('/api/orders/:bigcommerceOrderId/products', isAuthenticated, async (req, res) => {
    try {
      const { bigcommerceOrderId } = req.params;
      const storeHash = process.env.BIGCOMMERCE_STORE_HASH || process.env.BC_STORE_HASH;
      const accessToken = process.env.BIGCOMMERCE_ACCESS_TOKEN || process.env.BC_ACCESS_TOKEN;

      if (!storeHash || !accessToken) {
        return res.status(500).json({ message: 'BigCommerce credentials not configured' });
      }

      const productsUrl = `https://api.bigcommerce.com/stores/${storeHash}/v2/orders/${bigcommerceOrderId}/products`;
      const productsResponse = await fetch(productsUrl, {
        headers: {
          'X-Auth-Token': accessToken,
          'Accept': 'application/json'
        }
      });

      if (!productsResponse.ok) {
        console.error('BigCommerce API error:', productsResponse.status, productsResponse.statusText);
        return res.status(productsResponse.status).json({ message: 'Failed to fetch product data from BigCommerce' });
      }

      const products = await productsResponse.json();
      
      // Map products to include pricing information
      const productsWithPricing = products.map((product: any) => ({
        sku: product.sku,
        name: product.name,
        quantity: product.quantity,
        price_ex_tax: product.price_ex_tax,
        price_inc_tax: product.price_inc_tax,
        total_ex_tax: product.total_ex_tax,
        total_inc_tax: product.total_inc_tax
      }));

      res.json(productsWithPricing);
    } catch (error) {
      console.error('Error fetching BigCommerce product data:', error);
      res.status(500).json({ message: 'Failed to fetch product pricing' });
    }
  });

  // Get BigCommerce orders with date filtering (fetches ALL orders in date range)
  app.get("/api/bigcommerce/orders", isAuthenticated, async (req, res) => {
    try {
      const { 
        sort = 'date_created:desc',
        min_date_created,
        max_date_created
      } = req.query;
      
      const clientId = process.env.BIGCOMMERCE_CLIENT_ID;
      const accessToken = process.env.BIGCOMMERCE_ACCESS_TOKEN;
      const apiPath = process.env.BIGCOMMERCE_API_PATH;
      
      if (!clientId || !accessToken || !apiPath) {
        return res.status(500).json({ 
          message: "BigCommerce API credentials not configured. Please set BIGCOMMERCE_CLIENT_ID, BIGCOMMERCE_ACCESS_TOKEN, and BIGCOMMERCE_API_PATH environment variables." 
        });
      }

      // Fetch ALL orders in the date range using pagination
      let allOrders: any[] = [];
      let currentPage = 1;
      const limit = 250; // Max limit per BigCommerce API
      let hasMorePages = true;

      while (hasMorePages) {
        // Build query parameters for this page
        const queryParams = new URLSearchParams({
          page: currentPage.toString(),
          limit: limit.toString(),
          sort: sort.toString()
        });

        // Add date filtering parameters if provided
        if (min_date_created) {
          queryParams.append('min_date_created', min_date_created.toString());
        }
        if (max_date_created) {
          queryParams.append('max_date_created', max_date_created.toString());
        }

        // Fetch this page of orders from BigCommerce
        const ordersResponse = await fetch(
          `${apiPath.replace('/v3/', '/v2/')}orders?${queryParams}`,
          {
            headers: {
              'X-Auth-Client': clientId,
              'X-Auth-Token': accessToken,
              'Content-Type': 'application/json',
              'Accept': 'application/json'
            }
          }
        );

        if (!ordersResponse.ok) {
          throw new Error(`BigCommerce API error: ${ordersResponse.status}`);
        }

        const pageData = await ordersResponse.json();
        
        // Add orders from this page
        allOrders = allOrders.concat(pageData);
        
        // Check if we have more pages
        hasMorePages = pageData.length === limit;
        currentPage++;
        
        // Safety limit to prevent infinite loops
        if (currentPage > 100) {
          console.warn('Reached maximum page limit for BigCommerce orders fetch');
          break;
        }
      }

      console.log(`Fetched ${allOrders.length} orders from BigCommerce across ${currentPage - 1} pages`);
      
      // Get fulfillment logs to determine scan status
      const fulfillmentLogs = await storage.getFulfillmentLogs();
      console.log(`Found ${fulfillmentLogs.length} fulfillment logs in database`);
      
      // Check if our test orders are in the fetched data
      const testOrders = allOrders.filter(order => order.id === 465928 || order.id === 465918);
      console.log(`Test orders found in BigCommerce data:`, testOrders.map(o => o.id));
      
      // Check if our test orders have fulfillment logs
      const testLogs = fulfillmentLogs.filter(log => log.orderId === '465928' || log.orderId === '465918');
      console.log(`Test order fulfillment logs:`, testLogs.map(log => ({ orderId: log.orderId, status: log.status })));
      
      // Enhance orders with scan status
      const enhancedOrders = await Promise.all(allOrders.map(async (order: any) => {
        const scanStatus = getScanStatusForOrder(order.id.toString(), fulfillmentLogs);
        const fulfillmentDetails = await getFulfillmentDetailsForOrder(order.id.toString(), fulfillmentLogs);
        
        // Debug logging for specific orders
        if (order.id === 465928 || order.id === 465918) {
          console.log(`Debug order ${order.id}:`, {
            scanStatus,
            fulfillmentDetails,
            logsForOrder: fulfillmentLogs.filter(log => log.orderId === order.id.toString())
          });
        }
        
        return {
          ...order,
          scanStatus,
          fulfillmentDetails
        };
      }));

      res.json(enhancedOrders);

    } catch (error) {
      console.error('Error fetching BigCommerce orders:', error);
      res.status(500).json({ 
        message: error instanceof Error ? error.message : "Failed to fetch BigCommerce orders" 
      });
    }
  });

  // Get fulfillment logs
  // Dedicated endpoint for partial orders - gets ALL partial/incomplete logs
  app.get("/api/fulfillment-logs/partial", isAuthenticated, async (req, res) => {
    try {
      // Get all logs without limit for partial orders analysis
      const allLogs = await storage.getFulfillmentLogs();
      res.json(allLogs);
    } catch (error) {
      console.error('Error fetching all fulfillment logs for partial orders:', error);
      res.status(500).json({ message: "Failed to fetch fulfillment logs" });
    }
  });

  app.get("/api/fulfillment-logs", isAuthenticated, async (req, res) => {
    try {
      const { search, limit = '100' } = req.query;
      const limitInt = Math.min(parseInt(limit as string) || 100, 10000); // Cap at 10000 for partial orders analysis
      
      let logs;
      if (search && typeof search === 'string') {
        logs = await storage.searchFulfillmentLogs(search);
      } else {
        logs = await storage.getFulfillmentLogs(limitInt);
      }
      
      // Get all unique user IDs first
      const userIds = [...new Set(logs.map(log => log.completedBy).filter(Boolean))];
      
      // Batch fetch all users at once
      const users = await Promise.all(userIds.map(id => storage.getUser(id)));
      const userMap = new Map();
      userIds.forEach((id, index) => {
        const user = users[index];
        if (user) {
          userMap.set(id, user.firstName && user.lastName ? 
            `${user.firstName} ${user.lastName}` : 
            user.email || id);
        } else {
          userMap.set(id, id);
        }
      });
      
      // Map user names efficiently
      const logsWithUserNames = logs.map(log => ({
        ...log,
        completedBy: log.completedBy ? (userMap.get(log.completedBy) || 'Unknown User') : 'Unknown User'
      }));
      
      res.json(logsWithUserNames);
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
      
      // Resolve user names for display
      const logsWithUserNames = await Promise.all(logs.map(async (log) => {
        let userDisplayName = 'Unknown User';
        if (log.completedBy) {
          const user = await storage.getUser(log.completedBy);
          userDisplayName = user ? (user.firstName && user.lastName ? 
            `${user.firstName} ${user.lastName}` : 
            user.email || log.completedBy) : log.completedBy;
        }
        
        return {
          ...log,
          completedBy: userDisplayName
        };
      }));
      
      res.json(logsWithUserNames);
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

  // Mark order as complete (creates a new fulfillment log with status: fulfilled)
  app.post("/api/fulfillment-logs/mark-complete/:orderId", isAuthenticated, async (req, res) => {
    try {
      const { orderId } = req.params;
      const user = req.user;

      if (!user) {
        return res.status(401).json({ message: "User not authenticated" });
      }

      // Get the most recent fulfillment log for this order to copy item structure
      const existingLogs = await storage.getFulfillmentLogsByOrderId(orderId);
      
      if (existingLogs.length === 0) {
        return res.status(404).json({ message: "No fulfillment logs found for this order" });
      }

      const mostRecentLog = existingLogs[0];

      // Create a new fulfillment log with status "fulfilled" and all items marked as complete
      const completeItems = mostRecentLog.items.map(item => ({
        sku: item.sku,
        expected: item.expected,
        scanned: item.expected, // Mark all as scanned for completion
        manual: 0
      }));

      const completionLogData = {
        orderId: orderId,
        items: completeItems,
        status: 'fulfilled' as const,
        completedBy: user.id,
        notes: 'Manually marked as complete'
      };

      const savedLog = await storage.createFulfillmentLog(completionLogData);
      res.status(201).json(savedLog);
    } catch (error) {
      console.error('Error marking order as complete:', error);
      res.status(500).json({ message: "Failed to mark order as complete" });
    }
  });

  // Update order notes (updates the most recent fulfillment log notes)
  app.patch("/api/fulfillment-logs/order/:orderId/notes", isAuthenticated, async (req, res) => {
    try {
      const { orderId } = req.params;
      const { notes } = req.body;
      const user = req.user;

      if (!user) {
        return res.status(401).json({ message: "User not authenticated" });
      }

      if (typeof notes !== 'string' || notes.length > 500) {
        return res.status(400).json({ message: "Notes must be a string with maximum 500 characters" });
      }

      // Get the most recent fulfillment log for this order
      const existingLogs = await storage.getFulfillmentLogsByOrderId(orderId);
      
      if (existingLogs.length === 0) {
        return res.status(404).json({ message: "No fulfillment logs found for this order" });
      }

      const mostRecentLog = existingLogs[0];

      // Update the notes of the most recent log
      const updatedLog = await storage.updateFulfillmentLogNotes(mostRecentLog.id, notes);
      res.json(updatedLog);
    } catch (error) {
      console.error('Error updating order notes:', error);
      res.status(500).json({ message: "Failed to update order notes" });
    }
  });

  // Update individual line item notes
  app.patch("/api/fulfillment-logs/:logId/item/:sku/notes", isAuthenticated, async (req, res) => {
    try {
      const { logId, sku } = req.params;
      const { notes } = req.body;
      const user = req.user;

      if (!user) {
        return res.status(401).json({ message: "User not authenticated" });
      }

      if (typeof notes !== 'string' || notes.length > 500) {
        return res.status(400).json({ message: "Notes must be a string with maximum 500 characters" });
      }

      // Update the notes for the specific item
      const updatedLog = await storage.updateFulfillmentLogItemNotes(parseInt(logId), sku, notes);
      res.json(updatedLog);
    } catch (error) {
      console.error('Error updating item notes:', error);
      res.status(500).json({ message: "Failed to update item notes" });
    }
  });

  // Delete all fulfillment logs for an order
  app.delete("/api/fulfillment-logs/order/:orderId", isAuthenticated, async (req, res) => {
    try {
      const { orderId } = req.params;
      
      // Get all fulfillment logs for the order
      const logs = await storage.getFulfillmentLogsByOrderId(orderId);
      
      if (logs.length === 0) {
        return res.status(404).json({ message: "No fulfillment logs found for this order" });
      }

      // Delete each fulfillment log
      for (const log of logs) {
        await storage.deleteFulfillmentLog(log.id);
      }

      res.json({ message: `Deleted ${logs.length} fulfillment log(s) for order ${orderId}` });
    } catch (error) {
      console.error('Error deleting fulfillment logs:', error);
      res.status(500).json({ message: "Failed to delete fulfillment logs" });
    }
  });

  // Search orders by SKU or barcode
  app.get("/api/orders/search-by-sku/:identifier", isAuthenticated, async (req, res) => {
    try {
      const { identifier } = req.params;
      console.log(`=== SKU/Barcode Order Search ===`);
      console.log(`Identifier: ${identifier}`);
      console.log(`User: ${req.user?.email || 'Unknown'}`);
      console.log(`===============================`);
      
      // First try direct SKU search in local orders
      const directOrderIds = await storage.searchOrdersBySku(identifier);
      let orderIds = [...directOrderIds];
      
      // If no direct matches, try BigCommerce product lookup to find the SKU
      if (orderIds.length === 0) {
        try {
          // Call the BigCommerce API directly (same logic as in product lookup endpoint)
          const clientId = process.env.BIGCOMMERCE_CLIENT_ID;
          const accessToken = process.env.BIGCOMMERCE_ACCESS_TOKEN;
          const apiPath = process.env.BIGCOMMERCE_API_PATH;
          
          if (clientId && accessToken && apiPath) {
            let foundSku = null;
            
            // Search by GTIN first
            let gtinResponse = await fetch(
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
            
            if (gtinResponse.ok) {
              const data = await gtinResponse.json();
              if (data.data && data.data.length > 0) {
                foundSku = data.data[0].sku;
              }
            }
            
            // If no GTIN match, try UPC
            if (!foundSku) {
              let upcResponse = await fetch(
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
              
              if (upcResponse.ok) {
                const data = await upcResponse.json();
                if (data.data && data.data.length > 0) {
                  foundSku = data.data[0].sku;
                }
              }
            }
            
            // If found a product, search orders with its SKU
            if (foundSku) {
              console.log(`Found product via BigCommerce: ${foundSku}`);
              const bcOrderIds = await storage.searchOrdersBySku(foundSku);
              orderIds = [...orderIds, ...bcOrderIds];
            }
          }
        } catch (error) {
          console.error('Error looking up product via BigCommerce:', error);
        }
      }
      
      console.log(`Found ${orderIds.length} orders containing SKU/barcode: ${identifier}`);
      res.json({ orderIds, searchedSku: identifier });
    } catch (error) {
      console.error('Error searching orders by SKU:', error);
      res.status(500).json({ message: "Failed to search orders by SKU" });
    }
  });

  // Product lookup by SKU or barcode
  app.get("/api/products/lookup/:identifier", isAuthenticated, async (req, res) => {
    try {
      const { identifier } = req.params;
      const { variants } = req.query;
      console.log(`=== Product Lookup Request ===`);
      console.log(`Identifier: ${identifier}`);
      console.log(`Variants: ${variants}`);
      console.log(`User: ${req.user?.email || 'Unknown'}`);
      console.log(`=============================`);
      
      // First, try to get product from cache
      const { syncService } = await import('./services/syncService');
      
      // Try different identifier types
      let cachedProduct = await syncService.getProductFromCache(identifier, 'gtin') ||
                         await syncService.getProductFromCache(identifier, 'upc') ||
                         await syncService.getProductFromCache(identifier, 'sku');
      
      if (cachedProduct) {
        console.log(`Found product in cache: ${cachedProduct.name} (SKU: ${cachedProduct.sku})`);
        
        // Format response to match existing API structure
        return res.json({
          id: cachedProduct.bigcommerceId,
          name: cachedProduct.name,
          sku: cachedProduct.sku,
          description: cachedProduct.description,
          price: parseFloat(cachedProduct.price || '0'),
          sale_price: cachedProduct.salePrice ? parseFloat(cachedProduct.salePrice) : undefined,
          inventory_level: cachedProduct.inventoryLevel,
          upc: cachedProduct.upc,
          gtin: cachedProduct.gtin,
          bin_picking_number: cachedProduct.binPickingNumber,
          images: cachedProduct.images || [],
          custom_url: cachedProduct.customUrl,
          variant_options: cachedProduct.variantOptions,
          fromCache: true,
          cacheAge: cachedProduct.lastSyncedAt ? 
            Math.round((Date.now() - new Date(cachedProduct.lastSyncedAt).getTime()) / 1000 / 60) : null // Cache age in minutes
        });
      }
      
      // If not in cache or requesting variants, fall back to BigCommerce API
      console.log(`Product not found in cache, falling back to BigCommerce API`);
      
      const clientId = process.env.BIGCOMMERCE_CLIENT_ID;
      const accessToken = process.env.BIGCOMMERCE_ACCESS_TOKEN;
      const apiPath = process.env.BIGCOMMERCE_API_PATH;
      
      if (!clientId || !accessToken || !apiPath) {
        return res.status(500).json({ 
          message: "BigCommerce API credentials not configured. Please set BIGCOMMERCE_CLIENT_ID, BIGCOMMERCE_ACCESS_TOKEN, and BIGCOMMERCE_API_PATH environment variables." 
        });
      }

      let products = [];
      let foundVariant: any = null;

      // If variants parameter is specified, skip parent product search and go directly to variant search
      if (variants === 'true') {
        console.log(`Direct variant search requested for identifier: ${identifier}`);
      } else {
        // Search by barcode (GTIN) first - highest priority
        console.log(`Searching for GTIN: ${identifier}`);
        let gtinResponse = await fetch(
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
        
        console.log(`GTIN search response status: ${gtinResponse.status}`);
        if (gtinResponse.ok) {
          const data = await gtinResponse.json();
          products = data.data || [];
          console.log(`GTIN search found ${products.length} products`);
        } else {
          const errorText = await gtinResponse.text();
          console.log(`GTIN search failed: ${errorText}`);
        }

        // If no GTIN match, try UPC search
        if (products.length === 0) {
          console.log(`No GTIN match found, searching for UPC: ${identifier}`);
          let upcResponse = await fetch(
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
          
          console.log(`UPC search response status: ${upcResponse.status}`);
          if (upcResponse.ok) {
            const data = await upcResponse.json();
            products = data.data || [];
            console.log(`UPC search found ${products.length} products`);
          } else {
            const errorText = await upcResponse.text();
            console.log(`UPC search failed: ${errorText}`);
          }
        }

        // If no barcode match (GTIN or UPC), try SKU search
        if (products.length === 0) {
          console.log(`No barcode match found, searching for SKU: ${identifier}`);
          let skuResponse = await fetch(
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
          
          console.log(`SKU search response status: ${skuResponse.status}`);
          if (skuResponse.ok) {
            const data = await skuResponse.json();
            products = data.data || [];
            console.log(`SKU search found ${products.length} products`);
          } else {
            const errorText = await skuResponse.text();
            console.log(`SKU search failed: ${errorText}`);
          }
        }
      }

      // If no parent product found by SKU or if variant search is specifically requested
      if (products.length === 0 || variants === 'true') {
        console.log(`Searching for SKU ${identifier} in product variants`);
        
        // Use targeted keyword search to find potential parent products
        try {
          console.log(`Keyword search for potential variant parent products containing: ${identifier}`);
          const searchResponse = await fetch(
            `${apiPath}catalog/products?keyword=${encodeURIComponent(identifier)}&limit=20`,
            {
              headers: {
                'X-Auth-Client': clientId,
                'X-Auth-Token': accessToken,
                'Content-Type': 'application/json',
                'Accept': 'application/json'
              }
            }
          );

          if (searchResponse.ok) {
            const searchData = await searchResponse.json();
            const searchProducts = searchData.data || [];
            console.log(`Found ${searchProducts.length} potential parent products with keyword search`);
            
            // Check variants for each found product
            for (const product of searchProducts) {
              const variantsResponse = await fetch(
                `${apiPath}catalog/products/${product.id}/variants`,
                {
                  headers: {
                    'X-Auth-Client': clientId,
                    'X-Auth-Token': accessToken,
                    'Content-Type': 'application/json',
                    'Accept': 'application/json'
                  }
                }
              );

              if (variantsResponse.ok) {
                const variantsData = await variantsResponse.json();
                const variants = variantsData.data || [];
                
                // Check if any variant matches our identifier (prioritize GTIN/UPC barcodes, then SKU)
                const matchingVariant = variants.find((variant: any) => {
                  const variantGtin = variant.gtin?.toLowerCase();
                  const variantUpc = variant.upc?.toLowerCase();
                  const variantSku = variant.sku?.toLowerCase();
                  const searchId = identifier.toLowerCase();
                  
                  // Check GTIN first, then UPC (barcode priority), then SKU
                  return (variantGtin && variantGtin === searchId) || 
                         (variantUpc && variantUpc === searchId) || 
                         (variantSku && variantSku === searchId);
                });
                
                if (matchingVariant) {
                  foundVariant = matchingVariant;
                  products = [product];
                  console.log(`Found matching variant in product "${product.name}": SKU=${matchingVariant.sku}, GTIN=${matchingVariant.gtin}, UPC=${matchingVariant.upc}`);
                  
                  // Get variant option values for display
                  if (foundVariant.option_values && foundVariant.option_values.length > 0) {
                    console.log(`Processing ${foundVariant.option_values.length} option values`);
                    const optionDetailsPromises = foundVariant.option_values.map(async (optionValue: any) => {
                      const optionResponse = await fetch(
                        `${apiPath}catalog/products/${product.id}/options/${optionValue.option_id}`,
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
                  
                  break; // Found our variant, exit the loop
                }
              }
            }
          }
        } catch (searchError) {
          console.log(`Keyword search failed:`, searchError);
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

  // Fast batch product lookup for multiple SKUs (for SKU summary reports)
  app.post("/api/products/batch-lookup", async (req, res) => {
    try {
      const { skus } = req.body;
      console.log(`=== Fast Batch Product Lookup Request ===`);
      console.log(`SKUs count: ${skus?.length || 0}`);
      console.log(`Sample SKUs: ${skus?.slice(0, 5).join(', ') || 'none'}`);
      console.log(`==========================================`);
      
      if (!skus || !Array.isArray(skus)) {
        return res.status(400).json({ message: "SKUs array is required" });
      }

      const clientId = process.env.BIGCOMMERCE_CLIENT_ID;
      const accessToken = process.env.BIGCOMMERCE_ACCESS_TOKEN;
      const apiPath = process.env.BIGCOMMERCE_API_PATH;
      
      if (!clientId || !accessToken || !apiPath) {
        return res.status(500).json({ 
          message: "BigCommerce API credentials not configured" 
        });
      }

      const productMap: Record<string, any> = {};
      
      // ULTRA-FAST: Skip BigCommerce API entirely, use only local database
      // This reduces response time from 60+ seconds to under 100ms
      console.log('Using fast local-only lookup mode...');
      
      try {
        // Single database query for ALL SKUs - dramatically faster
        const localProducts = await db.select().from(products).where(
          sql`${products.sku} = ANY(${skus})`
        );
        
        // Process results instantly
        for (const product of localProducts) {
          if (product.sku) {
            productMap[product.sku] = {
              id: product.id,
              name: product.name,
              sku: product.sku,
              binPickingNumber: product.binPickingNumber || '',
              price: product.price?.toString() || '0'
            };
          }
        }
        
        console.log(`Fast lookup: Found ${Object.keys(productMap).length}/${skus.length} products in local DB`);
        
      } catch (error) {
        console.error('Error in fast bulk lookup, falling back to individual queries:', error);
        // Fallback: limited individual queries only if bulk fails
        for (const sku of skus.slice(0, 20)) {
          try {
            const product = await storage.getProductBySku(sku);
            if (product) {
              productMap[sku] = {
                id: product.id,
                name: product.name,
                sku: product.sku,
                binPickingNumber: product.binPickingNumber || '',
                price: product.price?.toString() || '0'
              };
            }
          } catch (err) {
            // Silent fail for performance
          }
        }
      }
      
      console.log('=== Fast Batch Lookup Results ===');
      console.log(`Found ${Object.keys(productMap).length}/${skus.length} products`);
      const sampleProducts = Object.entries(productMap).slice(0, 5);
      sampleProducts.forEach(([sku, product]) => {
        console.log(`${sku}: binPickingNumber="${product.binPickingNumber}"`);
      });
      console.log(`Performance: Local DB only, no BigCommerce API calls`);
      console.log('==================================');

      res.json(productMap);

    } catch (error) {
      console.error('Error in fast batch product lookup:', error);
      res.status(500).json({ 
        message: error instanceof Error ? error.message : "Failed to lookup products" 
      });
    }
  });

  // Individual product lookup endpoint (single SKU)
  app.get("/api/products/:sku", async (req, res) => {
    try {
      const { sku } = req.params;
      console.log(`Looking up product for SKU: ${sku}`);
      
      const product = await storage.getProductBySku(sku);
      if (!product) {
        return res.status(404).json({ message: "Product not found" });
      }
      
      res.json({
        id: product.id,
        name: product.name,
        sku: product.sku,
        binPickingNumber: product.binPickingNumber || '',
        price: product.price?.toString() || '0'
      });
    } catch (error) {
      console.error('Error looking up single product:', error);
      res.status(500).json({ 
        message: error instanceof Error ? error.message : "Failed to lookup product" 
      });
    }
  });
            if (localProduct) {
              // Use the correct camelCase field name from TypeScript interface
              let binNumber = localProduct.binPickingNumber || '';
