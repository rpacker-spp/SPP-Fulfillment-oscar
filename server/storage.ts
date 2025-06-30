import { orders, fulfillmentLogs, type Order, type InsertOrder, type FulfillmentLog, type InsertFulfillmentLog } from "@shared/schema";

export interface IStorage {
  // Order operations
  getOrder(id: number): Promise<Order | undefined>;
  getOrderByBigCommerceId(bigcommerceOrderId: string): Promise<Order | undefined>;
  createOrder(order: InsertOrder): Promise<Order>;
  
  // Fulfillment log operations
  getFulfillmentLog(id: number): Promise<FulfillmentLog | undefined>;
  getFulfillmentLogs(): Promise<FulfillmentLog[]>;
  getFulfillmentLogsByOrderId(orderId: string): Promise<FulfillmentLog[]>;
  createFulfillmentLog(log: InsertFulfillmentLog): Promise<FulfillmentLog>;
  searchFulfillmentLogs(query: string): Promise<FulfillmentLog[]>;
}

export class MemStorage implements IStorage {
  private orders: Map<number, Order>;
  private fulfillmentLogs: Map<number, FulfillmentLog>;
  private currentOrderId: number;
  private currentLogId: number;

  constructor() {
    this.orders = new Map();
    this.fulfillmentLogs = new Map();
    this.currentOrderId = 1;
    this.currentLogId = 1;
  }

  async getOrder(id: number): Promise<Order | undefined> {
    return this.orders.get(id);
  }

  async getOrderByBigCommerceId(bigcommerceOrderId: string): Promise<Order | undefined> {
    return Array.from(this.orders.values()).find(
      (order) => order.bigcommerceOrderId === bigcommerceOrderId,
    );
  }

  async createOrder(insertOrder: InsertOrder): Promise<Order> {
    const id = this.currentOrderId++;
    const order: Order = { 
      id,
      bigcommerceOrderId: insertOrder.bigcommerceOrderId,
      customerName: insertOrder.customerName,
      customerEmail: insertOrder.customerEmail || null,
      items: insertOrder.items as any[],
      createdAt: new Date()
    };
    this.orders.set(id, order);
    return order;
  }

  async getFulfillmentLog(id: number): Promise<FulfillmentLog | undefined> {
    return this.fulfillmentLogs.get(id);
  }

  async getFulfillmentLogs(): Promise<FulfillmentLog[]> {
    return Array.from(this.fulfillmentLogs.values()).sort(
      (a, b) => b.timestamp.getTime() - a.timestamp.getTime()
    );
  }

  async getFulfillmentLogsByOrderId(orderId: string): Promise<FulfillmentLog[]> {
    return Array.from(this.fulfillmentLogs.values())
      .filter((log) => log.orderId === orderId)
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
  }

  async createFulfillmentLog(insertLog: InsertFulfillmentLog): Promise<FulfillmentLog> {
    const id = this.currentLogId++;
    const log: FulfillmentLog = { 
      id,
      orderId: insertLog.orderId,
      items: insertLog.items as any[],
      status: insertLog.status,
      completedBy: insertLog.completedBy || null,
      timestamp: new Date()
    };
    this.fulfillmentLogs.set(id, log);
    return log;
  }

  async searchFulfillmentLogs(query: string): Promise<FulfillmentLog[]> {
    const lowerQuery = query.toLowerCase();
    return Array.from(this.fulfillmentLogs.values())
      .filter((log) => 
        log.orderId.toLowerCase().includes(lowerQuery) ||
        (log.completedBy && log.completedBy.toLowerCase().includes(lowerQuery))
      )
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
  }
}

export const storage = new MemStorage();
