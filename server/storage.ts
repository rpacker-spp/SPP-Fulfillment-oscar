import { 
  orders, 
  fulfillmentLogs, 
  users,
  pickLists,
  pickListItems,
  type Order, 
  type InsertOrder, 
  type FulfillmentLog, 
  type InsertFulfillmentLog,
  type User,
  type UpsertUser,
  type PickList,
  type InsertPickList,
  type PickListItemDB,
  type InsertPickListItem,
  type AuthorizedUser,
  type InsertAuthorizedUser,
  authorizedUsers,
} from "@shared/schema";
import { db } from "./db";
import { eq, desc, or, ilike } from "drizzle-orm";

export interface IStorage {
  // User operations (required for Replit Auth)
  getUser(id: string): Promise<User | undefined>;
  upsertUser(user: UpsertUser): Promise<User>;
  updateUser(id: string, updates: Partial<UpsertUser>): Promise<User>;
  
  // Authorized user operations
  getAuthorizedUsers(): Promise<AuthorizedUser[]>;
  getAuthorizedUserByEmail(email: string): Promise<AuthorizedUser | undefined>;
  addAuthorizedUser(user: InsertAuthorizedUser): Promise<AuthorizedUser>;
  updateAuthorizedUser(id: number, updates: Partial<InsertAuthorizedUser>): Promise<AuthorizedUser>;
  deleteAuthorizedUser(id: number): Promise<void>;
  isEmailAuthorized(email: string): Promise<boolean>;
  setPasswordResetToken(email: string, token: string, expiresAt: Date): Promise<void>;
  verifyPasswordResetToken(token: string): Promise<AuthorizedUser | null>;
  updatePassword(email: string, hashedPassword: string): Promise<void>;
  clearPasswordResetToken(email: string): Promise<void>;
  
  // Order operations
  getOrder(id: number): Promise<Order | undefined>;
  getOrderByBigCommerceId(bigcommerceOrderId: string): Promise<Order | undefined>;
  getAllOrders(): Promise<Order[]>;
  createOrder(order: InsertOrder): Promise<Order>;
  updateOrderCommunicationStatus(bigcommerceOrderId: string, status: string): Promise<Order>;
  
  // Fulfillment log operations
  getFulfillmentLog(id: number): Promise<FulfillmentLog | undefined>;
  getFulfillmentLogs(): Promise<FulfillmentLog[]>;
  getFulfillmentLogsByOrderId(orderId: string): Promise<FulfillmentLog[]>;
  createFulfillmentLog(log: InsertFulfillmentLog): Promise<FulfillmentLog>;
  deleteFulfillmentLog(id: number): Promise<void>;
  searchFulfillmentLogs(query: string): Promise<FulfillmentLog[]>;
  searchOrdersBySku(sku: string): Promise<string[]>;
  updateFulfillmentLogNotes(id: number, notes: string): Promise<FulfillmentLog>;
  
  // Pick list operations
  getPickList(id: number): Promise<PickList | undefined>;
  getPickLists(): Promise<PickList[]>;
  getPickListsByUser(userId: string): Promise<PickList[]>;
  createPickList(pickList: InsertPickList): Promise<PickList>;
  updatePickList(id: number, updates: Partial<InsertPickList>): Promise<PickList>;
  deletePickList(id: number): Promise<void>;
  
  // Pick list item operations
  getPickListItems(pickListId: number): Promise<PickListItemDB[]>;
  addPickListItem(item: InsertPickListItem): Promise<PickListItemDB>;
  updatePickListItem(id: number, updates: Partial<InsertPickListItem>): Promise<PickListItemDB>;
  deletePickListItem(id: number): Promise<void>;
}

export class DatabaseStorage implements IStorage {
  // User operations (required for Replit Auth)
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async upsertUser(userData: UpsertUser): Promise<User> {
    // First check if user exists by email
    if (userData.email) {
      const existingUser = await db.select().from(users).where(eq(users.email, userData.email)).limit(1);
      if (existingUser.length > 0) {
        // Update existing user
        const [updatedUser] = await db
          .update(users)
          .set({
            ...userData,
            updatedAt: new Date(),
          })
          .where(eq(users.email, userData.email))
          .returning();
        return updatedUser;
      }
    }

    // Check if user exists by id
    if (userData.id) {
      const existingUser = await db.select().from(users).where(eq(users.id, userData.id)).limit(1);
      if (existingUser.length > 0) {
        // Update existing user
        const [updatedUser] = await db
          .update(users)
          .set({
            ...userData,
            updatedAt: new Date(),
          })
          .where(eq(users.id, userData.id))
          .returning();
        return updatedUser;
      }
    }

    // Create new user
    const [user] = await db
      .insert(users)
      .values(userData)
      .returning();
    return user;
  }

  async updateUser(id: string, updates: Partial<UpsertUser>): Promise<User> {
    const [user] = await db
      .update(users)
      .set({
        ...updates,
        updatedAt: new Date(),
      })
      .where(eq(users.id, id))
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

  async updateOrderCommunicationStatus(bigcommerceOrderId: string, status: string): Promise<Order> {
    const [order] = await db
      .update(orders)
      .set({ communicationStatus: status })
      .where(eq(orders.bigcommerceOrderId, bigcommerceOrderId))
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

  async deleteFulfillmentLog(id: number): Promise<void> {
    await db.delete(fulfillmentLogs).where(eq(fulfillmentLogs.id, id));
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

  async searchOrdersBySku(sku: string): Promise<string[]> {
    // Search through all orders and their items to find orders containing the specified SKU
    const orders = await this.getAllOrders();
    const matchingOrderIds: string[] = [];
    
    for (const order of orders) {
      if (order.items && Array.isArray(order.items)) {
        // Check if any item in the order matches the SKU
        const hasMatchingSku = order.items.some((item: any) => 
          item.sku && item.sku.toLowerCase() === sku.toLowerCase()
        );
        
        if (hasMatchingSku) {
          matchingOrderIds.push(order.bigcommerceOrderId);
        }
      }
    }
    
    return matchingOrderIds;
  }

  async updateFulfillmentLogNotes(id: number, notes: string): Promise<FulfillmentLog> {
    const [log] = await db
      .update(fulfillmentLogs)
      .set({ notes })
      .where(eq(fulfillmentLogs.id, id))
      .returning();
    return log;
  }

  // Pick list operations
  async getPickList(id: number): Promise<PickList | undefined> {
    const result = await db
      .select()
      .from(pickLists)
      .where(eq(pickLists.id, id))
      .limit(1);
    return result[0];
  }

  async getPickLists(): Promise<PickList[]> {
    return await db
      .select()
      .from(pickLists)
      .orderBy(desc(pickLists.createdAt));
  }

  async getPickListsByUser(userId: string): Promise<PickList[]> {
    return await db
      .select()
      .from(pickLists)
      .where(eq(pickLists.createdBy, userId))
      .orderBy(desc(pickLists.createdAt));
  }

  async createPickList(pickListData: InsertPickList): Promise<PickList> {
    const [pickList] = await db
      .insert(pickLists)
      .values(pickListData)
      .returning();
    return pickList;
  }

  async updatePickList(id: number, updates: Partial<InsertPickList>): Promise<PickList> {
    const [pickList] = await db
      .update(pickLists)
      .set(updates)
      .where(eq(pickLists.id, id))
      .returning();
    return pickList;
  }

  async deletePickList(id: number): Promise<void> {
    await db.delete(pickLists).where(eq(pickLists.id, id));
  }

  // Pick list item operations
  async getPickListItems(pickListId: number): Promise<PickListItemDB[]> {
    return await db
      .select()
      .from(pickListItems)
      .where(eq(pickListItems.pickListId, pickListId))
      .orderBy(pickListItems.sku);
  }

  async addPickListItem(itemData: InsertPickListItem): Promise<PickListItemDB> {
    const [item] = await db
      .insert(pickListItems)
      .values(itemData)
      .returning();
    return item;
  }

  async updatePickListItem(id: number, updates: Partial<InsertPickListItem>): Promise<PickListItemDB> {
    const [item] = await db
      .update(pickListItems)
      .set(updates)
      .where(eq(pickListItems.id, id))
      .returning();
    return item;
  }

  async deletePickListItem(id: number): Promise<void> {
    await db.delete(pickListItems).where(eq(pickListItems.id, id));
  }

  // Authorized user operations
  async getAuthorizedUsers(): Promise<AuthorizedUser[]> {
    return await db
      .select()
      .from(authorizedUsers)
      .orderBy(authorizedUsers.email);
  }

  async getAuthorizedUserByEmail(email: string): Promise<AuthorizedUser | undefined> {
    const [user] = await db
      .select()
      .from(authorizedUsers)
      .where(eq(authorizedUsers.email, email));
    return user;
  }

  async addAuthorizedUser(userData: InsertAuthorizedUser): Promise<AuthorizedUser> {
    const [user] = await db
      .insert(authorizedUsers)
      .values(userData)
      .returning();
    return user;
  }

  async updateAuthorizedUser(id: number, updates: Partial<InsertAuthorizedUser>): Promise<AuthorizedUser> {
    const [user] = await db
      .update(authorizedUsers)
      .set(updates)
      .where(eq(authorizedUsers.id, id))
      .returning();
    return user;
  }

  async deleteAuthorizedUser(id: number): Promise<void> {
    await db.delete(authorizedUsers).where(eq(authorizedUsers.id, id));
  }

  async isEmailAuthorized(email: string): Promise<boolean> {
    const [user] = await db
      .select()
      .from(authorizedUsers)
      .where(eq(authorizedUsers.email, email));
    return user ? user.isActive === 'true' : false;
  }

  async setPasswordResetToken(email: string, token: string, expiresAt: Date): Promise<void> {
    await db
      .update(authorizedUsers)
      .set({
        passwordResetToken: token,
        passwordResetExpires: expiresAt,
      })
      .where(eq(authorizedUsers.email, email));
  }

  async verifyPasswordResetToken(token: string): Promise<AuthorizedUser | null> {
    const [user] = await db
      .select()
      .from(authorizedUsers)
      .where(eq(authorizedUsers.passwordResetToken, token));
    
    if (!user || !user.passwordResetExpires) {
      return null;
    }

    // Check if token is expired
    if (new Date() > user.passwordResetExpires) {
      // Clear expired token
      await this.clearPasswordResetToken(user.email);
      return null;
    }

    return user;
  }

  async updatePassword(email: string, hashedPassword: string): Promise<void> {
    await db
      .update(authorizedUsers)
      .set({
        hashedPassword,
        passwordResetToken: null,
        passwordResetExpires: null,
      })
      .where(eq(authorizedUsers.email, email));
  }

  async clearPasswordResetToken(email: string): Promise<void> {
    await db
      .update(authorizedUsers)
      .set({
        passwordResetToken: null,
        passwordResetExpires: null,
      })
      .where(eq(authorizedUsers.email, email));
  }
}

export const storage = new DatabaseStorage();
