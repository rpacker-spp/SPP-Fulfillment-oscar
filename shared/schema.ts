import { 
  pgTable, 
  text, 
  serial, 
  integer, 
  timestamp, 
  json, 
  varchar,
  jsonb,
  index,
  uniqueIndex,
  boolean,
  numeric,
  real,
  date
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const orders = pgTable("orders", {
  id: serial("id").primaryKey(),
  bigcommerceOrderId: text("bigcommerce_order_id").notNull().unique(),
  customerName: text("customer_name").notNull(),
  customerEmail: text("customer_email"),
  items: json("items").$type<OrderItem[]>().notNull(),
  communicationStatus: text("communication_status").notNull().default("Not Contacted"), // 'Not Contacted', 'Customer Contacted', 'Awaiting Response', 'Manual Verification Required'
  createdAt: timestamp("created_at").defaultNow().notNull(),
  // Sync metadata
  lastSyncedAt: timestamp("last_synced_at"),
  syncVersion: integer("sync_version").default(1),
  bigcommerceModifiedAt: timestamp("bigcommerce_modified_at"),
  orderStatus: text("order_status"), // Cache BigCommerce order status
  orderTotal: numeric("order_total"), // Cache order total for quick queries
  shippingMethod: text("shipping_method"), // Cache shipping method from BigCommerce
  paymentMethod: text("payment_method"), // Cache payment method from BigCommerce
  // Order financial details
  subtotalExTax: numeric("subtotal_ex_tax"),
  subtotalIncTax: numeric("subtotal_inc_tax"),
  totalExTax: numeric("total_ex_tax"),
  totalIncTax: numeric("total_inc_tax"),
  shippingCostExTax: numeric("shipping_cost_ex_tax"),
  shippingCostIncTax: numeric("shipping_cost_inc_tax"),
  // Billing address
  billingFirstName: text("billing_first_name"),
  billingLastName: text("billing_last_name"),
  billingCompany: text("billing_company"),
  billingStreet1: text("billing_street_1"),
  billingStreet2: text("billing_street_2"),
  billingCity: text("billing_city"),
  billingState: text("billing_state"),
  billingZip: text("billing_zip"),
  billingCountry: text("billing_country"),
  billingPhone: text("billing_phone"),
  // Shipping address (primary)
  shippingFirstName: text("shipping_first_name"),
  shippingLastName: text("shipping_last_name"),
  shippingCompany: text("shipping_company"),
  shippingStreet1: text("shipping_street_1"),
  shippingStreet2: text("shipping_street_2"),
  shippingCity: text("shipping_city"),
  shippingState: text("shipping_state"),
  shippingZip: text("shipping_zip"),
  shippingCountry: text("shipping_country"),
  shippingPhone: text("shipping_phone"),
  // Shipment tracking
  trackingNumber: text("tracking_number"),
  carrier: text("carrier"),
  dateShipped: timestamp("date_shipped"),
  // Order dates
  dateCreated: timestamp("date_created"),
  dateModified: timestamp("date_modified"),
}, (table) => ({
  bigcommerceOrderIdIdx: index("orders_bigcommerce_order_id_idx").on(table.bigcommerceOrderId),
  lastSyncedAtIdx: index("orders_last_synced_at_idx").on(table.lastSyncedAt),
}));

export const fulfillmentLogs = pgTable("fulfillment_logs", {
  id: serial("id").primaryKey(),
  orderId: text("order_id").notNull(),
  timestamp: timestamp("timestamp").defaultNow().notNull(),
  items: json("items").$type<FulfillmentItem[]>().notNull(),
  status: text("status").notNull(), // 'fulfilled', 'partial', 'error', 'refunded'
  completedBy: text("completed_by"),
  notes: text("notes"), // User notes for the order fulfillment
}, (table) => ({
  orderIdIdx: index("fulfillment_logs_order_id_idx").on(table.orderId),
  statusIdx: index("fulfillment_logs_status_idx").on(table.status),
  timestampIdx: index("fulfillment_logs_timestamp_idx").on(table.timestamp),
}));

// Pick list item interface (defined early for table reference)
export interface PickListItem {
  id?: number;
  sku: string;
  productName: string;
  binPickingNumber?: string;
  quantityNeeded: number;
  quantityPicked?: number;
  isPicked?: boolean;
  addedAt?: string;
}

// Analytics tables for BigCommerce performance tracking
export const analyticsSnapshots = pgTable('analytics_snapshots', {
  id: serial('id').primaryKey(),
  snapshotDate: timestamp('snapshot_date').notNull(),
  totalRevenue: numeric('total_revenue').notNull(),
  orderCount: integer('order_count').notNull(),
  averageOrderValue: numeric('average_order_value').notNull(),
  productsSold: integer('products_sold').notNull(),
  uniqueCustomers: integer('unique_customers').notNull(),
  topProducts: json('top_products').$type<Array<{ id: number; name: string; quantity: number; revenue: number }>>(),
  ordersByStatus: json('orders_by_status').$type<Record<string, number>>(),
  ordersBySource: json('orders_by_source').$type<{ server: number; frontend: number }>(),
  hourlyDistribution: json('hourly_distribution').$type<Array<{ hour: number; orders: number; revenue: number }>>(),
  createdAt: timestamp('created_at').defaultNow()
});

export const googleAnalyticsData = pgTable('google_analytics_data', {
  id: serial('id').primaryKey(),
  date: timestamp('date').notNull(),
  sessions: integer('sessions').notNull(),
  users: integer('users').notNull(),
  pageviews: integer('pageviews').notNull(),
  bounceRate: numeric('bounce_rate').notNull(),
  avgSessionDuration: numeric('avg_session_duration').notNull(),
  conversionRate: numeric('conversion_rate').notNull(),
  transactions: integer('transactions'),
  revenue: numeric('revenue'),
  topPages: json('top_pages').$type<Array<{ page: string; views: number }>>(),
  topSources: json('top_sources').$type<Array<{ source: string; sessions: number }>>(),
  createdAt: timestamp('created_at').defaultNow()
});

export const googleAdsData = pgTable('google_ads_data', {
  id: serial('id').primaryKey(),
  date: timestamp('date').notNull(),
  impressions: integer('impressions').notNull(),
  clicks: integer('clicks').notNull(),
  cost: numeric('cost').notNull(),
  conversions: integer('conversions').notNull(),
  conversionValue: numeric('conversion_value').notNull(),
  ctr: numeric('ctr').notNull(), // Click-through rate
  cpc: numeric('cpc').notNull(), // Cost per click
  roas: numeric('roas').notNull(), // Return on ad spend
  topCampaigns: json('top_campaigns').$type<Array<{ name: string; impressions: number; clicks: number; cost: number }>>(),
  createdAt: timestamp('created_at').defaultNow()
});

// Products cache table for fast lookups
export const products = pgTable("products", {
  id: serial("id").primaryKey(),
  bigcommerceId: integer("bigcommerce_id").notNull().unique(),
  name: text("name").notNull(),
  sku: text("sku").notNull(),
  description: text("description"),
  price: numeric("price"),
  salePrice: numeric("sale_price"),
  inventoryLevel: integer("inventory_level"),
  upc: text("upc"),
  gtin: text("gtin"),
  binPickingNumber: text("bin_picking_number"),
  images: json("images").$type<BigCommerceProductImage[]>(),
  customUrl: json("custom_url").$type<{ url: string; is_customized: boolean }>(),
  variantOptions: json("variant_options").$type<Array<{ option_name: string; option_value: string }>>(),
  // Tax information fields for Australian GST calculation
  taxClassId: integer("tax_class_id").default(0), // 0 = default GST, 1+ = custom tax classes
  priceExTax: numeric("price_ex_tax"), // Price excluding GST
  priceIncTax: numeric("price_inc_tax"), // Price including GST  
  salePriceExTax: numeric("sale_price_ex_tax"), // Sale price excluding GST
  salePriceIncTax: numeric("sale_price_inc_tax"), // Sale price including GST
  isGstExempt: boolean("is_gst_exempt").default(false), // True if GST-free product
  gstRate: numeric("gst_rate").default("0.10"), // GST rate (default 10% = 0.10)
  // Sync metadata
  lastSyncedAt: timestamp("last_synced_at"),
  syncVersion: integer("sync_version").default(1),
  bigcommerceModifiedAt: timestamp("bigcommerce_modified_at"),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => ({
  skuIdx: index("products_sku_idx").on(table.sku),
  upcIdx: index("products_upc_idx").on(table.upc),
  gtinIdx: index("products_gtin_idx").on(table.gtin),
  bigcommerceIdIdx: index("products_bigcommerce_id_idx").on(table.bigcommerceId),
  lastSyncedAtIdx: index("products_last_synced_at_idx").on(table.lastSyncedAt),
}));

// Sync status tracking table
export const syncStatus = pgTable("sync_status", {
  id: serial("id").primaryKey(),
  syncType: text("sync_type").notNull(), // 'orders', 'products', 'full'
  lastSyncAt: timestamp("last_sync_at"),
  startedAt: timestamp("started_at"),
  completedAt: timestamp("completed_at"),
  status: text("status").notNull().default("pending"), // 'pending', 'running', 'completed', 'failed'
  recordsSynced: integer("records_synced").default(0),
  recordsFailed: integer("records_failed").default(0),
  errorMessage: text("error_message"),
  syncDetails: json("sync_details").$type<Record<string, any>>(), // Additional sync metadata
  createdBy: text("created_by"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  syncTypeIdx: index("sync_status_sync_type_idx").on(table.syncType),
  statusIdx: index("sync_status_status_idx").on(table.status),
  lastSyncAtIdx: index("sync_status_last_sync_at_idx").on(table.lastSyncAt),
}));

export const pickLists = pgTable("pick_lists", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  createdBy: text("created_by").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  status: text("status").notNull().default("active"), // 'active', 'completed'
  notes: text("notes"), // Staff communication notes for the pick list
});

export const pickListItems = pgTable("pick_list_items", {
  id: serial("id").primaryKey(),
  pickListId: integer("pick_list_id").notNull(),
  sku: text("sku").notNull(),
  productName: text("product_name").notNull(),
  bin_picking_number: text("bin_picking_number"),
  variantOptions: jsonb("variant_options"), // Store variant options as JSON
  quantityNeeded: integer("quantity_needed").notNull(),
  quantityPicked: integer("quantity_picked").notNull().default(0),
  isPicked: text("is_picked").notNull().default("false"), // 'true', 'false'
  addedAt: timestamp("added_at").defaultNow().notNull(),
});

// Geat2Go reconciliation tables
export const geat2goUploads = pgTable("geat2go_uploads", {
  id: serial("id").primaryKey(),
  fileName: text("file_name").notNull(),
  uploadedBy: text("uploaded_by").notNull(),
  uploadedAt: timestamp("uploaded_at").defaultNow().notNull(),
  dateRangeStart: date("date_range_start"),
  dateRangeEnd: date("date_range_end"),
  totalRows: integer("total_rows").notNull(),
  matchedCount: integer("matched_count").notNull().default(0),
  unmatchedCount: integer("unmatched_count").notNull().default(0),
  totalCsvAmount: numeric("total_csv_amount"),
  totalMatchedAmount: numeric("total_matched_amount"),
  totalUnmatchedAmount: numeric("total_unmatched_amount"),
  status: text("status").notNull().default("pending"), // 'pending', 'processing', 'completed', 'error'
  errorMessage: text("error_message"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  uploadedAtIdx: index("geat2go_uploads_uploaded_at_idx").on(table.uploadedAt),
  statusIdx: index("geat2go_uploads_status_idx").on(table.status),
}));

export const geat2goCsvRows = pgTable("geat2go_csv_rows", {
  id: serial("id").primaryKey(),
  uploadId: integer("upload_id").notNull().references(() => geat2goUploads.id),
  supplierDate: date("supplier_date"),
  supplierReference: text("supplier_reference"),
  supplierNote: text("supplier_note"),
  supplierInvoiceNumber: text("supplier_invoice_number"), // This is the Order ID for matching
  paymentMethod: text("payment_method"),
  debitAmount: numeric("debit_amount"),
  creditAmount: numeric("credit_amount"),
  netAmount: numeric("net_amount"),
  originalRowNumber: integer("original_row_number"),
  rawData: jsonb("raw_data"), // Store the complete raw CSV row data
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  uploadIdIdx: index("geat2go_csv_rows_upload_id_idx").on(table.uploadId),
  supplierInvoiceNumberIdx: index("geat2go_csv_rows_supplier_invoice_number_idx").on(table.supplierInvoiceNumber),
}));

export const geat2goUnmatchedOrders = pgTable("geat2go_unmatched_orders", {
  id: serial("id").primaryKey(),
  uploadId: integer("upload_id").notNull().references(() => geat2goUploads.id),
  bigcommerceOrderId: text("bigcommerce_order_id").notNull(),
  orderDate: timestamp("order_date"),
  shipmentDate: timestamp("shipment_date"),
  customerEmail: text("customer_email"),
  customerName: text("customer_name"),
  status: text("status"),
  totalIncTax: numeric("total_inc_tax"),
  subtotalIncTax: numeric("subtotal_inc_tax"),
  shippingCostIncTax: numeric("shipping_cost_inc_tax"),
  totalTax: numeric("total_tax"),
  trackingNumber: text("tracking_number"),
  orderData: jsonb("order_data"), // Store complete order data
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  uploadIdIdx: index("geat2go_unmatched_orders_upload_id_idx").on(table.uploadId),
  bigcommerceOrderIdIdx: index("geat2go_unmatched_orders_order_id_idx").on(table.bigcommerceOrderId),
  orderDateIdx: index("geat2go_unmatched_orders_order_date_idx").on(table.orderDate),
}));

// Session storage table for Replit Auth
export const sessions = pgTable(
  "sessions",
  {
    sid: varchar("sid").primaryKey(),
    sess: jsonb("sess").notNull(),
    expire: timestamp("expire").notNull(),
  },
  (table) => [index("IDX_session_expire").on(table.expire)],
);

// User storage table for Replit Auth
export const users = pgTable("users", {
  id: varchar("id").primaryKey().notNull(),
  email: varchar("email").unique(),
  firstName: varchar("first_name"),
  lastName: varchar("last_name"),
  profileImageUrl: varchar("profile_image_url"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export type UpsertUser = typeof users.$inferInsert;
export type User = typeof users.$inferSelect;

// Role-Based Access Control (RBAC) System

// Roles table
export const roles = pgTable("roles", {
  id: serial("id").primaryKey(),
  name: varchar("name").unique().notNull(),
  description: text("description"),
  isSystemRole: boolean("is_system_role").notNull().default(false), // Cannot be deleted
  createdAt: timestamp("created_at").defaultNow().notNull(),
  createdBy: integer("created_by"), // Will be set after authorizedUsers is defined
});

// Permissions enum as array for easier management
export const PERMISSIONS = [
  // Order Management
  'orders.view',
  'orders.fulfill',
  'orders.partial',
  'orders.refund',
  'orders.manual_flag',
  
  // Pick Lists
  'picklists.view',
  'picklists.create',
  'picklists.edit',
  'picklists.delete',
  
  // Product Management
  'products.lookup',
  'products.edit',
  'products.sync',
  
  // B2B Quotes
  'b2b.quotes.view',
  'b2b.quotes.create',
  'b2b.quotes.edit',
  'b2b.quotes.email',
  'b2b.automation.view',
  'b2b.automation.configure',
  
  // Reporting & Analytics
  'reporting.view',
  'reporting.fast_movers',
  'reporting.analytics',
  'reporting.performance',
  
  // Admin Tools
  'admin.tools.access',
  'admin.users.view',
  'admin.users.manage',
  'admin.roles.view',
  'admin.roles.manage',
  'admin.settings.view',
  'admin.settings.edit',
  'admin.ap_manifest',
  'admin.geat2go',
  'admin.invoice_settings',
  'admin.shipments',
  'admin.gsc_redirects',
  'admin:manage_integrations',
  
  // System
  'system.backup.access',
  'system.sync.manage',
  
  // Click & Collect
  'click_collect.view',
  'click_collect.manage',
  'click_collect.settings',
  'click_collect.kiosk_only', // Users with ONLY this permission are restricted to kiosk view only

  // B2B Admin — Invoice & Payment Management
  'b2b.admin.view',     // View B2B invoices and the admin dashboard
  'b2b.admin.payments', // Record offline payments against invoices
] as const;

export type Permission = typeof PERMISSIONS[number];

// Role Permissions junction table
export const rolePermissions = pgTable("role_permissions", {
  id: serial("id").primaryKey(),
  roleId: integer("role_id").notNull().references(() => roles.id, { onDelete: 'cascade' }),
  permission: varchar("permission").notNull(), // One of PERMISSIONS
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  rolePermissionIdx: uniqueIndex("role_permission_idx").on(table.roleId, table.permission),
}));

// Authorized users table for email-based access control
export const authorizedUsers = pgTable("authorized_users", {
  id: serial("id").primaryKey(),
  email: varchar("email").unique().notNull(),
  name: varchar("name"),
  roleId: integer("role_id").references(() => roles.id, { onDelete: 'set null' }),
  role: varchar("role").notNull().default("user"), // Legacy field for backward compatibility - will be deprecated
  addedBy: varchar("added_by").notNull(), // User ID who added this user
  createdAt: timestamp("created_at").defaultNow(),
  isActive: text("is_active").notNull().default("true"), // 'true', 'false'
  hashedPassword: varchar("hashed_password"), // Bcrypt hashed password
  passwordResetToken: varchar("password_reset_token"), // Temporary reset token
  passwordResetExpires: timestamp("password_reset_expires"), // Token expiry
  googleId: varchar("google_id"), // Google OAuth ID
  profilePicture: varchar("profile_picture"), // Profile picture URL
});

export const insertRoleSchema = createInsertSchema(roles).omit({
  id: true,
  createdAt: true,
});

export const insertRolePermissionSchema = createInsertSchema(rolePermissions).omit({
  id: true,
  createdAt: true,
});

export const insertAuthorizedUserSchema = createInsertSchema(authorizedUsers).omit({
  id: true,
  createdAt: true,
});

export type Role = typeof roles.$inferSelect;
export type InsertRole = z.infer<typeof insertRoleSchema>;
export type RolePermission = typeof rolePermissions.$inferSelect;
export type InsertRolePermission = z.infer<typeof insertRolePermissionSchema>;
export type AuthorizedUser = typeof authorizedUsers.$inferSelect;
export type InsertAuthorizedUser = z.infer<typeof insertAuthorizedUserSchema>;

export const insertOrderSchema = createInsertSchema(orders).omit({
  id: true,
  createdAt: true,
});

export const insertFulfillmentLogSchema = createInsertSchema(fulfillmentLogs).omit({
  id: true,
  timestamp: true,
});

export type Order = typeof orders.$inferSelect;
export type InsertOrder = typeof orders.$inferInsert;
export type InsertOrderInput = z.infer<typeof insertOrderSchema>;
export type FulfillmentLog = typeof fulfillmentLogs.$inferSelect;
export type InsertFulfillmentLog = typeof fulfillmentLogs.$inferInsert;
export type InsertFulfillmentLogInput = z.infer<typeof insertFulfillmentLogSchema>;

// Product types
export const insertProductSchema = createInsertSchema(products).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type Product = typeof products.$inferSelect;
export type InsertProduct = typeof products.$inferInsert;
export type InsertProductInput = z.infer<typeof insertProductSchema>;

// Sync status types
export const insertSyncStatusSchema = createInsertSchema(syncStatus).omit({
  id: true,
});
export type SyncStatus = typeof syncStatus.$inferSelect;
export type InsertSyncStatus = z.infer<typeof insertSyncStatusSchema>;

// Extended order type with BigCommerce data
export interface OrderWithBigCommerceData extends Order {
  canFulfill?: boolean;
  bigcommerceData?: {
    orderDetails?: {
      id: number;
      status: string;
      date_created?: string;
      date_modified?: string;
      date_shipped?: string;
      subtotal_ex_tax?: string;
      subtotal_inc_tax?: string;
      total_ex_tax?: string;
      total_inc_tax?: string;
      shipping_cost_ex_tax?: string;
      shipping_cost_inc_tax?: string;
      shipping_addresses?: Array<{
        first_name: string;
        last_name: string;
        company?: string;
        street_1: string;
        street_2?: string;
        city: string;
        state: string;
        zip: string;
        country: string;
        shipping_method?: string;
      }>;
    };
    billingAddress?: {
      first_name: string;
      last_name: string;
      email: string;
    };
    shippingAddresses?: Array<{
      first_name: string;
      last_name: string;
      company?: string;
      street_1: string;
      street_2?: string;
      city: string;
      state: string;
      zip: string;
      country: string;
      shipping_method?: string;
    }>;
    shipments?: Array<{
      id: number;
      date_created: string;
      tracking_number?: string;
      shipping_method?: string;
      shipping_provider?: string;
    }>;
    products?: BigCommerceProduct[];
  };
}

export interface OrderItem {
  sku: string;
  name: string;
  quantity: number;
  productId?: string;
  product_id?: string; // BigCommerce uses product_id
  base_price?: string;
  price_inc_tax?: string;
  price_ex_tax?: string;
  total_inc_tax?: string;
  total_ex_tax?: string;
  binPickingNumber?: string;
}

export interface FulfillmentItem {
  sku: string;
  expected: number;
  scanned: number;
  manual: number;
  notes?: string; // Individual line item notes
  isRefunded?: boolean; // Individual item refunded status
  manualOrderFlag?: 'needs-ordering' | 'ordered' | 'dropship' | null; // Flag to indicate manual order status
}

export interface BigCommerceProduct {
  id: number;
  product_id: number;
  name: string;
  sku: string;
  quantity: number;
  price_inc_tax: string;
  price_ex_tax: string;
}

export interface BigCommerceOrder {
  id: number;
  status: string;
  date_created?: string;
  date_modified?: string;
  subtotal_ex_tax?: string;
  subtotal_inc_tax?: string;
  total_ex_tax?: string;
  total_inc_tax?: string;
  shipping_cost_ex_tax?: string;
  shipping_cost_inc_tax?: string;
  billing_address: {
    first_name: string;
    last_name: string;
    email: string;
  };
  shipping_addresses?: Array<{
    first_name: string;
    last_name: string;
    company?: string;
    street_1: string;
    street_2?: string;
    city: string;
    state: string;
    zip: string;
    country: string;
    shipping_method?: string;
  }>;
  products?: BigCommerceProduct[];
}

export interface BigCommerceProductDetails {
  id: number;
  name: string;
  sku: string;
  description: string;
  price: number;
  sale_price?: number;
  inventory_level?: number;
  upc?: string;
  gtin?: string;
  bin_picking_number?: string;
  images: BigCommerceProductImage[];
  custom_url?: {
    url: string;
    is_customized: boolean;
  };
  variant_options?: Array<{
    option_name: string;
    option_value: string;
  }>;
}

export interface BigCommerceProductImage {
  id: number;
  product_id: number;
  image_file: string;
  is_thumbnail: boolean;
  sort_order: number;
  description: string;
  image_url?: string;
  standard_url?: string;
  thumbnail_url?: string;
  tiny_url?: string;
  zoom_url?: string;
}

// Schema definitions for pick lists
export const insertPickListSchema = createInsertSchema(pickLists).omit({
  id: true,
  createdAt: true,
});

export const insertPickListItemSchema = createInsertSchema(pickListItems).omit({
  id: true,
  addedAt: true,
});

export type PickList = typeof pickLists.$inferSelect;
export type InsertPickList = z.infer<typeof insertPickListSchema>;
export type PickListItemDB = typeof pickListItems.$inferSelect;
export type InsertPickListItem = z.infer<typeof insertPickListItemSchema>;

// Extended type for pick list with items
export interface PickListWithItems extends PickList {
  items: PickListItemDB[];
}

// B2B Quotes tables and types
export const b2bQuotes = pgTable("b2b_quotes", {
  id: serial("id").primaryKey(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  emailContent: text("email_content").notNull(),
  extractedData: json("extracted_data").$type<ExtractedQuoteData>(),
  status: text("status").notNull().default("pending"), // pending, processed, approved, rejected
  customerEmail: text("customer_email"),
  customerName: text("customer_name"),
  customerCompany: text("customer_company"),
  shippingAddress: json("shipping_address").$type<{
    street: string;
    city: string;
    state: string;
    zip: string;
    country: string;
  }>(),
  billingAddress: json("billing_address").$type<{
    street: string;
    city: string;
    state: string;
    zip: string;
    country: string;
  }>(),
  totalAmount: numeric("total_amount"),
  notes: text("notes"),
  processedBy: integer("processed_by").references(() => authorizedUsers.id),
  // BigCommerce Cart Integration - Links B2B quote to BigCommerce cart for shipping calculations
  bigcommerceCartId: text("bigcommerce_cart_id"),
  bigcommerceQuoteId: text("bigcommerce_quote_id"),
  // UUID v4 for BC B2B API compliance (required from April 2026)
  uuid: text("uuid"),
});

export const b2bQuoteItems = pgTable("b2b_quote_items", {
  id: serial("id").primaryKey(),
  quoteId: integer("quote_id").notNull().references(() => b2bQuotes.id, { onDelete: "cascade" }),
  sku: text("sku"),
  productName: text("product_name"),
  quantity: integer("quantity").notNull(),
  unitPrice: numeric("unit_price"),
  totalPrice: numeric("total_price"),
  notes: text("notes"),
});

export const b2bQuoteRules = pgTable("b2b_quote_rules", {
  id: serial("id").primaryKey(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  ruleName: text("rule_name").notNull(),
  ruleType: text("rule_type").notNull(), // 'shipping', 'discount', 'markup', 'minimum_order'
  conditions: json("conditions").$type<RuleCondition[]>().notNull(),
  actions: json("actions").$type<RuleAction[]>().notNull(),
  priority: integer("priority").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
  createdBy: integer("created_by").references(() => authorizedUsers.id),
});

// B2B Automation Settings
export const b2bAutomationSettings = pgTable("b2b_automation_settings", {
  id: serial("id").primaryKey(),
  enabled: boolean("enabled").notNull().default(false),
  shippingRuleType: text("shipping_rule_type").notNull().default("cheapest"), // 'cheapest' | 'preferred_carrier' | 'fastest'
  preferredCarriers: text("preferred_carriers").array(), // Array of preferred carrier names
  excludedMethods: text("excluded_methods").array().default(sql`ARRAY['click_and_collect']::text[]`), // Methods to exclude
  maxShippingCost: numeric("max_shipping_cost"), // Optional maximum shipping cost limit
  autoEmailEnabled: boolean("auto_email_enabled").notNull().default(true),
  notificationEmail: text("notification_email").default("quotes@superpharmacyplus.com.au"), // Email for failures
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  updatedBy: integer("updated_by").references(() => authorizedUsers.id),
});

// B2B Automation Log - Track automated quote processing
export const b2bAutomationLog = pgTable("b2b_automation_log", {
  id: serial("id").primaryKey(),
  quoteId: text("quote_id").notNull(),
  bcQuoteId: text("bc_quote_id"), // BigCommerce quote ID
  status: text("status").notNull(), // 'success' | 'failed' | 'skipped' | 'manual_required'
  triggerSource: text("trigger_source"), // 'webhook' | 'manual'
  shippingMethodSelected: text("shipping_method_selected"),
  shippingCost: numeric("shipping_cost"),
  errorMessage: text("error_message"),
  errorDetails: json("error_details"),
  notificationSent: boolean("notification_sent").default(false),
  emailSent: boolean("email_sent").default(false), // Track if quote email was sent
  emailSentAt: timestamp("email_sent_at"), // When email was sent
  emailError: text("email_error"), // Email sending error if any
  recipientEmail: text("recipient_email"), // Who the email was sent to
  processedAt: timestamp("processed_at").defaultNow().notNull(),
  processingTimeMs: integer("processing_time_ms"),
});

// BigCommerce Shipments Storage (for persistent reuse)
export const bigcommerceShipments = pgTable("bigcommerce_shipments", {
  id: serial("id").primaryKey(),
  shipmentId: text("shipment_id").notNull().unique(),
  orderId: text("order_id").notNull(),
  orderDate: timestamp("order_date"),
  dateShipped: timestamp("date_shipped"),
  trackingNumber: text("tracking_number").notNull(),
  shippingMethod: text("shipping_method"),
  carrier: text("carrier"),
  uploadedBy: integer("uploaded_by").references(() => authorizedUsers.id),
  uploadedAt: timestamp("uploaded_at").defaultNow(),
  createdAt: timestamp("created_at").defaultNow()
});

// AP Manifest Correction Data Storage
export const apManifestItems = pgTable("ap_manifest_items", {
  id: serial("id").primaryKey(),
  batchId: text("batch_id").notNull(), // Groups items from same upload
  consignmentId: text("consignment_id").notNull(),
  trackingId: text("tracking_id"),
  declaredWeight: real("declared_weight"),
  actualWeight: real("actual_weight"),
  weightDifference: real("weight_difference"),
  declaredPrice: real("declared_price"),
  measuredPrice: real("measured_price"),
  correctionFee: real("correction_fee"),
  orderId: text("order_id"),
  orderFound: boolean("order_found").default(false),
  carrier: text("carrier"),
  orderProducts: json("order_products"), // JSON array of product details
  isCompleted: boolean("is_completed").default(false),
  completedBy: integer("completed_by").references(() => authorizedUsers.id),
  completedAt: timestamp("completed_at"),
  notes: text("notes"),
  uploadedBy: integer("uploaded_by").references(() => authorizedUsers.id),
  uploadedAt: timestamp("uploaded_at").defaultNow(),
  createdAt: timestamp("created_at").defaultNow()
});

// AP Manifest Batches
export const apManifestBatches = pgTable("ap_manifest_batches", {
  id: serial("id").primaryKey(),
  batchId: text("batch_id").notNull().unique(),
  fileName: text("file_name").notNull(),
  totalItems: integer("total_items").default(0),
  completedItems: integer("completed_items").default(0),
  foundOrders: integer("found_orders").default(0),
  processingMode: text("processing_mode"), // 'fast' or 'api'
  isCompleted: boolean("is_completed").default(false),
  completedBy: integer("completed_by").references(() => authorizedUsers.id),
  completedAt: timestamp("completed_at"),
  dateRangeStart: text("date_range_start"), // First billing date in batch
  dateRangeEnd: text("date_range_end"), // Last billing date in batch
  uploadedBy: integer("uploaded_by").references(() => authorizedUsers.id),
  createdAt: timestamp("created_at").defaultNow()
});

// AP Manifest Correction Fee tracking (legacy)
export const apManifestChecked = pgTable("ap_manifest_checked", {
  id: serial("id").primaryKey(),
  orderId: text("order_id").notNull().unique(),
  isChecked: boolean("is_checked").notNull().default(false),
  checkedAt: timestamp("checked_at"),
  checkedBy: integer("checked_by").references(() => authorizedUsers.id),
  notes: text("notes"),
});

// Geat2Go Reconciliation tables
export const geat2goStatements = pgTable("geat2go_statements", {
  id: serial("id").primaryKey(),
  fileName: varchar("file_name", { length: 255 }).notNull(),
  uploadDate: timestamp("upload_date").notNull().default(sql`CURRENT_TIMESTAMP`),
  periodStart: date("period_start"),
  periodEnd: date("period_end"),
  totalAmount: numeric("total_amount", { precision: 10, scale: 2 }),
  processedAt: timestamp("processed_at"),
  uploadedBy: integer("uploaded_by").references(() => authorizedUsers.id),
  status: varchar("status", { length: 50 }).default("pending"), // pending, processed, error
  notes: text("notes")
});

export const geat2goTransactions = pgTable("geat2go_transactions", {
  id: serial("id").primaryKey(),
  statementId: integer("statement_id").references(() => geat2goStatements.id).notNull(),
  transactionDate: date("transaction_date").notNull(),
  orderId: varchar("order_id", { length: 100 }),
  customerName: varchar("customer_name", { length: 255 }),
  amount: numeric("amount", { precision: 10, scale: 2 }).notNull(),
  paymentMethod: varchar("payment_method", { length: 100 }),
  reference: varchar("reference", { length: 255 }),
  description: text("description"),
  bigcommerceOrderId: varchar("bigcommerce_order_id", { length: 100 }),
  matched: boolean("matched").default(false),
  matchedAt: timestamp("matched_at"),
  notes: text("notes")
});

// BigCommerce Orders Cache - stores orders locally for matching
export const bigcommerceOrdersCache = pgTable("bigcommerce_orders_cache", {
  id: serial("id").primaryKey(),
  orderId: varchar("order_id", { length: 100 }).notNull().unique(),
  orderNumber: varchar("order_number", { length: 100 }),
  status: varchar("status", { length: 50 }),
  dateCreated: timestamp("date_created"),
  dateModified: timestamp("date_modified"),
  dateShipped: timestamp("date_shipped"), // Dispatch date
  customerEmail: varchar("customer_email", { length: 255 }),
  customerName: varchar("customer_name", { length: 255 }),
  totalIncTax: numeric("total_inc_tax", { precision: 10, scale: 2 }),
  totalExTax: numeric("total_ex_tax", { precision: 10, scale: 2 }),
  shippingCostIncTax: numeric("shipping_cost_inc_tax", { precision: 10, scale: 2 }),
  shippingMethod: varchar("shipping_method", { length: 255 }),
  shippingCarrier: varchar("shipping_carrier", { length: 255 }),
  trackingNumber: varchar("tracking_number", { length: 255 }),
  products: json("products"),
  shippingAddress: json("shipping_address"),
  billingAddress: json("billing_address"),
  fetchedAt: timestamp("fetched_at").defaultNow(),
  lastUpdated: timestamp("last_updated").defaultNow()
});

// Types for B2B quotes
export interface ExtractedQuoteData {
  items: Array<{
    sku?: string;
    productName?: string;
    quantity: number;
    unitPrice?: number;
  }>;
  customerInfo?: {
    name?: string;
    email?: string;
    company?: string;
    phone?: string;
  };
  shippingAddress?: {
    street?: string;
    city?: string;
    state?: string;
    zip?: string;
    country?: string;
  };
  billingAddress?: {
    street?: string;
    city?: string;
    state?: string;
    zip?: string;
    country?: string;
  };
  specialInstructions?: string;
}

export interface RuleCondition {
  field: string; // 'customer_type', 'order_total', 'quantity', 'product_category'
  operator: string; // 'equals', 'greater_than', 'less_than', 'contains'
  value: any;
}

export interface RuleAction {
  type: string; // 'add_shipping', 'apply_discount', 'apply_markup', 'add_fee', 'set_contact_name'
  value: number | string; // Support string values for contact name changes
  valueType: string; // 'percentage', 'fixed', 'text'
  description?: string;
}

// Schema definitions for B2B quotes
export const insertB2bQuoteSchema = createInsertSchema(b2bQuotes).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertB2bQuoteItemSchema = createInsertSchema(b2bQuoteItems).omit({
  id: true,
});

export const insertB2bQuoteRuleSchema = createInsertSchema(b2bQuoteRules).omit({
  id: true,
  createdAt: true,
});

export const insertGeat2goStatementSchema = createInsertSchema(geat2goStatements).omit({
  id: true,
  uploadDate: true
});

export const insertGeat2goTransactionSchema = createInsertSchema(geat2goTransactions).omit({
  id: true
});

export const insertBigcommerceOrdersCacheSchema = createInsertSchema(bigcommerceOrdersCache).omit({
  id: true,
  fetchedAt: true,
  lastUpdated: true
});

export type B2bQuote = typeof b2bQuotes.$inferSelect;
export type InsertB2bQuote = z.infer<typeof insertB2bQuoteSchema>;
export type B2bQuoteItem = typeof b2bQuoteItems.$inferSelect;
export type InsertB2bQuoteItem = z.infer<typeof insertB2bQuoteItemSchema>;
export type B2bQuoteRule = typeof b2bQuoteRules.$inferSelect;
export type InsertB2bQuoteRule = z.infer<typeof insertB2bQuoteRuleSchema>;
export type Geat2goStatement = typeof geat2goStatements.$inferSelect;
export type InsertGeat2goStatement = z.infer<typeof insertGeat2goStatementSchema>;
export type Geat2goTransaction = typeof geat2goTransactions.$inferSelect;
export type InsertGeat2goTransaction = z.infer<typeof insertGeat2goTransactionSchema>;
export type BigcommerceOrdersCache = typeof bigcommerceOrdersCache.$inferSelect;
export type InsertBigcommerceOrdersCache = z.infer<typeof insertBigcommerceOrdersCacheSchema>;

// B2B Address interface for frontend
export interface B2BAddress {
  firstName?: string;
  lastName?: string;
  company?: string;
  street?: string;
  street2?: string;
  city?: string;
  state?: string;
  zipCode?: string;
  country?: string;
}

// Tanda API types for roster management
export interface TandaEmployee {
  id: number;
  name: string;
  email: string;
  employee_id?: string;
  department?: string;
  photo_url?: string;
  status: string;
}

export interface TandaShift {
  id: number;
  user_id: number;
  roster_id: number;
  start: string; // ISO datetime
  finish: string; // ISO datetime
  break_start?: string;
  break_finish?: string;
  status: string;
  notes?: string;
  department_id?: number;
  cost?: number;
}

export interface TandaRoster {
  id: number;
  date: string; // ISO date
  shifts: TandaShift[];
}

export interface TandaDepartment {
  id: number;
  name: string;
  colour: string;
}

// Combined roster data for frontend display
export interface RosterData {
  week_start: string; // ISO date
  week_end: string; // ISO date
  employees: TandaEmployee[];
  departments: TandaDepartment[];
  shifts: TandaShift[];
}

export interface RosterDay {
  date: string;
  day_name: string;
  shifts: TandaShift[];
}

export interface EmployeeWeeklyRoster {
  employee: TandaEmployee;
  days: RosterDay[];
  total_hours: number;
}

// Google Search Console 404 Redirects table
export const gscRedirects = pgTable("gsc_redirects", {
  id: serial("id").primaryKey(),
  sourceUrl: text("source_url").notNull(),
  targetUrl: text("target_url"),
  redirectType: text("redirect_type").default("301"),
  status: text("status").default("pending"), // pending, processed, approved, rejected
  aiSuggestion: text("ai_suggestion"), // AI extracted product/category
  confidence: real("confidence"), // AI confidence score
  batchId: text("batch_id"), // Group uploads together
  processedAt: timestamp("processed_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow()
});

export const insertGscRedirectSchema = createInsertSchema(gscRedirects).omit({
  id: true,
  createdAt: true,
  updatedAt: true
});

export type InsertGscRedirect = z.infer<typeof insertGscRedirectSchema>;
export type GscRedirect = typeof gscRedirects.$inferSelect;

// Order Status CSV Upload Schema
export const orderStatusBatches = pgTable("order_status_batches", {
  id: serial("id").primaryKey(),
  batchId: text("batch_id").notNull().unique(),
  fileName: text("file_name").notNull(),
  totalItems: integer("total_items").default(0),
  processedItems: integer("processed_items").default(0),
  foundOrders: integer("found_orders").default(0),
  isCompleted: boolean("is_completed").default(false),
  completedBy: integer("completed_by").references(() => authorizedUsers.id),
  completedAt: timestamp("completed_at"),
  uploadedBy: integer("uploaded_by").references(() => authorizedUsers.id),
  createdAt: timestamp("created_at").defaultNow()
});

export const orderStatusItems = pgTable("order_status_items", {
  id: serial("id").primaryKey(),
  batchId: text("batch_id").notNull(),
  invoiceId: text("invoice_id").notNull(),
  orderId: text("order_id").notNull(),
  customerGroupId: text("customer_group_id"),
  companyName: text("company_name"),
  issuedAt: text("issued_at"), // Store as text to preserve original format
  dueDate: text("due_date"), // Store as text to preserve original format
  currency: text("currency"),
  invoiceTotal: numeric("invoice_total"),
  amountDue: numeric("amount_due"),
  status: text("status"),
  channel: text("channel"),
  // Order matching data
  orderFound: boolean("order_found").default(false),
  orderData: json("order_data"), // Store matched order details
  uploadedAt: timestamp("uploaded_at").defaultNow(),
  createdAt: timestamp("created_at").defaultNow()
});

// AP Manifest and BigCommerce Shipments schema definitions
export const insertBigcommerceShipmentSchema = createInsertSchema(bigcommerceShipments).omit({
  id: true,
  uploadedAt: true,
  createdAt: true,
});

export const insertApManifestItemSchema = createInsertSchema(apManifestItems).omit({
  id: true,
  uploadedAt: true,
  createdAt: true,
});

export const insertApManifestBatchSchema = createInsertSchema(apManifestBatches).omit({
  id: true,
  createdAt: true,
});

// Order Status schema exports
export const insertOrderStatusBatchSchema = createInsertSchema(orderStatusBatches).omit({
  id: true,
  createdAt: true,
});

export const insertOrderStatusItemSchema = createInsertSchema(orderStatusItems).omit({
  id: true,
  uploadedAt: true,
  createdAt: true,
});

export type BigcommerceShipment = typeof bigcommerceShipments.$inferSelect;
export type InsertBigcommerceShipment = z.infer<typeof insertBigcommerceShipmentSchema>;
export type ApManifestItem = typeof apManifestItems.$inferSelect;
export type InsertApManifestItem = z.infer<typeof insertApManifestItemSchema>;
export type ApManifestBatch = typeof apManifestBatches.$inferSelect;
export type InsertApManifestBatch = z.infer<typeof insertApManifestBatchSchema>;
export type OrderStatusBatch = typeof orderStatusBatches.$inferSelect;
export type InsertOrderStatusBatch = z.infer<typeof insertOrderStatusBatchSchema>;
export type OrderStatusItem = typeof orderStatusItems.$inferSelect;
export type InsertOrderStatusItem = z.infer<typeof insertOrderStatusItemSchema>;

// Invoice Management Tables for PDF Generation and Email
export const invoices = pgTable("invoices", {
  id: serial("id").primaryKey(),
  orderId: text("order_id").notNull().unique(), // BigCommerce Order Number = Invoice Number
  pdfUrl: text("pdf_url"), // Public URL for B2B Edition access
  pdfPath: text("pdf_path"), // Local storage path
  pdfToken: text("pdf_token").unique(), // Secure token for public access
  
  // Customer details (editable)
  billingEmail: text("billing_email").notNull(),
  billingDetails: jsonb("billing_details").$type<{
    firstName: string;
    lastName: string;
    company?: string;
    street1: string;
    street2?: string;
    city: string;
    state: string;
    zipCode: string;
    country: string;
    phone?: string;
  }>().notNull(),
  
  shippingDetails: jsonb("shipping_details").$type<{
    firstName: string;
    lastName: string;
    company?: string;
    street1: string;
    street2?: string;
    city: string;
    state: string;
    zipCode: string;
    country: string;
    phone?: string;
  }>().notNull(),
  
  // Order details
  lineItems: jsonb("line_items").$type<Array<{
    sku: string;
    name: string;
    quantity: number;
    priceExTax: number;
    priceIncTax: number;
    totalExTax: number;
    totalIncTax: number;
  }>>().notNull(),
  
  totals: jsonb("totals").$type<{
    subtotalExTax: number;
    subtotalIncTax: number;
    shippingExTax: number;
    shippingIncTax: number;
    taxTotal: number;
    grandTotal: number;
  }>().notNull(),
  
  // Payment information
  paymentMethod: text("payment_method").notNull(),
  paymentStatus: text("payment_status").default("pending"), // pending, paid
  amountPaid: numeric("amount_paid").default("0"),
  amountOwing: numeric("amount_owing").notNull(),
  
  // B2B Integration
  b2bQuoteId: text("b2b_quote_id"),
  b2bSyncStatus: text("b2b_sync_status"), // pending, synced, failed
  b2bSyncedAt: timestamp("b2b_synced_at"),
  externalPdfUrl: text("external_pdf_url"), // URL sent to B2B Edition
  
  // Automation settings
  autoMode: boolean("auto_mode").default(false),
  
  // Timestamps
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  lastSentAt: timestamp("last_sent_at"), // Only set AFTER successful email delivery
  sendCount: integer("send_count").default(0),
  sendingLockAt: timestamp("sending_lock_at") // Atomic lock for concurrency control, cleared on failure
}, (table) => ({
  orderIdIdx: index("invoices_order_id_idx").on(table.orderId),
  pdfTokenIdx: index("invoices_pdf_token_idx").on(table.pdfToken),
  b2bQuoteIdIdx: index("invoices_b2b_quote_id_idx").on(table.b2bQuoteId)
}));

// Invoice History for tracking all sends and edits
export const invoiceHistory = pgTable("invoice_history", {
  id: serial("id").primaryKey(),
  invoiceId: integer("invoice_id").notNull().references(() => invoices.id),
  action: text("action").notNull(), // generated, sent, edited, resent, b2b_synced, failed, opened, clicked, auto_generated
  
  // Email details (if sent)
  sentTo: text("sent_to"),
  sentCc: text("sent_cc"),
  emailStatus: text("email_status"), // pending, sent, failed, delivered, opened, clicked
  emailError: text("email_error"),
  sendgridMessageId: text("sendgrid_message_id"),
  
  // Read confirmation tracking
  readAt: timestamp("read_at"), // When email was first opened
  readCount: integer("read_count").default(0), // Number of times opened
  lastReadAt: timestamp("last_read_at"), // Most recent read time
  readConfirmed: boolean("read_confirmed").default(false), // Whether read confirmation received
  
  // Email engagement tracking
  linksClicked: integer("links_clicked").default(0), // Number of links clicked in email
  timeSpentReading: integer("time_spent_reading"), // Seconds (if trackable)
  userAgent: text("user_agent"), // From email client
  readLocation: text("read_location"), // IP-based location
  
  // Changed data (for edits)
  changedFields: jsonb("changed_fields").$type<Record<string, any>>(),
  previousValues: jsonb("previous_values").$type<Record<string, any>>(),
  
  // PDF snapshot
  pdfVersion: text("pdf_version"), // Path to stored version
  
  // Enhanced action details
  actionDetails: jsonb("action_details").$type<Record<string, any>>(), // Detailed context
  ipAddress: text("ip_address"), // For tracking actions
  
  // User who performed action
  performedBy: text("performed_by"),
  notes: text("notes"),
  
  createdAt: timestamp("created_at").defaultNow().notNull()
}, (table) => ({
  invoiceIdIdx: index("invoice_history_invoice_id_idx").on(table.invoiceId),
  actionIdx: index("invoice_history_action_idx").on(table.action),
  readAtIdx: index("invoice_history_read_at_idx").on(table.readAt),
  sendgridMessageIdIdx: index("invoice_history_sendgrid_id_idx").on(table.sendgridMessageId)
}));

// Invoice Settings for global configuration
export const invoiceSettings = pgTable("invoice_settings", {
  id: serial("id").primaryKey(),
  key: text("key").notNull().unique(),
  value: jsonb("value"),
  updatedAt: timestamp("updated_at").defaultNow().notNull()
});

// Invoice Jobs Queue for reliable PDF generation
// Webhooks create jobs here, background worker processes them
export const invoiceJobs = pgTable("invoice_jobs", {
  id: serial("id").primaryKey(),
  orderId: text("order_id").notNull().unique(), // BigCommerce order ID - one job per order
  status: text("status").notNull().default("pending"), // pending, processing, completed, failed, dead
  
  // Job payload - snapshot of order data needed for invoice generation
  payload: jsonb("payload").$type<{
    orderId: string;
    source: string; // 'webhook' | 'manual' | 'sweep'
    webhookEventId?: number;
  }>().notNull(),
  
  // Retry tracking
  attempts: integer("attempts").notNull().default(0),
  maxAttempts: integer("max_attempts").notNull().default(5),
  nextRunAt: timestamp("next_run_at").defaultNow().notNull(), // For exponential backoff
  
  // Processing timestamps
  startedAt: timestamp("started_at"),
  completedAt: timestamp("completed_at"),
  
  // Error tracking
  lastError: text("last_error"),
  errorHistory: jsonb("error_history").$type<Array<{
    attempt: number;
    error: string;
    timestamp: string;
  }>>(),
  
  // Metadata
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  
  // Link to invoice record (set when invoice is created)
  invoiceId: integer("invoice_id").references(() => invoices.id),
  
  // Processing lock - prevents concurrent processing
  lockedAt: timestamp("locked_at"),
  lockedBy: text("locked_by") // Worker identifier
}, (table) => ({
  orderIdIdx: index("invoice_jobs_order_id_idx").on(table.orderId),
  statusIdx: index("invoice_jobs_status_idx").on(table.status),
  nextRunAtIdx: index("invoice_jobs_next_run_at_idx").on(table.nextRunAt),
  statusNextRunIdx: index("invoice_jobs_status_next_run_idx").on(table.status, table.nextRunAt)
}));

// Create insert schemas for invoice tables
export const insertInvoiceSchema = createInsertSchema(invoices).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  sendCount: true
});

export const insertInvoiceHistorySchema = createInsertSchema(invoiceHistory).omit({
  id: true,
  createdAt: true
});

export const insertInvoiceSettingsSchema = createInsertSchema(invoiceSettings).omit({
  id: true,
  updatedAt: true
});

export const insertInvoiceJobSchema = createInsertSchema(invoiceJobs).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  attempts: true,
  startedAt: true,
  completedAt: true,
  lockedAt: true,
  lockedBy: true,
  errorHistory: true
});

// Type exports for invoices
export type Invoice = typeof invoices.$inferSelect;
export type InsertInvoice = z.infer<typeof insertInvoiceSchema>;
export type InvoiceHistory = typeof invoiceHistory.$inferSelect;
export type InsertInvoiceHistory = z.infer<typeof insertInvoiceHistorySchema>;
export type InvoiceSettings = typeof invoiceSettings.$inferSelect;
export type InsertInvoiceSettings = z.infer<typeof insertInvoiceSettingsSchema>;
export type InvoiceJob = typeof invoiceJobs.$inferSelect;
export type InsertInvoiceJob = z.infer<typeof insertInvoiceJobSchema>;

// Backup download logs table
export const backupLogs = pgTable("backup_logs", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull(),
  userEmail: text("user_email").notNull(),
  userName: text("user_name").notNull(),
  ipAddress: text("ip_address").notNull(),
  userAgent: text("user_agent"),
  backupSize: text("backup_size"),
  recordCount: integer("record_count"),
  downloadedAt: timestamp("downloaded_at").defaultNow().notNull(),
});

export type BackupLog = typeof backupLogs.$inferSelect;
export const insertBackupLogSchema = createInsertSchema(backupLogs).omit({
  id: true,
  downloadedAt: true
});
export type InsertBackupLog = z.infer<typeof insertBackupLogSchema>;

// Webhook activity logs table
export const webhookLogs = pgTable("webhook_logs", {
  id: serial("id").primaryKey(),
  orderId: text("order_id"),
  webhookScope: text("webhook_scope"), // e.g. store/order/created
  requestBody: jsonb("request_body").$type<Record<string, any>>(),
  requestHeaders: jsonb("request_headers").$type<Record<string, any>>(),
  authStatus: text("auth_status"), // verified, failed, none
  orderStatus: text("order_status"), // Status from BigCommerce order
  paymentMethod: text("payment_method"),
  autoModeEnabled: boolean("auto_mode_enabled"),
  shouldGenerateInvoice: boolean("should_generate_invoice"),
  invoiceGenerated: boolean("invoice_generated"),
  invoiceError: text("invoice_error"),
  processingTime: integer("processing_time"), // milliseconds
  createdAt: timestamp("created_at").defaultNow().notNull()
}, (table) => ({
  orderIdIdx: index("webhook_logs_order_id_idx").on(table.orderId),
  scopeIdx: index("webhook_logs_scope_idx").on(table.webhookScope),
  createdAtIdx: index("webhook_logs_created_at_idx").on(table.createdAt)
}));

export type WebhookLog = typeof webhookLogs.$inferSelect;

// B2B Automation Types
export const insertB2bAutomationSettingsSchema = createInsertSchema(b2bAutomationSettings).omit({
  id: true,
  createdAt: true,
  updatedAt: true
});
export type B2bAutomationSettings = typeof b2bAutomationSettings.$inferSelect;
export type InsertB2bAutomationSettings = z.infer<typeof insertB2bAutomationSettingsSchema>;

export const insertB2bAutomationLogSchema = createInsertSchema(b2bAutomationLog).omit({
  id: true,
  processedAt: true
});
export type B2bAutomationLog = typeof b2bAutomationLog.$inferSelect;
export type InsertB2bAutomationLog = z.infer<typeof insertB2bAutomationLogSchema>;
export const insertWebhookLogSchema = createInsertSchema(webhookLogs).omit({
  id: true,
  createdAt: true
});
export type InsertWebhookLog = z.infer<typeof insertWebhookLogSchema>;

// Webhook event tracking table for duplicate prevention
export const webhookEvents = pgTable("webhook_events", {
  id: serial("id").primaryKey(),
  orderId: text("order_id").notNull(),
  eventType: text("event_type").notNull(), // 'created' or 'statusUpdated'
  scope: text("scope").notNull(), // e.g. store/order/created, store/order/statusUpdated
  webhookHash: text("webhook_hash"), // BigCommerce webhook hash for verification
  orderStatus: text("order_status"), // Order status at time of processing
  previousStatus: text("previous_status"), // For status update events
  invoiceGenerated: boolean("invoice_generated").default(false),
  invoiceId: integer("invoice_id"),
  processedAt: timestamp("processed_at").defaultNow().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull()
}, (table) => ({
  orderIdEventTypeIdx: index("webhook_events_order_event_idx").on(table.orderId, table.eventType),
  orderIdIdx: index("webhook_events_order_id_idx").on(table.orderId),
  processedAtIdx: index("webhook_events_processed_at_idx").on(table.processedAt),
  webhookHashIdx: uniqueIndex("webhook_events_webhook_hash_unique").on(table.webhookHash)
}));

export type WebhookEvent = typeof webhookEvents.$inferSelect;
export const insertWebhookEventSchema = createInsertSchema(webhookEvents).omit({
  id: true,
  processedAt: true,
  createdAt: true
});
export type InsertWebhookEvent = z.infer<typeof insertWebhookEventSchema>;

// Pending Order Processing queue for delayed invoice generation
export const pendingOrderProcessing = pgTable("pending_order_processing", {
  id: serial("id").primaryKey(),
  orderId: text("order_id").notNull().unique(),
  status: text("status").notNull(), // 'pending', 'processing', 'completed', 'cancelled'
  initialOrderStatus: text("initial_order_status"), // Status when first received
  currentOrderStatus: text("current_order_status"), // Latest known status
  paymentMethod: text("payment_method"),
  checkAttempts: integer("check_attempts").default(0).notNull(), // How many times we've checked status
  nextCheckAt: timestamp("next_check_at").notNull(), // When to check status next (2min, 10min)
  lastCheckedAt: timestamp("last_checked_at"), // When we last checked the order status
  invoiceGenerated: boolean("invoice_generated").default(false),
  processedVia: text("processed_via"), // 'webhook_status_update', '2min_check', '10min_check', 'manual'
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => ({
  orderIdIdx: index("pending_order_processing_order_id_idx").on(table.orderId),
  statusIdx: index("pending_order_processing_status_idx").on(table.status),
  nextCheckIdx: index("pending_order_processing_next_check_idx").on(table.nextCheckAt),
}));

export type PendingOrderProcessing = typeof pendingOrderProcessing.$inferSelect;
export const insertPendingOrderProcessingSchema = createInsertSchema(pendingOrderProcessing).omit({
  id: true,
  createdAt: true,
  updatedAt: true
});
export type InsertPendingOrderProcessing = z.infer<typeof insertPendingOrderProcessingSchema>;

// Fred POS Integration Tables

// Fred sync configuration and settings
export const fredSyncSettings = pgTable("fred_sync_settings", {
  id: serial("id").primaryKey(),
  environment: text("environment").notNull().default("dev"), // 'dev' or 'prod'
  fredApiKey: text("fred_api_key"), // Encrypted API key
  fredApiUrl: text("fred_api_url").default("https://api-qat.fred.com.au/apis/v1.2"),
  enabled: boolean("enabled").default(false),
  
  // Automated sync settings
  autoSyncEnabled: boolean("auto_sync_enabled").default(false),
  autoSyncStartHour: integer("auto_sync_start_hour").default(20), // 8pm
  autoSyncEndHour: integer("auto_sync_end_hour").default(7), // 7am
  batchSize: integer("batch_size").default(10),
  syncIntervalMinutes: integer("sync_interval_minutes").default(5),
  
  // Data sync settings
  itemSyncEnabled: boolean("item_sync_enabled").default(true),
  stockSyncEnabled: boolean("stock_sync_enabled").default(true),
  supplierSyncEnabled: boolean("supplier_sync_enabled").default(true),
  invoiceSyncEnabled: boolean("invoice_sync_enabled").default(true),
  categorySyncEnabled: boolean("category_sync_enabled").default(true),
  
  // Order sync settings
  orderSyncEnabled: boolean("order_sync_enabled").default(false),
  syncOrderStatuses: text("sync_order_statuses").array().default(sql`ARRAY['Shipped', 'External Delivery Completed']`),
  dryRunMode: boolean("dry_run_mode").default(false),
  tenderCode: text("tender_code").default("eCOM"), // Fred POS tender code for POSSALE (e.g. 'eCOM', 'CASH')
  
  // Sync date range
  syncFromDate: timestamp("sync_from_date"), // Start date for syncing Fred data (null = sync all historical data)
  minOrderId: integer("min_order_id"), // Minimum BigCommerce order ID to sync (null = no block)
  
  // Order sweep service
  orderSweepEnabled: boolean("order_sweep_enabled").default(false), // Monitor BigCommerce orders for status changes
  orderSweepIntervalMinutes: integer("order_sweep_interval_minutes").default(15), // Check every 15 minutes
  
  // International tax settings
  internationalTaxFree: boolean("international_tax_free").default(false),
  
  // Stock monitoring
  lowStockThreshold: integer("low_stock_threshold").default(10),
  
  // Scheduled sync settings
  scheduledSyncFrequency: text("scheduled_sync_frequency").default("off"), // 'off', 'daily', 'weekly'
  scheduledSyncTime: text("scheduled_sync_time").default("02:00"), // HH:MM in AEST
  scheduledSyncDay: integer("scheduled_sync_day").default(1), // Day of week for weekly (0=Sun, 1=Mon, etc.)
  scheduledSyncFields: text("scheduled_sync_fields").array().default(sql`ARRAY['items', 'supplierItems', 'suppliers', 'categories', 'invoices']`), // Tier 2 full catalogue sync fields (stock/price handled separately by Tier 1 frequent sync via priceStock)
  lastScheduledSyncAt: timestamp("last_scheduled_sync_at"),

  // Frequent SOH + Price sync (Tier 1)
  frequentSyncIntervalHours: integer("frequent_sync_interval_hours").default(6), // Run SOH+price sync this many hours apart (max 4x/day)
  
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull()
});

// Fred sync status tracking
export const fredSyncStatus = pgTable("fred_sync_status", {
  id: serial("id").primaryKey(),
  dataType: text("data_type").notNull(), // 'items', 'stock', 'suppliers', 'invoices', 'categories', 'rebates'
  lastSyncedAt: timestamp("last_synced_at"),
  lastSuccessfulSync: timestamp("last_successful_sync"),
  lastFailedSync: timestamp("last_failed_sync"),
  lastError: text("last_error"),
  recordCount: integer("record_count").default(0),
  syncDuration: integer("sync_duration"), // milliseconds
  syncStatus: text("sync_status").default("idle"), // 'idle', 'syncing', 'success', 'failed'
  pendingResponseId: text("pending_response_id"), // Fred async responseId being polled
  currentCursor: text("current_cursor"), // lastUpdatedDate cursor for multi-page item syncs
  nextScheduledSync: timestamp("next_scheduled_sync"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull()
}, (table) => ({
  dataTypeIdx: uniqueIndex("fred_sync_status_data_type_idx").on(table.dataType)
}));

// Fred items/products
export const fredItems = pgTable("fred_items", {
  id: serial("id").primaryKey(),
  itemId: integer("item_id").notNull(), // Fred internal ID (= BigCommerce SKU)
  hqId: integer("hq_id"), // Fred HQ ID (appCatHqId) for cross-store identification
  code: text("code"), // Fred internal product code
  barcode: text("barcode"),
  sku: text("sku"), // BigCommerce SKU (= itemId as string)
  itemName: text("item_name"),
  description: text("description"),
  categoryId: integer("category_id"),
  departmentId: integer("department_id"),
  supplierId: integer("supplier_id"),
  
  retailPrice: numeric("retail_price"),
  retailPriceExGst: numeric("retail_price_ex_gst"),
  recommendedRetailPrice: numeric("recommended_retail_price"),
  costPrice: numeric("cost_price"),
  averageCost: numeric("average_cost"),
  taxAmount: numeric("tax_amount"),
  rrp: numeric("rrp"),
  salePrice: numeric("sale_price"),
  taxType: text("tax_type"),
  uom: text("uom"),
  packSize: numeric("pack_size"),
  brand: text("brand"),
  primaryVendorId: integer("primary_vendor_id"),
  primaryVendorName: text("primary_vendor_name"),
  primaryVendorCode: text("primary_vendor_code"),
  primaryVendorExternalId: text("primary_vendor_external_id"),
  
  stockOnHand: numeric("stock_on_hand").default("0"),
  reservedStock: numeric("reserved_stock").default("0"),
  availableStock: numeric("available_stock").default("0"),
  minimumStock: numeric("minimum_stock"),
  maximumStock: numeric("maximum_stock"),
  quantityCommitted: numeric("quantity_committed"),
  quantityOnOrder: numeric("quantity_on_order"),
  
  isActive: boolean("is_active").default(true),
  doNotOrder: boolean("do_not_order").default(false),
  managedProduct: boolean("managed_product").default(false),
  isScript: boolean("is_script").default(false),
  scriptNumber: integer("script_number"),
  
  lastReceived: timestamp("last_received"),
  fredModifiedDate: timestamp("fred_modified_date"),
  fredCreatedDate: timestamp("fred_created_date"),
  syncedAt: timestamp("synced_at").defaultNow().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull()
}, (table) => ({
  itemIdIdx: uniqueIndex("fred_items_item_id_idx").on(table.itemId),
  barcodeIdx: index("fred_items_barcode_idx").on(table.barcode),
  skuIdx: index("fred_items_sku_idx").on(table.sku),
  hqIdIdx: index("fred_items_hq_id_idx").on(table.hqId),
  codeIdx: index("fred_items_code_idx").on(table.code)
}));

// Fred item seeds — loaded from Fred's own CSV export to provide coverage beyond the 5,000 API cap
export const fredItemSeeds = pgTable("fred_item_seeds", {
  id: serial("id").primaryKey(),
  code: text("code").notNull(),
  hqId: integer("hq_id"),
  barcode: text("barcode"),
  itemName: text("item_name"),
  retailPrice: numeric("retail_price"),
  costPrice: numeric("cost_price"),
  stockOnHand: integer("stock_on_hand"),
  department: text("department"),
  itemType: text("item_type"),
  primaryVendorName: text("primary_vendor_name"),
  primaryVendorCode: text("primary_vendor_code"),
  fredCreatedDate: date("fred_created_date"),
  fredModifiedDate: timestamp("fred_modified_date"),
  lastSold: timestamp("last_sold"),
  appCatLinked: boolean("app_cat_linked"),
  isResolved: boolean("is_resolved").notNull().default(false),
  resolvedItemId: integer("resolved_item_id"),
  resolvedAt: timestamp("resolved_at"),
  createdAt: timestamp("created_at").defaultNow().notNull()
}, (table) => ({
  codeIdx: uniqueIndex("fred_item_seeds_code_idx").on(table.code),
  hqIdIdx: index("fred_item_seeds_hq_id_idx").on(table.hqId),
  barcodeIdx: index("fred_item_seeds_barcode_idx").on(table.barcode),
  isResolvedIdx: index("fred_item_seeds_is_resolved_idx").on(table.isResolved)
}));

export const insertFredItemSeedSchema = createInsertSchema(fredItemSeeds).omit({
  id: true,
  createdAt: true,
});
export type InsertFredItemSeed = z.infer<typeof insertFredItemSeedSchema>;
export type FredItemSeed = typeof fredItemSeeds.$inferSelect;

// Fred item barcodes — stores all barcodes per item (Fred items can have multiple)
export const fredItemBarcodes = pgTable("fred_item_barcodes", {
  id: serial("id").primaryKey(),
  itemId: integer("item_id").notNull(), // FK to fred_items.item_id
  barcode: text("barcode").notNull(),
  barcodeSetupId: text("barcode_setup_id"),
  isActive: boolean("is_active").default(true).notNull(),
  isPrimary: boolean("is_primary").default(false).notNull(),
  syncedAt: timestamp("synced_at").defaultNow().notNull()
}, (table) => ({
  barcodeIdx: index("fred_item_barcodes_barcode_idx").on(table.barcode),
  itemIdIdx: index("fred_item_barcodes_item_id_idx").on(table.itemId),
  uniqueBarcodeItemIdx: uniqueIndex("fred_item_barcodes_unique_idx").on(table.itemId, table.barcode)
}));

export type FredItemBarcode = typeof fredItemBarcodes.$inferSelect;
export type InsertFredItemBarcode = typeof fredItemBarcodes.$inferInsert;

// Fred suppliers
export const fredSuppliers = pgTable("fred_suppliers", {
  id: serial("id").primaryKey(),
  supplierId: integer("supplier_id").notNull().unique(),
  appCatHqId: integer("app_cat_hq_id"),
  name: text("name"),
  code: text("code"),
  abn: text("abn"),
  
  // Contact
  addressLine1: text("address_line_1"),
  addressLine2: text("address_line_2"),
  city: text("city"),
  state: text("state"),
  postCode: text("post_code"),
  email: text("email"),
  phoneNumber: text("phone_number"),
  faxNumber: text("fax_number"),
  
  // Settings
  applyTax: boolean("apply_tax").default(true),
  isManufacturer: boolean("is_manufacturer").default(false),
  isTransfer: boolean("is_transfer").default(false),
  isActive: boolean("is_active").default(true),
  isGatewaySupported: boolean("is_gateway_supported").default(false),
  minimumOrderAmount: numeric("minimum_order_amount"),
  
  remarks: text("remarks"),
  fredModifiedDate: timestamp("fred_modified_date"),
  syncedAt: timestamp("synced_at").defaultNow().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull()
});

// Fred stock levels (real-time tracking)
export const fredStockLevels = pgTable("fred_stock_levels", {
  id: serial("id").primaryKey(),
  itemId: integer("item_id").notNull(),
  hqId: integer("hq_id"),
  barcode: text("barcode"),
  stockOnHand: numeric("stock_on_hand").notNull(),
  reservedStock: numeric("reserved_stock").default("0"),
  availableStock: numeric("available_stock").notNull(),
  previousLevel: numeric("previous_level"),
  changeAmount: numeric("change_amount"),
  changeReason: text("change_reason"),
  fredModifiedDate: timestamp("fred_modified_date"),
  syncedAt: timestamp("synced_at").defaultNow().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull()
}, (table) => ({
  itemIdIdx: index("fred_stock_levels_item_id_idx").on(table.itemId),
  syncedAtIdx: index("fred_stock_levels_synced_at_idx").on(table.syncedAt)
}));

// Fred invoices received (purchase order tracking)
export const fredInvoicesReceived = pgTable("fred_invoices_received", {
  id: serial("id").primaryKey(),
  invoiceId: integer("invoice_id").notNull(),
  purchaseOrderId: integer("purchase_order_id"),
  supplierId: integer("supplier_id"),
  supplierName: text("supplier_name"),
  invoiceNumber: text("invoice_number"),
  invoiceDate: timestamp("invoice_date"),
  receivedDate: timestamp("received_date"),
  
  // Financial
  totalAmount: numeric("total_amount"),
  totalTax: numeric("total_tax"),
  totalExTax: numeric("total_ex_tax"),
  discountAmount: numeric("discount_amount"),
  
  // Line items (stored as JSON for flexibility)
  lineItems: jsonb("line_items").$type<Array<{
    itemId: number;
    barcode: string;
    description: string;
    quantityOrdered: number;
    quantityReceived: number;
    unitCost: number;
    totalCost: number;
    tax: number;
  }>>(),
  
  status: text("status"), // 'pending', 'partial', 'complete', 'cancelled'
  notes: text("notes"),
  
  fredModifiedDate: timestamp("fred_modified_date"),
  syncedAt: timestamp("synced_at").defaultNow().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull()
}, (table) => ({
  invoiceIdIdx: uniqueIndex("fred_invoices_received_invoice_id_idx").on(table.invoiceId),
  supplierIdIdx: index("fred_invoices_received_supplier_id_idx").on(table.supplierId),
  invoiceDateIdx: index("fred_invoices_received_invoice_date_idx").on(table.invoiceDate)
}));

// Fred departments and categories
export const fredDepartments = pgTable("fred_departments", {
  id: serial("id").primaryKey(),
  departmentId: integer("department_id").notNull().unique(),
  departmentName: text("department_name"),
  parentDepartmentId: integer("parent_department_id"),
  isActive: boolean("is_active").default(true),
  syncedAt: timestamp("synced_at").defaultNow().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull()
});

export const fredCategories = pgTable("fred_categories", {
  id: serial("id").primaryKey(),
  categoryId: integer("category_id").notNull().unique(),
  categoryName: text("category_name"),
  departmentId: integer("department_id"),
  parentCategoryId: integer("parent_category_id"),
  isActive: boolean("is_active").default(true),
  syncedAt: timestamp("synced_at").defaultNow().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull()
});

// Fred rebates
export const fredRebates = pgTable("fred_rebates", {
  id: serial("id").primaryKey(),
  itemRebateId: integer("item_rebate_id").notNull().unique(),
  itemId: integer("item_id").notNull(),
  appCatHqId: integer("app_cat_hq_id"),
  startDate: timestamp("start_date"),
  endDate: timestamp("end_date"),
  rebateAmount: numeric("rebate_amount"),
  rebateType: text("rebate_type"), // 'EveryDay' or 'Promotional'
  fredModifiedDate: timestamp("fred_modified_date"),
  syncedAt: timestamp("synced_at").defaultNow().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull()
}, (table) => ({
  itemIdIdx: index("fred_rebates_item_id_idx").on(table.itemId)
}));

// SKU mapping between BigCommerce and Fred
export const fredSkuMappings = pgTable("fred_sku_mappings", {
  id: serial("id").primaryKey(),
  bigcommerceSku: text("bigcommerce_sku").notNull(),
  fredItemId: integer("fred_item_id"),
  fredBarcode: text("fred_barcode"),
  fredHqId: integer("fred_hq_id"),
  
  // Mapping metadata
  mappingType: text("mapping_type").default("manual"), // 'manual', 'auto', 'suggested'
  confidence: numeric("confidence"), // For auto-mappings
  mappedBy: text("mapped_by"),
  mappedAt: timestamp("mapped_at"),
  
  // Validation
  isVerified: boolean("is_verified").default(false),
  verifiedBy: text("verified_by"),
  verifiedAt: timestamp("verified_at"),
  
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull()
}, (table) => ({
  bigcommerceSkuIdx: uniqueIndex("fred_sku_mappings_bc_sku_idx").on(table.bigcommerceSku),
  fredItemIdIdx: index("fred_sku_mappings_fred_item_id_idx").on(table.fredItemId)
}));

// Order sync logs to Fred
export const fredOrderSyncLogs = pgTable("fred_order_sync_logs", {
  id: serial("id").primaryKey(),
  bigcommerceOrderId: text("bigcommerce_order_id").notNull(),
  fredTransactionNumber: text("fred_transaction_number"),
  
  // Sync details
  syncStatus: text("sync_status").notNull(), // 'pending', 'success', 'failed', 'manual_review', 'skipped'
  syncAttempts: integer("sync_attempts").default(0),
  lastAttemptAt: timestamp("last_attempt_at"),
  syncedAt: timestamp("synced_at"),
  
  // Error tracking
  errorMessage: text("error_message"),
  errorDetails: jsonb("error_details").$type<Record<string, any>>(),
  unmappedSkus: text("unmapped_skus").array(),
  
  // Request/response
  requestPayload: jsonb("request_payload").$type<Record<string, any>>(),
  responsePayload: jsonb("response_payload").$type<Record<string, any>>(),
  
  // Processing metadata
  environment: text("environment").default("dev"),
  dryRun: boolean("dry_run").default(false),
  processedBy: text("processed_by"),
  
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull()
}, (table) => ({
  orderIdIdx: index("fred_order_sync_logs_order_id_idx").on(table.bigcommerceOrderId),
  syncStatusIdx: index("fred_order_sync_logs_status_idx").on(table.syncStatus),
  createdAtIdx: index("fred_order_sync_logs_created_at_idx").on(table.createdAt)
}));

// Manual review queue for unmapped SKUs
export const fredManualReviewQueue = pgTable("fred_manual_review_queue", {
  id: serial("id").primaryKey(),
  bigcommerceOrderId: text("bigcommerce_order_id").notNull(),
  orderDate: timestamp("order_date"),
  orderStatus: text("order_status"),
  customerName: text("customer_name"),
  orderTotal: numeric("order_total"),
  
  // Review details
  reviewStatus: text("review_status").default("pending"), // 'pending', 'in_review', 'resolved', 'skipped'
  reviewReason: text("review_reason"), // 'unmapped_sku', 'price_mismatch', 'stock_issue', etc.
  unmappedSkus: jsonb("unmapped_skus").$type<Array<{
    sku: string;
    productName: string;
    quantity: number;
    price: number;
  }>>(),
  
  // Resolution
  resolvedBy: text("resolved_by"),
  resolvedAt: timestamp("resolved_at"),
  resolutionNotes: text("resolution_notes"),
  
  // Priority
  priority: integer("priority").default(0), // Higher = more urgent
  
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull()
}, (table) => ({
  orderIdIdx: uniqueIndex("fred_manual_review_queue_order_id_idx").on(table.bigcommerceOrderId),
  reviewStatusIdx: index("fred_manual_review_queue_status_idx").on(table.reviewStatus),
  priorityIdx: index("fred_manual_review_queue_priority_idx").on(table.priority)
}));

// Fred purchase orders
export const fredPurchaseOrders = pgTable("fred_purchase_orders", {
  id: serial("id").primaryKey(),
  purchaseOrderId: integer("purchase_order_id").notNull().unique(),
  purchaseOrderNumber: text("purchase_order_number"),
  supplierId: integer("supplier_id"),
  
  // Dates
  createdDate: timestamp("created_date"),
  modifiedDate: timestamp("modified_date"),
  sentDate: timestamp("sent_date"),
  completedDate: timestamp("completed_date"),
  cancelledDate: timestamp("cancelled_date"),
  
  // Status
  purchaseOrderStatus: text("purchase_order_status"), // 'Approved', 'Partial', 'Closed', 'Unapproved'
  purchaseOrderType: text("purchase_order_type"), // 'PurchaseOrder', 'TransferIn', 'TransferOut', 'ReturnForCredit'
  isCancelled: boolean("is_cancelled").default(false),
  
  // Financial
  completedValue: numeric("completed_value"),
  
  // Other
  returnApprovalNumber: text("return_approval_number"),
  gatewayId: integer("gateway_id"),
  
  syncedAt: timestamp("synced_at").defaultNow().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull()
});

// CloudTalk Integration Tables

// CloudTalk contacts mapping (links customer data to CloudTalk contact IDs)
export const cloudtalkContacts = pgTable("cloudtalk_contacts", {
  id: serial("id").primaryKey(),
  cloudtalkContactId: text("cloudtalk_contact_id").notNull().unique(),
  
  // Customer identification
  customerEmail: text("customer_email"),
  customerPhone: text("customer_phone").notNull(),
  customerName: text("customer_name").notNull(),
  customerCompany: text("customer_company"),
  
  // Latest order information (cached for quick display in CloudTalk)
  latestOrderNumber: text("latest_order_number"),
  latestOrderDate: timestamp("latest_order_date"),
  latestOrderTotal: numeric("latest_order_total"),
  totalOrders: integer("total_orders").default(0),
  
  // Sync metadata
  lastSyncedAt: timestamp("last_synced_at").defaultNow().notNull(),
  syncStatus: text("sync_status").default("synced"), // 'synced', 'pending', 'error'
  syncError: text("sync_error"),
  
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull()
}, (table) => ({
  phoneIdx: index("cloudtalk_contacts_phone_idx").on(table.customerPhone),
  emailIdx: index("cloudtalk_contacts_email_idx").on(table.customerEmail)
}));

// CloudTalk interactions log (calls and SMS linked to orders)
export const cloudtalkInteractions = pgTable("cloudtalk_interactions", {
  id: serial("id").primaryKey(),
  
  // CloudTalk reference
  cloudtalkCallId: text("cloudtalk_call_id"), // For calls
  cloudtalkMessageId: text("cloudtalk_message_id"), // For SMS
  cloudtalkContactId: text("cloudtalk_contact_id"),
  
  // Interaction details
  interactionType: text("interaction_type").notNull(), // 'call', 'sms'
  direction: text("direction").notNull(), // 'inbound', 'outbound'
  phoneNumber: text("phone_number").notNull(),
  
  // Call-specific fields
  duration: integer("duration"), // in seconds
  status: text("status"), // 'completed', 'missed', 'busy', 'no-answer', etc.
  recordingUrl: text("recording_url"),
  
  // SMS-specific fields
  messageContent: text("message_content"),
  
  // Agent information
  agentId: text("agent_id"),
  agentName: text("agent_name"),
  agentEmail: text("agent_email"),
  
  // Order association
  bigcommerceOrderId: text("bigcommerce_order_id"),
  orderNumber: text("order_number"),
  
  // Notes and tags
  notes: text("notes"),
  tags: text("tags").array(),
  
  // Timestamps
  startedAt: timestamp("started_at"),
  endedAt: timestamp("ended_at"),
  createdAt: timestamp("created_at").defaultNow().notNull()
}, (table) => ({
  orderIdIdx: index("cloudtalk_interactions_order_id_idx").on(table.bigcommerceOrderId),
  phoneIdx: index("cloudtalk_interactions_phone_idx").on(table.phoneNumber),
  typeIdx: index("cloudtalk_interactions_type_idx").on(table.interactionType),
  createdAtIdx: index("cloudtalk_interactions_created_at_idx").on(table.createdAt)
}));

// CloudTalk settings (API credentials and configuration)
export const cloudtalkSettings = pgTable("cloudtalk_settings", {
  id: serial("id").primaryKey(),
  key: text("key").notNull().unique(),
  value: jsonb("value"),
  description: text("description"),
  updatedAt: timestamp("updated_at").defaultNow().notNull()
});

// Add Fred types
export type FredSyncSettings = typeof fredSyncSettings.$inferSelect;
export type FredSyncStatus = typeof fredSyncStatus.$inferSelect;
export type FredItem = typeof fredItems.$inferSelect;
export type FredSupplier = typeof fredSuppliers.$inferSelect;
export type FredStockLevel = typeof fredStockLevels.$inferSelect;
export type FredInvoiceReceived = typeof fredInvoicesReceived.$inferSelect;
export type FredDepartment = typeof fredDepartments.$inferSelect;
export type FredCategory = typeof fredCategories.$inferSelect;
export type FredRebate = typeof fredRebates.$inferSelect;
export type FredSkuMapping = typeof fredSkuMappings.$inferSelect;
export type FredOrderSyncLog = typeof fredOrderSyncLogs.$inferSelect;
export type FredManualReviewQueue = typeof fredManualReviewQueue.$inferSelect;
export type FredPurchaseOrder = typeof fredPurchaseOrders.$inferSelect;

// Insert schemas
export const insertFredSyncSettingsSchema = createInsertSchema(fredSyncSettings).omit({
  id: true,
  createdAt: true,
  updatedAt: true
});
export type InsertFredSyncSettings = z.infer<typeof insertFredSyncSettingsSchema>;

export const insertFredSkuMappingSchema = createInsertSchema(fredSkuMappings).omit({
  id: true,
  createdAt: true,
  updatedAt: true
});
export type InsertFredSkuMapping = z.infer<typeof insertFredSkuMappingSchema>;

export const insertFredOrderSyncLogSchema = createInsertSchema(fredOrderSyncLogs).omit({
  id: true,
  createdAt: true,
  updatedAt: true
});
export type InsertFredOrderSyncLog = z.infer<typeof insertFredOrderSyncLogSchema>;

export const insertFredManualReviewQueueSchema = createInsertSchema(fredManualReviewQueue).omit({
  id: true,
  createdAt: true,
  updatedAt: true
});
export type InsertFredManualReviewQueue = z.infer<typeof insertFredManualReviewQueueSchema>;

// CloudTalk types
export type CloudTalkContact = typeof cloudtalkContacts.$inferSelect;
export type CloudTalkInteraction = typeof cloudtalkInteractions.$inferSelect;
export type CloudTalkSettings = typeof cloudtalkSettings.$inferSelect;

// CloudTalk insert schemas
export const insertCloudTalkContactSchema = createInsertSchema(cloudtalkContacts).omit({
  id: true,
  createdAt: true,
  updatedAt: true
});
export type InsertCloudTalkContact = z.infer<typeof insertCloudTalkContactSchema>;

export const insertCloudTalkInteractionSchema = createInsertSchema(cloudtalkInteractions).omit({
  id: true,
  createdAt: true
});
export type InsertCloudTalkInteraction = z.infer<typeof insertCloudTalkInteractionSchema>;

export const insertCloudTalkSettingsSchema = createInsertSchema(cloudtalkSettings).omit({
  id: true,
  updatedAt: true
});
export type InsertCloudTalkSettings = z.infer<typeof insertCloudTalkSettingsSchema>;

// FRED POS Reconciliation Tables
export const fredReconciliationRuns = pgTable("fred_reconciliation_runs", {
  id: serial("id").primaryKey(),
  runDate: timestamp("run_date").defaultNow().notNull(),
  dateRangeStart: timestamp("date_range_start").notNull(),
  dateRangeEnd: timestamp("date_range_end").notNull(),
  csvFileName: text("csv_file_name"),
  totalOrdersInBigCommerce: integer("total_orders_in_bigcommerce").notNull(),
  totalOrdersInCsv: integer("total_orders_in_csv").notNull(),
  matchedCount: integer("matched_count").notNull(),
  mismatchedCount: integer("mismatched_count").notNull(),
  missingInCsvCount: integer("missing_in_csv_count").notNull(),
  missingInBigCommerceCount: integer("missing_in_bigcommerce_count").notNull(),
  performedBy: text("performed_by"),
  status: text("status").notNull().default("completed"), // completed, in_progress, failed
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull()
});

export const fredReconciliationResults = pgTable("fred_reconciliation_results", {
  id: serial("id").primaryKey(),
  runId: integer("run_id").notNull().references(() => fredReconciliationRuns.id),
  bigcommerceOrderId: text("bigcommerce_order_id").notNull(),
  // Line-level fields (NEW: for SKU matching)
  sku: text("sku"),
  productName: text("product_name"),
  bcQuantity: integer("bc_quantity"),
  csvQuantity: integer("csv_quantity"),
  bcPriceIncTax: numeric("bc_price_inc_tax"),
  // Legacy order-level fields (kept for backward compatibility)
  orderTotal: numeric("order_total"),
  shippingCost: numeric("shipping_cost"),
  csvExtRetail: numeric("csv_ext_retail"),
  discrepancyType: text("discrepancy_type").notNull(), // missing_in_csv, missing_in_bigcommerce, total_mismatch, matched
  discrepancyAmount: numeric("discrepancy_amount"),
  orderDetails: jsonb("order_details").$type<{
    items: Array<{
      sku: string;
      name: string;
      quantity: number;
      priceExTax: number;
      priceIncTax: number;
    }>;
    customerName?: string;
    customerEmail?: string;
    orderStatus?: string;
    orderStatusId?: number;
    csvTransactionDate?: string;
    dateCreated?: string;
  }>(),
  flaggedForReview: boolean("flagged_for_review").default(false).notNull(),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull()
});

// Insert schemas for FRED reconciliation
export const insertFredReconciliationRunSchema = createInsertSchema(fredReconciliationRuns).omit({
  id: true,
  createdAt: true
});
export type InsertFredReconciliationRun = z.infer<typeof insertFredReconciliationRunSchema>;

export const insertFredReconciliationResultSchema = createInsertSchema(fredReconciliationResults).omit({
  id: true,
  createdAt: true
});
export type InsertFredReconciliationResult = z.infer<typeof insertFredReconciliationResultSchema>;

// Select types
export type FredReconciliationRun = typeof fredReconciliationRuns.$inferSelect;
export type FredReconciliationResult = typeof fredReconciliationResults.$inferSelect;

// Click & Collect Tables
export const clickCollectOrders = pgTable("click_collect_orders", {
  id: serial("id").primaryKey(),
  bigcommerceOrderId: text("bigcommerce_order_id").notNull().unique(),
  orderNumber: text("order_number").notNull(),
  customerName: text("customer_name").notNull(),
  customerEmail: text("customer_email"),
  customerPhone: text("customer_phone"),
  shippingMethod: text("shipping_method").notNull(),
  status: text("status").notNull().default("order_confirmed"), // order_confirmed, delayed, ready_for_collection, overdue, refunded, cancelled, shipped, collected
  isDownstairs: boolean("is_downstairs").default(false),
  collectorName: text("collector_name"), // Person who collected (may differ from customer)
  collectorIdVerified: boolean("collector_id_verified").default(false),
  collectorEmployeeInitials: text("collector_employee_initials"),
  collectedAt: timestamp("collected_at"),
  readyForCollectionAt: timestamp("ready_for_collection_at"),
  lastReminderSentAt: timestamp("last_reminder_sent_at"),
  remindersSent: integer("reminders_sent").default(0),
  sentTemplateIds: integer("sent_template_ids").array().default([]), // Track which template IDs have been sent to prevent duplicates
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull()
}, (table) => ({
  statusIdx: index("click_collect_orders_status_idx").on(table.status),
  createdAtIdx: index("click_collect_orders_created_at_idx").on(table.createdAt),
}));

export const clickCollectActivities = pgTable("click_collect_activities", {
  id: serial("id").primaryKey(),
  orderId: integer("order_id").notNull().references(() => clickCollectOrders.id),
  action: text("action").notNull(), // status_change, sms_sent, note_added, collection_completed, etc.
  performedBy: integer("performed_by").references(() => authorizedUsers.id),
  performedByEmail: text("performed_by_email"),
  details: jsonb("details").$type<{
    previousStatus?: string;
    newStatus?: string;
    smsTemplate?: string;
    smsContent?: string;
    noteContent?: string;
    collectorName?: string;
    staffInitials?: string;
    signatureId?: number;
    isThirdParty?: boolean;
    bulk?: boolean;
    collectorDetails?: string;
  }>(),
  timestamp: timestamp("timestamp").defaultNow().notNull()
}, (table) => ({
  orderIdIdx: index("click_collect_activities_order_id_idx").on(table.orderId),
}));

export const clickCollectSmsTemplates = pgTable("click_collect_sms_templates", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  triggerDay: integer("trigger_day").notNull().default(0), // Legacy field - kept for backward compatibility
  triggerStatus: text("trigger_status").notNull().default("ready_for_collection"), // ready_for_collection, collected, overdue
  delayAmount: integer("delay_amount").notNull().default(0), // Amount of delay (e.g., 5 for 5 days, 2 for 2 hours)
  delayUnit: text("delay_unit").notNull().default("days"), // minutes, hours, days
  content: text("content").notNull(), // Template with variables like {{customerName}}, {{orderNumber}}
  isActive: boolean("is_active").default(true),
  createdBy: integer("created_by").references(() => authorizedUsers.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull()
});

export const clickCollectSmsLog = pgTable("click_collect_sms_log", {
  id: serial("id").primaryKey(),
  orderId: integer("order_id").notNull().references(() => clickCollectOrders.id),
  templateId: integer("template_id").references(() => clickCollectSmsTemplates.id),
  phoneNumber: text("phone_number").notNull(),
  message: text("message").notNull(),
  provider: text("provider").notNull(), // cloudtalk or sendgrid
  status: text("status").notNull().default("pending"), // pending, sent, delivered, failed
  providerResponse: jsonb("provider_response"),
  sentBy: integer("sent_by").references(() => authorizedUsers.id),
  sentAt: timestamp("sent_at").defaultNow().notNull(),
  deliveredAt: timestamp("delivered_at"),
  failedAt: timestamp("failed_at"),
  errorMessage: text("error_message")
}, (table) => ({
  orderIdIdx: index("click_collect_sms_log_order_id_idx").on(table.orderId),
  statusIdx: index("click_collect_sms_log_status_idx").on(table.status),
}));

export const clickCollectSignatures = pgTable("click_collect_signatures", {
  id: serial("id").primaryKey(),
  orderId: integer("order_id").notNull().references(() => clickCollectOrders.id),
  signature: text("signature").notNull(), // Base64 encoded signature image
  signedBy: text("signed_by").notNull(), // Name of person who signed
  signedAt: timestamp("signed_at").defaultNow().notNull(),
  declaration: text("declaration"), // The declaration text shown when signing
  ipAddress: text("ip_address"),
  userAgent: text("user_agent")
});

// Click & Collect Insert Schemas
export const insertClickCollectOrderSchema = createInsertSchema(clickCollectOrders).omit({
  id: true,
  createdAt: true,
  updatedAt: true
});
export type InsertClickCollectOrder = z.infer<typeof insertClickCollectOrderSchema>;

export const insertClickCollectActivitySchema = createInsertSchema(clickCollectActivities).omit({
  id: true,
  timestamp: true
});
export type InsertClickCollectActivity = z.infer<typeof insertClickCollectActivitySchema>;

export const insertClickCollectSmsTemplateSchema = createInsertSchema(clickCollectSmsTemplates).omit({
  id: true,
  createdAt: true,
  updatedAt: true
});
export type InsertClickCollectSmsTemplate = z.infer<typeof insertClickCollectSmsTemplateSchema>;

export const insertClickCollectSmsLogSchema = createInsertSchema(clickCollectSmsLog).omit({
  id: true,
  sentAt: true
});
export type InsertClickCollectSmsLog = z.infer<typeof insertClickCollectSmsLogSchema>;

export const insertClickCollectSignatureSchema = createInsertSchema(clickCollectSignatures).omit({
  id: true,
  signedAt: true
});
export type InsertClickCollectSignature = z.infer<typeof insertClickCollectSignatureSchema>;

// Click & Collect Select Types  
export type ClickCollectOrder = typeof clickCollectOrders.$inferSelect;
export type ClickCollectActivity = typeof clickCollectActivities.$inferSelect;
export type ClickCollectSmsTemplate = typeof clickCollectSmsTemplates.$inferSelect;
export type ClickCollectSmsLog = typeof clickCollectSmsLog.$inferSelect;
export type ClickCollectSignature = typeof clickCollectSignatures.$inferSelect;

// Click & Collect Automation Rules
export const clickCollectAutomationRules = pgTable("click_collect_automation_rules", {
  id: serial("id").primaryKey(),
  ruleKey: text("rule_key").notNull().unique(),
  name: text("name").notNull(),
  description: text("description"),
  enabled: boolean("enabled").notNull().default(false),
  config: jsonb("config").$type<Record<string, any>>(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull()
});

export const insertClickCollectAutomationRuleSchema = createInsertSchema(clickCollectAutomationRules).omit({
  id: true,
  createdAt: true,
  updatedAt: true
});
export type InsertClickCollectAutomationRule = z.infer<typeof insertClickCollectAutomationRuleSchema>;
export type ClickCollectAutomationRule = typeof clickCollectAutomationRules.$inferSelect;

// Order Status Change Audit Log
export const orderStatusChanges = pgTable("order_status_changes", {
  id: serial("id").primaryKey(),
  orderId: text("order_id").notNull(),
  previousStatus: text("previous_status"),
  newStatus: text("new_status").notNull(),
  source: text("source").notNull(), // 'webhook', 'background_sync', 'manual', 'api'
  metadata: jsonb("metadata").$type<{
    webhookEventId?: number;
    userId?: string;
    userName?: string;
    bigcommerceModifiedAt?: string;
    syncVersion?: number;
    notes?: string;
  }>(),
  createdAt: timestamp("created_at").defaultNow().notNull()
}, (table) => ({
  orderIdIdx: index("order_status_changes_order_id_idx").on(table.orderId),
  createdAtIdx: index("order_status_changes_created_at_idx").on(table.createdAt),
  sourceIdx: index("order_status_changes_source_idx").on(table.source)
}));

export const insertOrderStatusChangeSchema = createInsertSchema(orderStatusChanges).omit({
  id: true,
  createdAt: true
});
export type InsertOrderStatusChange = z.infer<typeof insertOrderStatusChangeSchema>;
export type OrderStatusChange = typeof orderStatusChanges.$inferSelect;

// Status Update Rules - Automated order status management
export const statusUpdateRules = pgTable("status_update_rules", {
  id: serial("id").primaryKey(),
  ruleKey: text("rule_key").notNull().unique(),
  name: text("name").notNull(),
  description: text("description"),
  enabled: boolean("enabled").notNull().default(false),
  triggerType: text("trigger_type").notNull().default("scheduled"), // 'scheduled', 'webhook', 'both'
  sourceStatus: text("source_status").notNull(), // BigCommerce status to match (e.g. "Order Confirmed")
  targetStatus: text("target_status").notNull(), // BigCommerce status to set (e.g. "Pending Dispatch")
  conditions: jsonb("conditions").$type<{
    shippingMethodContains?: string;
    shippingMethodNotContains?: string;
    paymentMethod?: string;
    orderDaysFilter?: string[]; // Days of week order was placed (AEST): ["Monday","Tuesday",...]
    businessDayDelay?: number; // Number of business days to wait
    triggerTimeHour?: number; // Hour of day to trigger (AEST, 24h format, e.g. 17 = 5pm)
    excludeStatuses?: string[]; // If order has reached any of these, skip
    excludePreviousStatuses?: string[]; // If order previously had any of these, skip
  }>().notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull()
});

export const insertStatusUpdateRuleSchema = createInsertSchema(statusUpdateRules).omit({
  id: true,
  createdAt: true,
  updatedAt: true
});
export type InsertStatusUpdateRule = z.infer<typeof insertStatusUpdateRuleSchema>;
export type StatusUpdateRule = typeof statusUpdateRules.$inferSelect;

// Status Update Rule Execution Logs
export const statusUpdateRuleLogs = pgTable("status_update_rule_logs", {
  id: serial("id").primaryKey(),
  ruleId: integer("rule_id").notNull().references(() => statusUpdateRules.id),
  ruleKey: text("rule_key").notNull(),
  orderId: text("order_id").notNull(),
  previousStatus: text("previous_status"),
  newStatus: text("new_status").notNull(),
  success: boolean("success").notNull().default(true),
  errorMessage: text("error_message"),
  details: jsonb("details").$type<{
    shippingMethod?: string;
    paymentMethod?: string;
    orderCreatedAt?: string;
    triggerReason?: string;
    businessDayCalculation?: string;
    skippedReason?: string;
  }>(),
  executedAt: timestamp("executed_at").defaultNow().notNull()
}, (table) => ({
  ruleIdIdx: index("status_update_rule_logs_rule_id_idx").on(table.ruleId),
  orderIdIdx: index("status_update_rule_logs_order_id_idx").on(table.orderId),
  executedAtIdx: index("status_update_rule_logs_executed_at_idx").on(table.executedAt)
}));

export const insertStatusUpdateRuleLogSchema = createInsertSchema(statusUpdateRuleLogs).omit({
  id: true,
  executedAt: true
});
export type InsertStatusUpdateRuleLog = z.infer<typeof insertStatusUpdateRuleLogSchema>;
export type StatusUpdateRuleLog = typeof statusUpdateRuleLogs.$inferSelect;

// Generic app-level key-value config store
export const appConfig = pgTable("app_config", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});
