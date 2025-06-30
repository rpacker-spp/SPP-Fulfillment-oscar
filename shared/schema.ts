import { pgTable, text, serial, integer, timestamp, json } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const orders = pgTable("orders", {
  id: serial("id").primaryKey(),
  bigcommerceOrderId: text("bigcommerce_order_id").notNull().unique(),
  customerName: text("customer_name").notNull(),
  customerEmail: text("customer_email"),
  items: json("items").$type<OrderItem[]>().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const fulfillmentLogs = pgTable("fulfillment_logs", {
  id: serial("id").primaryKey(),
  orderId: text("order_id").notNull(),
  timestamp: timestamp("timestamp").defaultNow().notNull(),
  items: json("items").$type<FulfillmentItem[]>().notNull(),
  status: text("status").notNull(), // 'fulfilled', 'partial', 'error'
  completedBy: text("completed_by"),
});

export const insertOrderSchema = createInsertSchema(orders).omit({
  id: true,
  createdAt: true,
});

export const insertFulfillmentLogSchema = createInsertSchema(fulfillmentLogs).omit({
  id: true,
  timestamp: true,
});

export type Order = typeof orders.$inferSelect;
export type InsertOrder = z.infer<typeof insertOrderSchema>;
export type FulfillmentLog = typeof fulfillmentLogs.$inferSelect;
export type InsertFulfillmentLog = z.infer<typeof insertFulfillmentLogSchema>;

export interface OrderItem {
  sku: string;
  name: string;
  quantity: number;
  productId?: string;
}

export interface FulfillmentItem {
  sku: string;
  expected: number;
  scanned: number;
  manual: number;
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
  billing_address: {
    first_name: string;
    last_name: string;
    email: string;
  };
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
