import { 
  orders, 
  fulfillmentLogs, 
  users,
  type Order, 
  type InsertOrder, 
  type FulfillmentLog, 
  type InsertFulfillmentLog,
  type User,
  type UpsertUser,
} from "@shared/schema";
import { db } from "./db";
import { eq, desc, or, ilike } from "drizzle-orm";

export interface IStorage {
  // User operations (required for Replit Auth)
  getUser(id: string): Promise<User | undefined>;
  upsertUser(user: UpsertUser): Promise<User>;
  
  // Order operations
  getOrder(id: number): Promise<Order | undefined>;
  getOrderByBigCommerceId(bigcommerceOrderId: string): Promise<Order | undefined>;
  getAllOrders(): Promise<Order[]>;
  createOrder(order: InsertOrder): Promise<Order>;
  
  // Fulfillment log operations
  getFulfillmentLog(id: number): Promise<FulfillmentLog | undefined>;
  getFulfillmentLogs(): Promise<FulfillmentLog[]>;
  getFulfillmentLogsByOrderId(orderId: string): Promise<FulfillmentLog[]>;
  createFulfillmentLog(log: InsertFulfillmentLog): Promise<FulfillmentLog>;
  searchFulfillmentLogs(query: string): Promise<FulfillmentLog[]>;
}

export class DatabaseStorage implements IStorage {
  // User operations (required for Replit Auth)
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async upsertUser(userData: UpsertUser): Promise<User> {
    const [user] = await db
      .insert(users)
      .values(userData)
      .onConflictDoUpdate({
        target: users.id,
        set: {
          ...userData,
          updatedAt: new Date(),
        },
      })
      .returning();
    return user;
  }

  // Order operations
  async getOrder(id: number): Promise<Order | undefined> {
    const [order] = await db.select().from(orders).where(eq(orders.id, id));
    return order || undefined;
  }

  async getOrderByBigCommerceId(bigcommerceOrderId: string): Promise<Order | undefined> {
    const [order] = await db.select().from(orders).where(eq(orders.bigcommerceOrderId, bigcommerceOrderId));
    return order || undefined;
  }

  async getAllOrders(): Promise<Order[]> {
    return await db.select().from(orders).orderBy(desc(orders.createdAt));
  }

  async createOrder(insertOrder: InsertOrder): Promise<Order> {
    const [order] = await db
      .insert(orders)
      .values(insertOrder as any)
      .returning();
    return order;
  }

  async getFulfillmentLog(id: number): Promise<FulfillmentLog | undefined> {
    const [log] = await db.select().from(fulfillmentLogs).where(eq(fulfillmentLogs.id, id));
    return log || undefined;
  }

  async getFulfillmentLogs(): Promise<FulfillmentLog[]> {
    return await db.select().from(fulfillmentLogs).orderBy(desc(fulfillmentLogs.timestamp));
  }

  async getFulfillmentLogsByOrderId(orderId: string): Promise<FulfillmentLog[]> {
    return await db
      .select()
      .from(fulfillmentLogs)
      .where(eq(fulfillmentLogs.orderId, orderId))
      .orderBy(desc(fulfillmentLogs.timestamp));
  }

  async createFulfillmentLog(insertLog: InsertFulfillmentLog): Promise<FulfillmentLog> {
    const [log] = await db
      .insert(fulfillmentLogs)
      .values(insertLog as any)
      .returning();
    return log;
  }

  async searchFulfillmentLogs(query: string): Promise<FulfillmentLog[]> {
    return await db
      .select()
      .from(fulfillmentLogs)
      .where(
        or(
          ilike(fulfillmentLogs.orderId, `%${query}%`),
          ilike(fulfillmentLogs.completedBy, `%${query}%`)
        )
      )
      .orderBy(desc(fulfillmentLogs.timestamp));
  }
}

export const storage = new DatabaseStorage();
