import { 
  orders, 
  fulfillmentLogs, 
  users,
  pickLists,
  pickListItems,
  b2bQuotes,
  b2bQuoteItems,
  b2bQuoteRules,
  apManifestChecked,
  bigcommerceShipments,
  apManifestItems,
  apManifestBatches,
  geat2goStatements,
  geat2goTransactions,
  geat2goUploads,
  geat2goCsvRows,
  geat2goUnmatchedOrders,
  bigcommerceOrdersCache,
  products,
  syncStatus,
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
  type BigcommerceShipment,
  type InsertBigcommerceShipment,
  type ApManifestItem,
  type InsertApManifestItem,
  type ApManifestBatch,
  type InsertApManifestBatch,
  type B2bQuote,
  type InsertB2bQuote,
  type B2bQuoteItem,
  type InsertB2bQuoteItem,
  type B2bQuoteRule,
  type InsertB2bQuoteRule,
  type Geat2goStatement,
  type InsertGeat2goStatement,
  type Geat2goTransaction,
  type InsertGeat2goTransaction,
  type BigcommerceOrdersCache,
  type InsertBigcommerceOrdersCache,
  type Product,
  type InsertProduct,
  type SyncStatus,
  type InsertSyncStatus,
  gscRedirects,
  type GscRedirect,
  type InsertGscRedirect,
  orderStatusBatches,
  type OrderStatusBatch,
  type InsertOrderStatusBatch,
  orderStatusItems,
  type OrderStatusItem,
  type InsertOrderStatusItem,
  authorizedUsers,
  invoices,
  type Invoice,
  type InsertInvoice,
  invoiceHistory,
  type InvoiceHistory,
  type InsertInvoiceHistory,
  invoiceSettings,
  type InvoiceSettings,
  type InsertInvoiceSettings,
  invoiceJobs,
  backupLogs,
  type BackupLog,
  type InsertBackupLog,
  webhookLogs,
  type WebhookLog,
  type InsertWebhookLog,
  webhookEvents,
  type WebhookEvent,
  type InsertWebhookEvent,
  pendingOrderProcessing,
  type PendingOrderProcessing,
  type InsertPendingOrderProcessing,
  b2bAutomationSettings,
  type B2bAutomationSettings,
  type InsertB2bAutomationSettings,
  b2bAutomationLog,
  type B2bAutomationLog,
  type InsertB2bAutomationLog,
  roles,
  type Role,
  type InsertRole,
  rolePermissions,
  type RolePermission,
  type InsertRolePermission,
  PERMISSIONS,
  type Permission,
  fredSyncSettings,
  type FredSyncSettings,
  type InsertFredSyncSettings,
  fredSyncStatus,
  type FredSyncStatus,
  fredItems,
  type FredItem,
  fredSuppliers,
  type FredSupplier,
  fredStockLevels,
  type FredStockLevel,
  fredInvoicesReceived,
  type FredInvoiceReceived,
  fredDepartments,
  type FredDepartment,
  fredCategories,
  type FredCategory,
  fredRebates,
  type FredRebate,
  fredItemBarcodes,
  type FredItemBarcode,
  fredSkuMappings,
  type FredSkuMapping,
  type InsertFredSkuMapping,
  fredOrderSyncLogs,
  type FredOrderSyncLog,
  type InsertFredOrderSyncLog,
  fredManualReviewQueue,
  type FredManualReviewQueue,
  type InsertFredManualReviewQueue,
  fredPurchaseOrders,
  type FredPurchaseOrder,
  cloudtalkContacts,
  type CloudTalkContact,
  type InsertCloudTalkContact,
  cloudtalkInteractions,
  type CloudTalkInteraction,
  type InsertCloudTalkInteraction,
  cloudtalkSettings,
  type CloudTalkSettings,
  type InsertCloudTalkSettings,
  fredReconciliationRuns,
  fredReconciliationResults,
  type FredReconciliationRun,
  type FredReconciliationResult,
  type InsertFredReconciliationRun,
  type InsertFredReconciliationResult,
  fredItemSeeds,
  type FredItemSeed,
  type InsertFredItemSeed,
  clickCollectOrders,
  type ClickCollectOrder,
  type InsertClickCollectOrder,
  clickCollectActivities,
  type ClickCollectActivity,
  type InsertClickCollectActivity,
  clickCollectSmsTemplates,
  type ClickCollectSmsTemplate,
  type InsertClickCollectSmsTemplate,
  clickCollectSmsLog,
  type ClickCollectSmsLog,
  type InsertClickCollectSmsLog,
  clickCollectSignatures,
  type ClickCollectSignature,
  type InsertClickCollectSignature,
  clickCollectAutomationRules,
  type ClickCollectAutomationRule,
  type InsertClickCollectAutomationRule,
  orderStatusChanges,
  type OrderStatusChange,
  type InsertOrderStatusChange,
  statusUpdateRules,
  type StatusUpdateRule,
  type InsertStatusUpdateRule,
  statusUpdateRuleLogs,
  type StatusUpdateRuleLog,
  type InsertStatusUpdateRuleLog,
  appConfig,
} from "@shared/schema";
import { db } from "./db";
import { eq, desc, or, ilike, sql, and, gte, lte, lt, inArray, ne, exists, isNotNull, isNull, not } from "drizzle-orm";
import type { FulfillmentItem, OrderItem } from "@shared/schema";

export interface SkuOrderDetail {
  orderId: string;
  logId: number;
  timestamp: Date;
  customerName: string;
  items: Array<{
    sku: string;
    name: string;
    expectedQty: number;
    fulfilledQty: number;
    remainingQty: number;
    progress: number;
    manualOrderFlag: string | null;
  }>;
  totalItems: number;
  completedItems: number;
}

export interface SkuSummaryRow {
  sku: string;
  productName: string;
  quantity: number;
  orderIds: string[];
  binPickingNumber: string | null;
  manualOrderFlag: 'needs-ordering' | 'ordered' | 'dropship' | 'mixed' | null;
  hasManualOrderFlag: boolean;
  flagCounts: {
    'needs-ordering': number;
    'ordered': number;
    'dropship': number;
    'none': number;
  };
  bcStatuses: string[];
}

export interface PartialOrderRow {
  id: number;
  orderId: string;
  status: string;
  timestamp: Date;
  items: FulfillmentItem[];
  notes: string | null;
  completedBy: string | null;
  orderData: {
    id: number;
    bigcommerceOrderId: string;
    customerName: string | null;
    orderStatus: string | null;
    createdAt: Date;
    updatedAt: Date | null;
    orderTotal: string | null;
    shippingMethod: string | null;
    communicationStatus: string | null;
    items: OrderItem[];
  };
}

export interface IStorage {
  // Backup operations (READ-ONLY for data protection)
  getAllOrders(): Promise<Order[]>;
  getAllInvoices(): Promise<Invoice[]>;
  getAllInvoiceHistory(): Promise<InvoiceHistory[]>;
  getAllInvoiceSettings(): Promise<InvoiceSettings[]>;
  getAllB2bQuotes(): Promise<B2bQuote[]>;
  getAllB2bQuoteItems(): Promise<B2bQuoteItem[]>;
  getAllProducts(): Promise<Product[]>;
  getAllPickLists(): Promise<PickList[]>;
  getAllPickListItems(): Promise<PickListItemDB[]>;
  getAllSyncStatus(): Promise<SyncStatus[]>;

  // Backup log operations
  createBackupLog(log: InsertBackupLog): Promise<BackupLog>;
  getBackupLogs(limit?: number): Promise<BackupLog[]>;

  // Webhook log operations
  createWebhookLog(log: InsertWebhookLog): Promise<WebhookLog>;
  getWebhookLogs(limit?: number): Promise<WebhookLog[]>;
  getWebhookLogsByOrderId(orderId: string): Promise<WebhookLog[]>;
  getWebhookLogsAfterDate(afterDate: Date, limit?: number): Promise<WebhookLog[]>;

  // Webhook event tracking operations
  createWebhookEvent(event: InsertWebhookEvent): Promise<WebhookEvent>;
  getWebhookEventsByOrderId(orderId: string): Promise<WebhookEvent[]>;
  getRecentWebhookEvents(orderId: string, seconds: number): Promise<WebhookEvent[]>;
  getWebhookEventByHash(webhookHash: string): Promise<WebhookEvent | undefined>;
  updateWebhookEventStatus(webhookHash: string, orderStatus: string): Promise<void>;
  updateWebhookEventInvoiceStatus(webhookHash: string, updates: { invoiceGenerated: boolean; invoiceId: number | null }): Promise<void>;
  hasExistingInvoiceForOrder(orderId: string): Promise<boolean>;
  
  // Invoice backfill operations
  getOrdersWithoutInvoices(startDate: Date, endDate: Date, limit?: number, offset?: number): Promise<Order[]>;
  countOrdersWithoutInvoices(startDate: Date, endDate: Date): Promise<number>;
  getOrdersByTimeRange(startDate: Date, endDate: Date): Promise<Order[]>;
  getIncompleteInvoices(limit?: number): Promise<Invoice[]>;
  getUnsentInvoices(limit?: number): Promise<Invoice[]>;

  // Pending order processing operations
  createPendingOrder(pendingOrder: InsertPendingOrderProcessing): Promise<PendingOrderProcessing>;
  getPendingOrderByOrderId(orderId: string): Promise<PendingOrderProcessing | undefined>;
  getPendingOrdersReadyForCheck(): Promise<PendingOrderProcessing[]>;
  updatePendingOrder(id: number, updates: Partial<InsertPendingOrderProcessing>): Promise<PendingOrderProcessing>;
  markPendingOrderCompleted(orderId: string, processedVia: string): Promise<void>;
  deletePendingOrder(id: number): Promise<void>;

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
  
  // Role operations
  getRoles(): Promise<Role[]>;
  getRoleById(id: number): Promise<Role | undefined>;
  getRoleByName(name: string): Promise<Role | undefined>;
  createRole(role: InsertRole): Promise<Role>;
  updateRole(id: number, updates: Partial<InsertRole>): Promise<Role>;
  deleteRole(id: number): Promise<void>;
  
  // Role Permission operations
  getRolePermissions(roleId: number): Promise<RolePermission[]>;
  setRolePermissions(roleId: number, permissions: string[]): Promise<void>;
  getUserPermissions(userId: number): Promise<string[]>;
  userHasPermission(userId: number, permission: string): Promise<boolean>;
  
  // BigCommerce Shipments operations
  saveBigcommerceShipments(shipments: InsertBigcommerceShipment[]): Promise<BigcommerceShipment[]>;
  getBigcommerceShipmentByTracking(trackingNumber: string): Promise<BigcommerceShipment | undefined>;
  getAllBigcommerceShipments(limit?: number): Promise<BigcommerceShipment[]>;
  
  // AP Manifest operations
  createApManifestBatch(batch: InsertApManifestBatch): Promise<ApManifestBatch>;
  saveApManifestItems(items: InsertApManifestItem[]): Promise<ApManifestItem[]>;
  getApManifestBatches(userId?: number): Promise<ApManifestBatch[]>;
  getApManifestItems(batchId: string): Promise<ApManifestItem[]>;
  updateApManifestItemCompletion(id: number, isCompleted: boolean, completedBy?: number, notes?: string): Promise<void>;
  getAPManifestCheckedStatus(orderIds: string[]): Promise<Record<string, boolean>>;
  updateAPManifestCheckedStatus(orderId: string, isChecked: boolean, userId?: number): Promise<void>;

  // Order Status operations
  createOrderStatusBatch(batch: InsertOrderStatusBatch): Promise<OrderStatusBatch>;
  saveOrderStatusItems(items: InsertOrderStatusItem[]): Promise<OrderStatusItem[]>;
  getOrderStatusBatches(userId?: number): Promise<OrderStatusBatch[]>;
  getOrderStatusItems(batchId: string): Promise<OrderStatusItem[]>;

  // Geat2Go Reconciliation operations
  getGeat2goStatements(): Promise<Geat2goStatement[]>;
  createGeat2goStatement(statement: InsertGeat2goStatement): Promise<Geat2goStatement>;
  updateGeat2goStatement(id: number, updates: Partial<InsertGeat2goStatement>): Promise<Geat2goStatement>;
  getGeat2goTransactions(statementId?: number): Promise<Geat2goTransaction[]>;
  createGeat2goTransactions(transactions: InsertGeat2goTransaction[]): Promise<Geat2goTransaction[]>;
  updateGeat2goTransaction(id: number, updates: Partial<InsertGeat2goTransaction>): Promise<Geat2goTransaction>;
  
  // New Geat2Go database operations
  createGeat2goUpload(upload: any): Promise<any>;
  updateGeat2goUpload(id: number, updates: any): Promise<any>;
  createGeat2goCsvRows(rows: any[]): Promise<any[]>;
  getGeat2goCsvRows(uploadId: number): Promise<any[]>;
  createGeat2goUnmatchedOrders(orders: any[]): Promise<any[]>;
  getGeat2goHistoricalUnmatched(limit?: number): Promise<any[]>;
  getGeat2goUploadHistory(): Promise<any[]>;
  
  setPasswordResetToken(email: string, token: string, expiresAt: Date): Promise<void>;
  verifyPasswordResetToken(token: string): Promise<AuthorizedUser | null>;
  updatePassword(email: string, hashedPassword: string): Promise<void>;
  clearPasswordResetToken(email: string): Promise<void>;
  
  // Order operations
  getOrder(id: number): Promise<Order | undefined>;
  getOrderByBigCommerceId(bigcommerceOrderId: string): Promise<Order | undefined>;
  getAllOrders(): Promise<Order[]>;
  createOrder(order: InsertOrder): Promise<Order>;
  updateOrder(id: number, updates: Partial<InsertOrder>): Promise<Order>;
  upsertOrderByBigCommerceId(bigcommerceOrderId: string, orderData: InsertOrder): Promise<Order>;
  updateOrderCommunicationStatus(bigcommerceOrderId: string, status: string): Promise<Order>;
  updateOrderStatus(bigcommerceOrderId: string, status: string): Promise<void>;
  
  // Fulfillment log operations
  getFulfillmentLog(id: number): Promise<FulfillmentLog | undefined>;
  getFulfillmentLogs(): Promise<FulfillmentLog[]>;
  getFulfillmentLogsByOrderId(orderId: string): Promise<FulfillmentLog[]>;
  getLatestFulfillmentLogForOrder(orderId: string): Promise<FulfillmentLog | undefined>;
  createFulfillmentLog(log: InsertFulfillmentLog): Promise<FulfillmentLog>;
  updateFulfillmentLog(id: number, updates: Partial<InsertFulfillmentLog>): Promise<FulfillmentLog>;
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
  
  // B2B Quote operations
  getB2bQuotes(): Promise<B2bQuote[]>;
  getB2bQuote(id: number): Promise<B2bQuote | undefined>;
  getB2bQuoteByBigcommerceId(bigcommerceQuoteId: string): Promise<B2bQuote | undefined>;
  createB2bQuote(quote: InsertB2bQuote): Promise<B2bQuote>;
  updateB2bQuote(id: number, updates: Partial<InsertB2bQuote>): Promise<B2bQuote>;
  deleteB2bQuote(id: number): Promise<void>;
  
  // B2B Quote item operations
  getB2bQuoteItems(quoteId: number): Promise<B2bQuoteItem[]>;
  addB2bQuoteItems(quoteId: number, items: InsertB2bQuoteItem[]): Promise<B2bQuoteItem[]>;
  updateB2bQuoteItem(id: number, updates: Partial<InsertB2bQuoteItem>): Promise<B2bQuoteItem>;
  deleteB2bQuoteItem(id: number): Promise<void>;
  
  // B2B Quote rule operations
  getB2bQuoteRules(): Promise<B2bQuoteRule[]>;
  createB2bQuoteRule(rule: InsertB2bQuoteRule): Promise<B2bQuoteRule>;
  updateB2bQuoteRule(id: number, updates: Partial<InsertB2bQuoteRule>): Promise<B2bQuoteRule>;
  deleteB2bQuoteRule(id: number): Promise<void>;
  
  // B2B Automation Settings operations
  getB2bAutomationSettings(): Promise<B2bAutomationSettings | undefined>;
  updateB2bAutomationSettings(settings: Partial<InsertB2bAutomationSettings>, userId?: number): Promise<B2bAutomationSettings>;
  
  // B2B Automation Log operations
  createB2bAutomationLog(log: InsertB2bAutomationLog): Promise<B2bAutomationLog>;
  getB2bAutomationLogs(limit?: number): Promise<B2bAutomationLog[]>;
  getB2bAutomationLogsByQuoteId(quoteId: string): Promise<B2bAutomationLog[]>;

  // GSC Redirect operations
  createGscRedirects(redirects: InsertGscRedirect[]): Promise<void>;
  getGscRedirects(batchId?: string): Promise<GscRedirect[]>;
  updateGscRedirect(id: number, data: Partial<GscRedirect>): Promise<void>;
  deleteGscRedirect(id: number): Promise<void>;
  getGscRedirectBatches(): Promise<{ batchId: string; count: number; createdAt: Date }[]>;
  
  // Product operations
  getProduct(id: number): Promise<Product | undefined>;
  getProductBySku(sku: string): Promise<Product | undefined>;
  getProductsBySku(skus: string[]): Promise<Product[]>;
  getProductByGtin(gtin: string): Promise<Product | undefined>;
  getProductByUpc(upc: string): Promise<Product | undefined>;
  getProductByBigCommerceId(bigcommerceId: number): Promise<Product | undefined>;
  searchProducts(query: string): Promise<Product[]>;
  searchProductByBarcode(barcode: string): Promise<Product | undefined>;
  upsertProduct(product: InsertProduct): Promise<Product>;
  upsertProducts(products: InsertProduct[]): Promise<Product[]>;
  updateProduct(id: number, updates: Partial<InsertProduct>): Promise<Product>;
  
  // Sync status operations
  getSyncStatus(syncType: string): Promise<SyncStatus | undefined>;
  getLatestSyncStatus(syncType: string): Promise<SyncStatus | undefined>;
  createSyncStatus(status: InsertSyncStatus): Promise<SyncStatus>;
  updateSyncStatus(id: number, updates: Partial<InsertSyncStatus>): Promise<SyncStatus>;
  getActiveSyncs(): Promise<SyncStatus[]>;
  cancelStuckSyncs(): Promise<number>;
  cancelStuckFredSyncs(): Promise<void>;
  
  // Invoice operations
  getInvoice(id: number): Promise<Invoice | undefined>;
  getInvoiceByOrderId(orderId: string): Promise<Invoice | undefined>;
  getInvoiceByToken(token: string): Promise<Invoice | undefined>;
  getInvoices(limit?: number): Promise<Invoice[]>;
  searchInvoices(params: {
    search?: string;
    sortBy?: 'createdAt' | 'orderId' | 'totalAmount' | 'paymentStatus' | 'lastSentAt';
    sortOrder?: 'asc' | 'desc';
    page?: number;
    limit?: number;
  }): Promise<{ invoices: Invoice[]; total: number; page: number; totalPages: number }>;
  createInvoice(invoice: InsertInvoice): Promise<Invoice>;
  updateInvoice(id: number, updates: Partial<InsertInvoice>): Promise<Invoice>;
  deleteInvoice(id: number): Promise<void>;
  
  // Invoice history operations
  createInvoiceHistory(history: InsertInvoiceHistory): Promise<InvoiceHistory>;
  getInvoiceHistory(invoiceId: number): Promise<InvoiceHistory[]>;
  getInvoiceHistoryByOrderId(orderId: string): Promise<InvoiceHistory[]>;
  
  // Invoice settings operations
  getInvoiceSetting(key: string): Promise<InvoiceSettings | undefined>;
  setInvoiceSetting(key: string, value: any): Promise<InvoiceSettings>;
  
  // Fred POS Integration operations
  
  // Fred sync settings
  getFredSyncSettings(): Promise<FredSyncSettings | undefined>;
  updateFredSyncSettings(settings: Partial<InsertFredSyncSettings>): Promise<FredSyncSettings>;
  
  // Fred sync status
  getFredSyncStatus(dataType: string): Promise<FredSyncStatus | undefined>;
  updateFredSyncStatus(dataType: string, updates: Partial<FredSyncStatus>): Promise<FredSyncStatus>;
  getAllFredSyncStatus(): Promise<FredSyncStatus[]>;
  
  // Fred items
  upsertFredItems(items: Partial<FredItem>[]): Promise<void>;
  getFredItemByBarcode(barcode: string): Promise<FredItem | undefined>;
  getFredItemByAnyBarcode(barcode: string): Promise<FredItem | undefined>;
  getFredItemBySku(sku: string): Promise<FredItem | undefined>;
  getFredItemById(itemId: number): Promise<FredItem | undefined>;
  getFredItemByHqId(hqId: number): Promise<FredItem | undefined>;
  searchFredItems(query: string, limit?: number, offset?: number): Promise<FredItem[]>;
  countFredItemsSearch(query: string): Promise<number>;
  getAllFredItems(limit?: number, offset?: number): Promise<FredItem[]>;
  countFredItems(): Promise<number>;
  getFredItemsWithBcStatus(limit: number, offset: number, search?: string, bcStatus?: string): Promise<{ items: any[]; total: number }>;
  searchFredItemsForModal(query: string, limit?: number): Promise<Array<{ source: 'synced' | 'seed'; itemId?: number; code: string; barcode?: string | null; hqId?: number | null; itemName?: string | null; stockOnHand?: number | null }>>;

  // Fred item barcodes
  upsertFredItemBarcodes(itemId: number, barcodes: Array<{ barcode: string; barcodeSetupId?: string; isActive?: boolean; isPrimary?: boolean }>): Promise<void>;
  getBarcodesForFredItem(itemId: number): Promise<FredItemBarcode[]>;
  addFredItemBarcode(itemId: number, barcode: string, barcodeSetupId?: string): Promise<FredItemBarcode>;
  deactivateFredItemBarcode(itemId: number, barcode: string): Promise<void>;
  
  // Fred suppliers
  upsertFredSuppliers(suppliers: Partial<FredSupplier>[]): Promise<void>;
  getFredSupplierById(supplierId: number): Promise<FredSupplier | undefined>;
  getAllFredSuppliers(): Promise<FredSupplier[]>;
  
  // Fred stock levels
  upsertFredStockLevels(stockLevels: Partial<FredStockLevel>[]): Promise<void>;
  getFredStockByItemId(itemId: number): Promise<FredStockLevel | undefined>;
  getFredLowStockItems(threshold: number): Promise<FredItem[]>;
  
  // Fred invoices received
  upsertFredInvoicesReceived(invoices: Partial<FredInvoiceReceived>[]): Promise<void>;
  getFredInvoicesByDateRange(startDate: Date, endDate: Date): Promise<FredInvoiceReceived[]>;
  getFredInvoicesBySupplierId(supplierId: number): Promise<FredInvoiceReceived[]>;
  
  // Fred departments and categories
  upsertFredDepartments(departments: Partial<FredDepartment>[]): Promise<void>;
  upsertFredCategories(categories: Partial<FredCategory>[]): Promise<void>;
  getAllFredDepartments(): Promise<FredDepartment[]>;
  getAllFredCategories(): Promise<FredCategory[]>;
  
  // Fred rebates
  upsertFredRebates(rebates: Partial<FredRebate>[]): Promise<void>;
  getActiveFredRebates(): Promise<FredRebate[]>;
  
  // Fred SKU mappings
  createFredSkuMapping(mapping: InsertFredSkuMapping): Promise<FredSkuMapping>;
  updateFredSkuMapping(id: number, updates: Partial<InsertFredSkuMapping>): Promise<FredSkuMapping>;
  getFredSkuMapping(bigcommerceSku: string): Promise<FredSkuMapping | undefined>;
  getUnmappedFredSkus(limit?: number): Promise<string[]>;
  searchFredSkuMappings(query: string): Promise<FredSkuMapping[]>;
  
  // Fred order sync logs
  createFredOrderSyncLog(log: InsertFredOrderSyncLog): Promise<FredOrderSyncLog>;
  updateFredOrderSyncLog(id: number, updates: Partial<InsertFredOrderSyncLog>): Promise<FredOrderSyncLog>;
  getFredOrderSyncLogByOrderId(orderId: string): Promise<FredOrderSyncLog | undefined>;
  getFredOrderSyncLogsByOrderIds(orderIds: string[]): Promise<Map<string, FredOrderSyncLog>>;
  getEligibleFredOrders(params: {
    statuses: string[];
    minOrderId?: number | null;
    syncFromDate?: string | null;
    limit: number;
    offset: number;
    search?: string;
  }): Promise<{ orders: Order[]; total: number }>;
  getFredSuccessSyncLogByOrderId(orderId: string): Promise<FredOrderSyncLog | undefined>;
  getFredOrderSyncLogs(limit?: number, status?: string): Promise<FredOrderSyncLog[]>;
  getFredOrderSyncErrors(limit?: number): Promise<FredOrderSyncLog[]>;
  getFredOrderSyncLogById(id: number): Promise<FredOrderSyncLog | undefined>;
  deleteFredOrderSyncLog(id: number): Promise<void>;
  
  // Fred manual review queue
  createFredManualReviewItem(item: InsertFredManualReviewQueue): Promise<FredManualReviewQueue>;
  updateFredManualReviewItem(id: number, updates: Partial<InsertFredManualReviewQueue>): Promise<FredManualReviewQueue>;
  getFredManualReviewQueue(status?: string): Promise<FredManualReviewQueue[]>;
  getFredManualReviewByOrderId(orderId: string): Promise<FredManualReviewQueue | undefined>;
  resolveFredManualReviewItem(id: number, resolvedBy: string, notes?: string): Promise<void>;
  
  // Fred catalogue reset
  getFredCatalogueCounts(): Promise<{ fredItems: number; fredSuppliers: number; fredItemBarcodes: number; fredStockLevels: number; fredSkuMappings: number }>;
  resetFredCatalogue(): Promise<{ fredItems: number; fredSuppliers: number; fredItemBarcodes: number; fredStockLevels: number; fredSkuMappings: number }>;
  resetFredItems(): Promise<{ fredItems: number; fredItemBarcodes: number }>;

  // Fred item seeds (CSV catalogue seed)
  upsertFredItemSeeds(seeds: InsertFredItemSeed[]): Promise<void>;
  getFredItemSeedStats(): Promise<{ total: number; resolved: number; unresolved: number }>;
  getUnresolvedFredItemSeeds(limit?: number, offset?: number): Promise<FredItemSeed[]>;
  markFredItemSeedResolved(code: string, resolvedItemId: number): Promise<void>;
  reconcileFredItemSeeds(items: Array<{ itemId: number; hqId: number | null; barcode: string | null }>): Promise<number>;
  getFredItemSeedByCode(code: string): Promise<FredItemSeed | undefined>;
  getFredItemSeedByBarcode(barcode: string): Promise<FredItemSeed | undefined>;

  // Fred purchase orders
  upsertFredPurchaseOrders(orders: Partial<FredPurchaseOrder>[]): Promise<void>;
  getFredPurchaseOrderById(purchaseOrderId: number): Promise<FredPurchaseOrder | undefined>;
  getFredPurchaseOrdersBySupplierId(supplierId: number): Promise<FredPurchaseOrder[]>;
  
  // CloudTalk integration
  createCloudTalkContact(contact: InsertCloudTalkContact): Promise<CloudTalkContact>;
  updateCloudTalkContact(id: number, updates: Partial<InsertCloudTalkContact>): Promise<CloudTalkContact>;
  getCloudTalkContactByCloudTalkId(cloudtalkContactId: string): Promise<CloudTalkContact | undefined>;
  getCloudTalkContactByPhone(phoneNumber: string): Promise<CloudTalkContact | undefined>;
  getCloudTalkContactByEmail(email: string): Promise<CloudTalkContact | undefined>;
  
  createCloudTalkInteraction(interaction: InsertCloudTalkInteraction): Promise<CloudTalkInteraction>;
  getCloudTalkInteractionsByOrderId(orderId: string): Promise<CloudTalkInteraction[]>;
  getCloudTalkInteractionsByPhone(phoneNumber: string): Promise<CloudTalkInteraction[]>;
  getCloudTalkInteractionsCount(phoneNumber: string): Promise<number>;
  getRecentCloudTalkInteractions(limit: number): Promise<CloudTalkInteraction[]>;
  
  getCloudTalkSetting(key: string): Promise<CloudTalkSettings | undefined>;
  setCloudTalkSetting(key: string, value: any, description?: string): Promise<CloudTalkSettings>;
  
  // FRED POS Reconciliation
  createFredReconciliationRun(run: InsertFredReconciliationRun): Promise<FredReconciliationRun>;
  getFredReconciliationRun(id: number): Promise<FredReconciliationRun | undefined>;
  getFredReconciliationRuns(limit?: number, offset?: number): Promise<FredReconciliationRun[]>;
  createFredReconciliationResults(results: InsertFredReconciliationResult[]): Promise<void>;
  getFredReconciliationResults(runId: number): Promise<FredReconciliationResult[]>;
  getOrdersByDateRangeAndStatus(startDate: Date, endDate: Date, statuses: string[]): Promise<Order[]>;
  
  // Click & Collect operations
  getClickCollectOrders(status?: string): Promise<ClickCollectOrder[]>;
  getAllClickCollectOrders(): Promise<ClickCollectOrder[]>;
  getClickCollectOrder(id: number): Promise<ClickCollectOrder | undefined>;
  getClickCollectOrderByBigCommerceId(bigcommerceOrderId: string): Promise<ClickCollectOrder | undefined>;
  createClickCollectOrder(order: InsertClickCollectOrder): Promise<ClickCollectOrder>;
  updateClickCollectOrder(id: number, updates: Partial<InsertClickCollectOrder>): Promise<ClickCollectOrder>;
  searchClickCollectOrders(query: string): Promise<ClickCollectOrder[]>;
  
  // Click & Collect activity operations
  createClickCollectActivity(activity: InsertClickCollectActivity): Promise<ClickCollectActivity>;
  getClickCollectActivities(orderId: number): Promise<ClickCollectActivity[]>;
  getClickCollectActivitiesByOrderId(orderId: number): Promise<ClickCollectActivity[]>;
  
  // Click & Collect SMS template operations
  getClickCollectSmsTemplates(): Promise<ClickCollectSmsTemplate[]>;
  getAllClickCollectSMSTemplates(): Promise<ClickCollectSmsTemplate[]>;
  getClickCollectSmsTemplate(id: number): Promise<ClickCollectSmsTemplate | undefined>;
  createClickCollectSmsTemplate(template: InsertClickCollectSmsTemplate): Promise<ClickCollectSmsTemplate>;
  createClickCollectSMSTemplate(template: InsertClickCollectSmsTemplate): Promise<ClickCollectSmsTemplate>;
  updateClickCollectSmsTemplate(id: number, updates: Partial<InsertClickCollectSmsTemplate>): Promise<ClickCollectSmsTemplate>;
  updateClickCollectSMSTemplate(id: number, updates: Partial<InsertClickCollectSmsTemplate>): Promise<ClickCollectSmsTemplate>;
  deleteClickCollectSmsTemplate(id: number): Promise<void>;
  deleteClickCollectSMSTemplate(id: number): Promise<void>;
  
  // Click & Collect SMS log operations
  createClickCollectSmsLog(log: InsertClickCollectSmsLog): Promise<ClickCollectSmsLog>;
  getClickCollectSmsLogs(orderId: number): Promise<ClickCollectSmsLog[]>;
  getAllClickCollectSmsLogs(limit?: number): Promise<ClickCollectSmsLog[]>;
  updateClickCollectSmsLog(id: number, updates: Partial<InsertClickCollectSmsLog>): Promise<ClickCollectSmsLog>;
  
  // Click & Collect signature operations
  createClickCollectSignature(signature: InsertClickCollectSignature): Promise<ClickCollectSignature>;
  getClickCollectSignature(orderId: number): Promise<ClickCollectSignature | undefined>;
  getClickCollectSignatureByOrderId(orderId: number): Promise<ClickCollectSignature | undefined>;
  
  // Click & Collect automation rules operations
  getClickCollectAutomationRules(): Promise<ClickCollectAutomationRule[]>;
  getClickCollectAutomationRule(ruleKey: string): Promise<ClickCollectAutomationRule | undefined>;
  upsertClickCollectAutomationRule(rule: InsertClickCollectAutomationRule): Promise<ClickCollectAutomationRule>;
  updateClickCollectAutomationRule(id: number, updates: Partial<InsertClickCollectAutomationRule>): Promise<ClickCollectAutomationRule>;

  // Order status change audit log operations
  createOrderStatusChange(change: InsertOrderStatusChange): Promise<OrderStatusChange>;
  getOrderStatusChanges(orderId: string, limit?: number): Promise<OrderStatusChange[]>;
  getRecentOrderStatusChanges(limit?: number): Promise<OrderStatusChange[]>;

  // Status Update Rules operations
  getStatusUpdateRules(): Promise<StatusUpdateRule[]>;
  getStatusUpdateRule(ruleKey: string): Promise<StatusUpdateRule | undefined>;
  getStatusUpdateRuleById(id: number): Promise<StatusUpdateRule | undefined>;
  upsertStatusUpdateRule(rule: InsertStatusUpdateRule): Promise<StatusUpdateRule>;
  updateStatusUpdateRule(id: number, updates: Partial<InsertStatusUpdateRule>): Promise<StatusUpdateRule>;
  createStatusUpdateRuleLog(log: InsertStatusUpdateRuleLog): Promise<StatusUpdateRuleLog>;
  getStatusUpdateRuleLogs(filters?: { ruleId?: number; orderId?: string; limit?: number }): Promise<StatusUpdateRuleLog[]>;
  getAppConfig(key: string): Promise<string | null>;
  setAppConfig(key: string, value: string): Promise<void>;

  // Partial orders optimized query
  getPartialOrders(params: {
    dateStart: Date;
    dateEnd: Date;
    page: number;
    pageSize: number;
    search?: string;
    shippingMethod?: string;
    fulfillmentStatus?: string;
    sortField: string;
    sortDirection: string;
    skuOrderIds?: string[];
    b2bOrderIds?: string[];
  }): Promise<{ data: PartialOrderRow[]; total: number }>;

  // Server-side SKU aggregation for Partial SKU Summary page
  getSkuSummary(params: {
    dateStart: Date;
    dateEnd: Date;
  }): Promise<SkuSummaryRow[]>;

  // Per-SKU order details for the orders modal
  getSkuOrderDetails(params: {
    sku: string;
    dateStart: Date;
    dateEnd: Date;
  }): Promise<SkuOrderDetail[]>;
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


  async createOrder(insertOrder: InsertOrder): Promise<Order> {
    const [order] = await db
      .insert(orders)
      .values(insertOrder as any)
      .returning();
    return order;
  }

  async updateOrder(id: number, updates: Partial<InsertOrder>): Promise<Order> {
    // Remove updatedAt as it doesn't exist in the orders schema
    const { ...cleanUpdates } = updates;
    const [order] = await db
      .update(orders)
      .set(cleanUpdates)
      .where(eq(orders.id, id))
      .returning();
    return order;
  }

  async upsertOrderByBigCommerceId(bigcommerceOrderId: string, orderData: InsertOrder): Promise<Order> {
    // First try to find existing order
    const existingOrder = await this.getOrderByBigCommerceId(bigcommerceOrderId);
    
    if (existingOrder) {
      // Update existing order
      const [updatedOrder] = await db
        .update(orders)
        .set({
          ...orderData,
          lastSyncedAt: new Date()
        })
        .where(eq(orders.bigcommerceOrderId, bigcommerceOrderId))
        .returning();
      return updatedOrder;
    } else {
      // Create new order (ensure bigcommerceOrderId is included)
      try {
        const [newOrder] = await db
          .insert(orders)
          .values({
            ...orderData,
            bigcommerceOrderId,
            lastSyncedAt: new Date()
          } as any)
          .returning();
        return newOrder;
      } catch (error: any) {
        // Handle unique constraint violation (race condition)
        if (error.message?.includes('unique') || error.code === '23505') {
          // Another process created it, try update again
          const [updatedOrder] = await db
            .update(orders)
            .set({
              ...orderData,
              lastSyncedAt: new Date()
            })
            .where(eq(orders.bigcommerceOrderId, bigcommerceOrderId))
            .returning();
          return updatedOrder;
        }
        throw error;
      }
    }
  }

  async updateOrderCommunicationStatus(bigcommerceOrderId: string, status: string): Promise<Order> {
    const [order] = await db
      .update(orders)
      .set({ communicationStatus: status })
      .where(eq(orders.bigcommerceOrderId, bigcommerceOrderId))
      .returning();
    return order;
  }

  async updateOrderStatus(bigcommerceOrderId: string, status: string): Promise<void> {
    await db
      .update(orders)
      .set({ orderStatus: status })
      .where(eq(orders.bigcommerceOrderId, bigcommerceOrderId));
  }

  async getFulfillmentLog(id: number): Promise<FulfillmentLog | undefined> {
    const [log] = await db.select().from(fulfillmentLogs).where(eq(fulfillmentLogs.id, id));
    return log || undefined;
  }

  async getFulfillmentLogs(limit?: number): Promise<FulfillmentLog[]> {
    const query = db.select().from(fulfillmentLogs).orderBy(desc(fulfillmentLogs.timestamp));
    if (limit) {
      return await query.limit(limit);
    }
    return await query;
  }

  async getFulfillmentLogsByOrderId(orderId: string): Promise<FulfillmentLog[]> {
    return await db
      .select()
      .from(fulfillmentLogs)
      .where(eq(fulfillmentLogs.orderId, orderId))
      .orderBy(desc(fulfillmentLogs.timestamp));
  }

  async getLatestFulfillmentLogForOrder(orderId: string): Promise<FulfillmentLog | undefined> {
    const [log] = await db
      .select()
      .from(fulfillmentLogs)
      .where(eq(fulfillmentLogs.orderId, orderId))
      .orderBy(desc(fulfillmentLogs.timestamp))
      .limit(1);
    return log;
  }

  async createFulfillmentLog(insertLog: InsertFulfillmentLog): Promise<FulfillmentLog> {
    const [log] = await db
      .insert(fulfillmentLogs)
      .values(insertLog as any)
      .returning();
    return log;
  }

  async updateFulfillmentLog(id: number, updates: Partial<InsertFulfillmentLog>): Promise<FulfillmentLog> {
    const [log] = await db
      .update(fulfillmentLogs)
      .set({
        ...updates,
        timestamp: new Date(),
      })
      .where(eq(fulfillmentLogs.id, id))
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

  async updateFulfillmentLogItemNotes(id: number, sku: string, notes: string): Promise<FulfillmentLog> {
    // Get the fulfillment log first
    const [log] = await db.select().from(fulfillmentLogs).where(eq(fulfillmentLogs.id, id));
    if (!log) {
      throw new Error('Fulfillment log not found');
    }

    // Update the notes for the specific item
    const updatedItems = log.items.map((item: any) => {
      if (item.sku === sku) {
        return { ...item, notes };
      }
      return item;
    });

    // Update the fulfillment log with the modified items
    const [updatedLog] = await db
      .update(fulfillmentLogs)
      .set({ items: updatedItems })
      .where(eq(fulfillmentLogs.id, id))
      .returning();
    
    return updatedLog;
  }

  async updateFulfillmentLogItemManualOrderFlag(id: number, sku: string, manualOrderFlag: 'needs-ordering' | 'ordered' | null): Promise<FulfillmentLog> {
    // Get the fulfillment log first
    const [log] = await db.select().from(fulfillmentLogs).where(eq(fulfillmentLogs.id, id));
    if (!log) {
      throw new Error('Fulfillment log not found');
    }

    // Update the manual order flag for the specific item
    const updatedItems = log.items.map((item: any) => {
      if (item.sku === sku) {
        return { ...item, manualOrderFlag };
      }
      return item;
    });

    // Update the fulfillment log with the modified items
    const [updatedLog] = await db
      .update(fulfillmentLogs)
      .set({ items: updatedItems })
      .where(eq(fulfillmentLogs.id, id))
      .returning();
    
    return updatedLog;
  }

  async bulkUpdateManualOrderFlags(updates: { sku: string; flag: 'needs-ordering' | 'ordered' | null }[]): Promise<void> {
    console.log(`🔄 BULK UPDATE: Starting bulk update for ${updates.length} SKUs:`, updates.map(u => u.sku).join(', '));
    
    // Get all partial/incomplete fulfillment logs that are the most recent for their orders
    const allLogs = await db.select().from(fulfillmentLogs).orderBy(desc(fulfillmentLogs.timestamp));
    console.log(`📊 BULK UPDATE: Found ${allLogs.length} total fulfillment logs`);
    
    // Find the most recent log for each order
    const mostRecentLogs = allLogs.reduce((acc, log) => {
      if (!acc[log.orderId] || new Date(log.timestamp) > new Date(acc[log.orderId].timestamp)) {
        acc[log.orderId] = log;
      }
      return acc;
    }, {} as Record<string, (typeof allLogs)[0]>);

    // Filter to only partial/incomplete logs
    const partialLogs = Object.values(mostRecentLogs).filter(log => 
      log.status === 'partial' || log.status === 'incomplete'
    );
    
    console.log(`📋 BULK UPDATE: Found ${partialLogs.length} partial/incomplete logs from ${Object.keys(mostRecentLogs).length} total orders`);

    let totalUpdatesPerformed = 0;

    // For each update, find all logs containing that SKU and update them
    for (const update of updates) {
      console.log(`🔍 BULK UPDATE: Processing SKU ${update.sku} with flag ${update.flag}`);
      
      const logsWithSku = partialLogs.filter(log => 
        log.items && Array.isArray(log.items) && 
        log.items.some((item: any) => item.sku === update.sku)
      );

      console.log(`📦 BULK UPDATE: Found ${logsWithSku.length} logs containing SKU ${update.sku}`);

      if (logsWithSku.length === 0) {
        console.log(`⚠️  BULK UPDATE: No logs found for SKU ${update.sku} - checking if SKU exists in any logs...`);
        
        // Debug: Check if SKU exists in any logs at all
        const allSkusInLogs = partialLogs.flatMap(log => 
          Array.isArray(log.items) ? log.items.map((item: any) => item.sku) : []
        );
        const uniqueSkus = Array.from(new Set(allSkusInLogs));
        console.log(`🔍 BULK UPDATE: Total unique SKUs in partial logs: ${uniqueSkus.length}`);
        
        const matchingSkus = uniqueSkus.filter(sku => sku === update.sku);
        if (matchingSkus.length === 0) {
          console.log(`❌ BULK UPDATE: SKU ${update.sku} not found in any partial orders`);
        }
      }

      // Update each log that contains this SKU
      for (const log of logsWithSku) {
        console.log(`🔧 BULK UPDATE: Updating log ${log.id} for order ${log.orderId}`);
        
        const updatedItems = (log.items as any[]).map((item: any) => {
          if (item.sku === update.sku) {
            console.log(`  ✏️  Updating item ${item.sku}: ${item.manualOrderFlag || 'null'} → ${update.flag}`);
            return { ...item, manualOrderFlag: update.flag };
          }
          return item;
        });

        await db
          .update(fulfillmentLogs)
          .set({ items: updatedItems as any })
          .where(eq(fulfillmentLogs.id, log.id));
          
        totalUpdatesPerformed++;
      }
    }
    
    console.log(`✅ BULK UPDATE: Completed! Updated ${totalUpdatesPerformed} fulfillment logs`);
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
    // Normalize email to handle case sensitivity and whitespace
    const normalizedEmail = email.trim().toLowerCase();
    const [user] = await db
      .select()
      .from(authorizedUsers)
      .where(sql`lower(${authorizedUsers.email}) = ${normalizedEmail}`);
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

  // Role operations
  async getRoles(): Promise<Role[]> {
    return await db
      .select()
      .from(roles)
      .orderBy(roles.name);
  }

  async getRoleById(id: number): Promise<Role | undefined> {
    const [role] = await db
      .select()
      .from(roles)
      .where(eq(roles.id, id));
    return role;
  }

  async getRoleByName(name: string): Promise<Role | undefined> {
    const [role] = await db
      .select()
      .from(roles)
      .where(eq(roles.name, name));
    return role;
  }

  async createRole(roleData: InsertRole): Promise<Role> {
    const [role] = await db
      .insert(roles)
      .values(roleData)
      .returning();
    return role;
  }

  async updateRole(id: number, updates: Partial<InsertRole>): Promise<Role> {
    const [role] = await db
      .update(roles)
      .set(updates)
      .where(eq(roles.id, id))
      .returning();
    return role;
  }

  async deleteRole(id: number): Promise<void> {
    await db.delete(roles).where(eq(roles.id, id));
  }

  // Role Permission operations
  async getRolePermissions(roleId: number): Promise<RolePermission[]> {
    return await db
      .select()
      .from(rolePermissions)
      .where(eq(rolePermissions.roleId, roleId));
  }

  async setRolePermissions(roleId: number, permissions: string[]): Promise<void> {
    // Delete existing permissions for this role
    await db.delete(rolePermissions).where(eq(rolePermissions.roleId, roleId));
    
    // Insert new permissions
    if (permissions.length > 0) {
      await db.insert(rolePermissions).values(
        permissions.map(permission => ({
          roleId,
          permission,
        }))
      );
    }
  }

  async getUserPermissions(userId: number): Promise<string[]> {
    const [user] = await db
      .select()
      .from(authorizedUsers)
      .where(eq(authorizedUsers.id, userId));
    
    if (!user) return [];
    
    // Check for legacy admin role first
    if (user.role === 'admin') {
      return Array.from(PERMISSIONS); // Admins have all permissions
    }
    
    // If user has a roleId, get permissions from that role
    if (user.roleId) {
      const perms = await db
        .select()
        .from(rolePermissions)
        .where(eq(rolePermissions.roleId, user.roleId));
      return perms.map(p => p.permission);
    }
    
    return []; // No role assigned, no permissions
  }

  async userHasPermission(userId: number, permission: string): Promise<boolean> {
    const permissions = await this.getUserPermissions(userId);
    return permissions.includes(permission);
  }

  // AP Manifest Checked operations
  async getAPManifestCheckedStatus(orderIds: string[]): Promise<Record<string, boolean>> {
    const results = await db
      .select()
      .from(apManifestChecked)
      .where(sql`${apManifestChecked.orderId} = ANY(${orderIds})`);
    
    const statusMap: Record<string, boolean> = {};
    results.forEach(result => {
      statusMap[result.orderId] = result.isChecked;
    });
    return statusMap;
  }

  async updateAPManifestCheckedStatus(orderId: string, isChecked: boolean, userId?: number): Promise<void> {
    await db
      .insert(apManifestChecked)
      .values({
        orderId,
        isChecked,
        checkedAt: isChecked ? new Date() : null,
        checkedBy: isChecked ? userId : null
      })
      .onConflictDoUpdate({
        target: apManifestChecked.orderId,
        set: {
          isChecked,
          checkedAt: isChecked ? new Date() : null,
          checkedBy: isChecked ? userId : null
        }
      });
  }

  // BigCommerce Shipments operations
  async saveBigcommerceShipments(shipments: InsertBigcommerceShipment[]): Promise<BigcommerceShipment[]> {
    if (shipments.length === 0) return [];
    
    // Validate and sanitize shipments before database insertion
    const validatedShipments = shipments.map((shipment, index) => {
      const sanitized = { ...shipment };
      
      // Validate and fix date fields
      if (sanitized.orderDate !== null && sanitized.orderDate !== undefined) {
        if (!(sanitized.orderDate instanceof Date) || isNaN(sanitized.orderDate.getTime())) {
          console.log(`Invalid orderDate for shipment ${index}: ${sanitized.orderDate}, setting to null`);
          sanitized.orderDate = null;
        }
      }
      
      if (sanitized.dateShipped !== null && sanitized.dateShipped !== undefined) {
        if (!(sanitized.dateShipped instanceof Date) || isNaN(sanitized.dateShipped.getTime())) {
          console.log(`Invalid dateShipped for shipment ${index}: ${sanitized.dateShipped}, setting to null`);
          sanitized.dateShipped = null;
        }
      }
      
      console.log(`Validated shipment ${index}:`, {
        shipmentId: sanitized.shipmentId,
        orderId: sanitized.orderId,
        orderDate: sanitized.orderDate,
        dateShipped: sanitized.dateShipped,
        trackingNumber: sanitized.trackingNumber
      });
      
      return sanitized;
    });
    
    return await db.insert(bigcommerceShipments).values(validatedShipments)
      .onConflictDoUpdate({
        target: bigcommerceShipments.shipmentId,
        set: {
          orderId: sql`excluded.order_id`,
          orderDate: sql`excluded.order_date`,
          dateShipped: sql`excluded.date_shipped`,
          trackingNumber: sql`excluded.tracking_number`,
          shippingMethod: sql`excluded.shipping_method`,
          carrier: sql`excluded.carrier`,
          uploadedBy: sql`excluded.uploaded_by`,
          uploadedAt: sql`excluded.uploaded_at`
        }
      })
      .returning();
  }

  async getBigcommerceShipmentByTracking(trackingNumber: string): Promise<BigcommerceShipment | undefined> {
    const [shipment] = await db
      .select()
      .from(bigcommerceShipments)
      .where(eq(bigcommerceShipments.trackingNumber, trackingNumber));
    return shipment;
  }

  async getAllBigcommerceShipments(limit = 10000): Promise<BigcommerceShipment[]> {
    return await db
      .select()
      .from(bigcommerceShipments)
      .orderBy(desc(bigcommerceShipments.dateShipped))
      .limit(limit);
  }

  // AP Manifest operations
  async createApManifestBatch(batch: InsertApManifestBatch): Promise<ApManifestBatch> {
    const [newBatch] = await db.insert(apManifestBatches).values(batch).returning();
    return newBatch;
  }

  async saveApManifestItems(items: InsertApManifestItem[]): Promise<ApManifestItem[]> {
    if (items.length === 0) return [];
    
    return await db.insert(apManifestItems).values(items).returning();
  }

  async getApManifestBatches(userId?: number): Promise<ApManifestBatch[]> {
    const query = db.select().from(apManifestBatches);
    if (userId) {
      return await query.where(eq(apManifestBatches.uploadedBy, userId))
        .orderBy(desc(apManifestBatches.createdAt));
    }
    return await query.orderBy(desc(apManifestBatches.createdAt));
  }

  async getApManifestItems(batchId: string): Promise<ApManifestItem[]> {
    return await db
      .select()
      .from(apManifestItems)
      .where(eq(apManifestItems.batchId, batchId))
      .orderBy(apManifestItems.consignmentId);
  }

  async updateApManifestItemCompletion(id: number, isCompleted: boolean, completedBy?: number, notes?: string): Promise<void> {
    await db
      .update(apManifestItems)
      .set({
        isCompleted,
        completedBy: isCompleted ? completedBy : null,
        completedAt: isCompleted ? new Date() : null,
        notes: notes || null
      })
      .where(eq(apManifestItems.id, id));
  }

  // Order Status operations
  async createOrderStatusBatch(batch: InsertOrderStatusBatch): Promise<OrderStatusBatch> {
    const [newBatch] = await db.insert(orderStatusBatches).values(batch).returning();
    return newBatch;
  }

  async saveOrderStatusItems(items: InsertOrderStatusItem[]): Promise<OrderStatusItem[]> {
    if (items.length === 0) return [];
    
    return await db.insert(orderStatusItems).values(items).returning();
  }

  async getOrderStatusBatches(userId?: number): Promise<OrderStatusBatch[]> {
    const query = db.select().from(orderStatusBatches);
    if (userId) {
      return await query.where(eq(orderStatusBatches.uploadedBy, userId))
        .orderBy(desc(orderStatusBatches.createdAt));
    }
    return await query.orderBy(desc(orderStatusBatches.createdAt));
  }

  async getOrderStatusItems(batchId: string): Promise<OrderStatusItem[]> {
    return await db
      .select()
      .from(orderStatusItems)
      .where(eq(orderStatusItems.batchId, batchId))
      .orderBy(orderStatusItems.orderId);
  }

  async updateOrderStatusItemWithOrderData(itemId: number, orderData: any, orderFound: boolean): Promise<void> {
    await db
      .update(orderStatusItems)
      .set({
        orderData,
        orderFound
      })
      .where(eq(orderStatusItems.id, itemId));
  }

  async updateApManifestItemOrder(itemId: number, orderId: string, orderFound: boolean): Promise<void> {
    await db
      .update(apManifestItems)
      .set({
        orderId,
        orderFound
      })
      .where(eq(apManifestItems.id, itemId));
  }

  // Geat2Go Reconciliation operations
  async getGeat2goStatements(): Promise<Geat2goStatement[]> {
    return await db.select().from(geat2goStatements).orderBy(desc(geat2goStatements.uploadDate));
  }

  async createGeat2goStatement(statement: InsertGeat2goStatement): Promise<Geat2goStatement> {
    const [newStatement] = await db.insert(geat2goStatements).values(statement).returning();
    return newStatement;
  }

  async updateGeat2goStatement(id: number, updates: Partial<InsertGeat2goStatement>): Promise<Geat2goStatement> {
    const [updated] = await db
      .update(geat2goStatements)
      .set(updates)
      .where(eq(geat2goStatements.id, id))
      .returning();
    return updated;
  }

  async deleteGeat2goStatement(id: number): Promise<void> {
    // Delete related data first
    await db.delete(geat2goTransactions).where(eq(geat2goTransactions.statementId, id));
    
    // Delete uploads associated with this statement
    // Note: statementId field doesn't exist in geat2goUploads schema yet
    const uploads: any[] = []; // Temporarily disabled until schema is fixed
    
    for (const upload of uploads) {
      // Delete CSV rows associated with each upload
      await db.delete(geat2goCsvRows).where(eq(geat2goCsvRows.uploadId, upload.id));
      // Delete unmatched orders associated with each upload
      await db.delete(geat2goUnmatchedOrders).where(eq(geat2goUnmatchedOrders.uploadId, upload.id));
    }
    
    // Delete uploads - temporarily disabled until schema is fixed
    // await db.delete(geat2goUploads).where(eq(geat2goUploads.statementId, id));
    
    // Finally delete the statement itself
    await db.delete(geat2goStatements).where(eq(geat2goStatements.id, id));
  }

  async deleteAllGeat2goStatements(): Promise<void> {
    // Delete all related data in order
    await db.delete(geat2goCsvRows);
    await db.delete(geat2goUnmatchedOrders);
    await db.delete(geat2goTransactions);
    await db.delete(geat2goUploads);
    await db.delete(geat2goStatements);
  }

  async getGeat2goTransactions(statementId?: number): Promise<Geat2goTransaction[]> {
    if (statementId) {
      return await db
        .select()
        .from(geat2goTransactions)
        .where(eq(geat2goTransactions.statementId, statementId))
        .orderBy(desc(geat2goTransactions.transactionDate));
    }
    return await db
      .select()
      .from(geat2goTransactions)
      .orderBy(desc(geat2goTransactions.transactionDate));
  }

  async createGeat2goTransactions(transactions: InsertGeat2goTransaction[]): Promise<Geat2goTransaction[]> {
    if (transactions.length === 0) return [];
    return await db.insert(geat2goTransactions).values(transactions).returning();
  }

  async updateGeat2goTransaction(id: number, updates: Partial<InsertGeat2goTransaction>): Promise<Geat2goTransaction> {
    const [updated] = await db
      .update(geat2goTransactions)
      .set(updates)
      .where(eq(geat2goTransactions.id, id))
      .returning();
    return updated;
  }

  // New Geat2Go database operations
  async createGeat2goUpload(upload: any): Promise<any> {
    const [newUpload] = await db.insert(geat2goUploads).values(upload).returning();
    return newUpload;
  }

  async updateGeat2goUpload(id: number, updates: any): Promise<any> {
    const [updated] = await db
      .update(geat2goUploads)
      .set(updates)
      .where(eq(geat2goUploads.id, id))
      .returning();
    return updated;
  }

  async createGeat2goCsvRows(rows: any[]): Promise<any[]> {
    if (rows.length === 0) return [];
    return await db.insert(geat2goCsvRows).values(rows).returning();
  }

  async getGeat2goCsvRows(uploadId: number): Promise<any[]> {
    return await db
      .select()
      .from(geat2goCsvRows)
      .where(eq(geat2goCsvRows.uploadId, uploadId));
  }

  async createGeat2goUnmatchedOrders(orders: any[]): Promise<any[]> {
    if (orders.length === 0) return [];
    return await db.insert(geat2goUnmatchedOrders).values(orders).returning();
  }

  async getGeat2goHistoricalUnmatched(limit: number = 100): Promise<any[]> {
    return await db
      .select()
      .from(geat2goUnmatchedOrders)
      .orderBy(desc(geat2goUnmatchedOrders.createdAt))
      .limit(limit);
  }

  async getGeat2goUploadHistory(): Promise<any[]> {
    return await db
      .select()
      .from(geat2goUploads)
      .orderBy(desc(geat2goUploads.uploadedAt));
  }

  // BigCommerce Orders Cache operations
  async saveBigcommerceOrders(orders: InsertBigcommerceOrdersCache[]): Promise<void> {
    if (orders.length === 0) return;
    
    // Upsert orders (update if exists, insert if not)
    for (const order of orders) {
      await db
        .insert(bigcommerceOrdersCache)
        .values(order)
        .onConflictDoUpdate({
          target: bigcommerceOrdersCache.orderId,
          set: {
            ...order,
            lastUpdated: sql`CURRENT_TIMESTAMP`
          }
        });
    }
  }

  async getBigcommerceOrdersInDateRange(startDate: Date, endDate: Date): Promise<BigcommerceOrdersCache[]> {
    return await db
      .select()
      .from(bigcommerceOrdersCache)
      .where(
        and(
          gte(bigcommerceOrdersCache.dateShipped, startDate),
          lte(bigcommerceOrdersCache.dateShipped, endDate)
        )
      );
  }

  async getBigcommerceOrdersByCreatedDate(startDate: Date, endDate: Date): Promise<BigcommerceOrdersCache[]> {
    return await db
      .select()
      .from(bigcommerceOrdersCache)
      .where(
        and(
          gte(bigcommerceOrdersCache.dateCreated, startDate),
          lte(bigcommerceOrdersCache.dateCreated, endDate)
        )
      );
  }

  async getOrdersByDateRange(startDate: Date, endDate: Date): Promise<Order[]> {
    return await db
      .select()
      .from(orders)
      .where(
        and(
          isNotNull(orders.dateCreated),
          gte(orders.dateCreated, startDate),
          lte(orders.dateCreated, endDate)
        )
      );
  }

  async upsertBigcommerceOrder(orderData: {
    orderId: string;
    orderNumber?: string;
    status?: string;
    dateCreated?: Date;
    dateModified?: Date;
    dateShipped?: Date | null;
    customerEmail?: string;
    customerName?: string;
    totalIncTax?: number;
    totalExTax?: number;
    shippingCostIncTax?: number;
    shippingMethod?: string;
    shippingCarrier?: string;
    trackingNumber?: string;
    products?: any;
    shippingAddress?: any;
    billingAddress?: any;
  }): Promise<void> {
    const existingOrder = await db
      .select()
      .from(bigcommerceOrdersCache)
      .where(eq(bigcommerceOrdersCache.orderId, orderData.orderId))
      .limit(1);

    const dataToSave = {
      orderId: orderData.orderId,
      orderNumber: orderData.orderNumber,
      status: orderData.status,
      dateCreated: orderData.dateCreated,
      dateModified: orderData.dateModified,
      dateShipped: orderData.dateShipped,
      customerEmail: orderData.customerEmail,
      customerName: orderData.customerName,
      totalIncTax: orderData.totalIncTax?.toString(),
      totalExTax: orderData.totalExTax?.toString(),
      shippingCostIncTax: orderData.shippingCostIncTax?.toString(),
      shippingMethod: orderData.shippingMethod,
      shippingCarrier: orderData.shippingCarrier,
      trackingNumber: orderData.trackingNumber,
      products: orderData.products,
      shippingAddress: orderData.shippingAddress,
      billingAddress: orderData.billingAddress,
      lastUpdated: new Date()
    };

    if (existingOrder.length > 0) {
      // Update existing order
      await db
        .update(bigcommerceOrdersCache)
        .set(dataToSave)
        .where(eq(bigcommerceOrdersCache.orderId, orderData.orderId));
    } else {
      // Insert new order (fetchedAt has defaultNow() in schema)
      await db
        .insert(bigcommerceOrdersCache)
        .values(dataToSave);
    }
  }

  async getAllBigcommerceOrders(): Promise<BigcommerceOrdersCache[]> {
    return await db
      .select()
      .from(bigcommerceOrdersCache)
      .orderBy(desc(bigcommerceOrdersCache.dateCreated));
  }

  async clearBigcommerceOrdersCache(): Promise<void> {
    await db.delete(bigcommerceOrdersCache);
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

  // B2B Quote operations
  async getB2bQuotes(): Promise<B2bQuote[]> {
    return await db.select().from(b2bQuotes).orderBy(desc(b2bQuotes.createdAt));
  }

  async getB2bQuote(id: number): Promise<B2bQuote | undefined> {
    const [quote] = await db.select().from(b2bQuotes).where(eq(b2bQuotes.id, id));
    return quote;
  }

  async getB2bQuoteByBigcommerceId(bigcommerceQuoteId: string): Promise<B2bQuote | undefined> {
    const [quote] = await db.select().from(b2bQuotes).where(eq(b2bQuotes.bigcommerceQuoteId, bigcommerceQuoteId));
    return quote;
  }

  async createB2bQuote(quote: InsertB2bQuote): Promise<B2bQuote> {
    const [newQuote] = await db.insert(b2bQuotes).values(quote as any).returning();
    return newQuote;
  }

  async updateB2bQuote(id: number, updates: Partial<InsertB2bQuote>): Promise<B2bQuote> {
    const [updatedQuote] = await db
      .update(b2bQuotes)
      .set({ ...updates, updatedAt: new Date() } as any)
      .where(eq(b2bQuotes.id, id))
      .returning();
    return updatedQuote;
  }

  async deleteB2bQuote(id: number): Promise<void> {
    await db.delete(b2bQuotes).where(eq(b2bQuotes.id, id));
  }

  // B2B Quote item operations
  async getB2bQuoteItems(quoteId: number): Promise<B2bQuoteItem[]> {
    return await db.select().from(b2bQuoteItems).where(eq(b2bQuoteItems.quoteId, quoteId));
  }

  async addB2bQuoteItems(quoteId: number, items: InsertB2bQuoteItem[]): Promise<B2bQuoteItem[]> {
    const itemsWithQuoteId = items.map(item => ({ ...item, quoteId }));
    return await db.insert(b2bQuoteItems).values(itemsWithQuoteId).returning();
  }

  async updateB2bQuoteItem(id: number, updates: Partial<InsertB2bQuoteItem>): Promise<B2bQuoteItem> {
    const [updatedItem] = await db
      .update(b2bQuoteItems)
      .set(updates)
      .where(eq(b2bQuoteItems.id, id))
      .returning();
    return updatedItem;
  }

  async deleteB2bQuoteItem(id: number): Promise<void> {
    await db.delete(b2bQuoteItems).where(eq(b2bQuoteItems.id, id));
  }

  // B2B Quote rule operations
  async getB2bQuoteRules(): Promise<B2bQuoteRule[]> {
    return await db.select().from(b2bQuoteRules).orderBy(desc(b2bQuoteRules.priority));
  }

  async createB2bQuoteRule(rule: InsertB2bQuoteRule): Promise<B2bQuoteRule> {
    const [newRule] = await db.insert(b2bQuoteRules).values(rule as any).returning();
    return newRule;
  }

  async updateB2bQuoteRule(id: number, updates: Partial<InsertB2bQuoteRule>): Promise<B2bQuoteRule> {
    const [updatedRule] = await db
      .update(b2bQuoteRules)
      .set(updates as any)
      .where(eq(b2bQuoteRules.id, id))
      .returning();
    return updatedRule;
  }

  async deleteB2bQuoteRule(id: number): Promise<void> {
    await db.delete(b2bQuoteRules).where(eq(b2bQuoteRules.id, id));
  }
  
  // B2B Automation Settings operations
  async getB2bAutomationSettings(): Promise<B2bAutomationSettings | undefined> {
    const [settings] = await db.select().from(b2bAutomationSettings).limit(1);
    return settings;
  }
  
  async updateB2bAutomationSettings(
    settings: Partial<InsertB2bAutomationSettings>, 
    userId?: number
  ): Promise<B2bAutomationSettings> {
    const existingSettings = await this.getB2bAutomationSettings();
    
    if (existingSettings) {
      // Update existing settings
      const [updated] = await db
        .update(b2bAutomationSettings)
        .set({
          ...settings,
          updatedAt: new Date(),
          updatedBy: userId || null
        })
        .where(eq(b2bAutomationSettings.id, existingSettings.id))
        .returning();
      return updated;
    } else {
      // Create new settings
      const [created] = await db
        .insert(b2bAutomationSettings)
        .values({
          ...settings,
          updatedBy: userId || null
        })
        .returning();
      return created;
    }
  }
  
  // B2B Automation Log operations
  async createB2bAutomationLog(log: InsertB2bAutomationLog): Promise<B2bAutomationLog> {
    const [newLog] = await db.insert(b2bAutomationLog).values(log).returning();
    return newLog;
  }
  
  async getB2bAutomationLogs(limit: number = 100): Promise<B2bAutomationLog[]> {
    return await db
      .select()
      .from(b2bAutomationLog)
      .orderBy(desc(b2bAutomationLog.processedAt))
      .limit(limit);
  }
  
  async getB2bAutomationLogsByQuoteId(quoteId: string): Promise<B2bAutomationLog[]> {
    return await db
      .select()
      .from(b2bAutomationLog)
      .where(eq(b2bAutomationLog.quoteId, quoteId))
      .orderBy(desc(b2bAutomationLog.processedAt));
  }

  // GSC Redirect operations
  async createGscRedirects(redirects: InsertGscRedirect[]): Promise<void> {
    await db.insert(gscRedirects).values(redirects);
  }

  async getGscRedirects(batchId?: string): Promise<GscRedirect[]> {
    if (batchId) {
      return db
        .select()
        .from(gscRedirects)
        .where(eq(gscRedirects.batchId, batchId))
        .orderBy(desc(gscRedirects.createdAt));
    }
    return db
      .select()
      .from(gscRedirects)
      .orderBy(desc(gscRedirects.createdAt));
  }

  async updateGscRedirect(id: number, data: Partial<GscRedirect>): Promise<void> {
    await db
      .update(gscRedirects)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(gscRedirects.id, id));
  }

  async deleteGscRedirect(id: number): Promise<void> {
    await db.delete(gscRedirects).where(eq(gscRedirects.id, id));
  }

  async getGscRedirectBatches(): Promise<{ batchId: string; count: number; createdAt: Date }[]> {
    const result = await db
      .select({
        batchId: gscRedirects.batchId,
        count: sql<number>`cast(count(*) as int)`,
        createdAt: sql<Date>`min(${gscRedirects.createdAt})`
      })
      .from(gscRedirects)
      .where(sql`${gscRedirects.batchId} IS NOT NULL AND ${gscRedirects.batchId} != ''`)
      .groupBy(gscRedirects.batchId)
      .orderBy(desc(sql`min(${gscRedirects.createdAt})`));
    
    return result.filter(r => r.batchId !== null && r.batchId !== '') as { batchId: string; count: number; createdAt: Date }[];
  }

  async migrateOldRedirectUrls(): Promise<number> {
    // Update old /search?q= URLs to new /shop/?search_query= format
    const oldRedirects = await db
      .select()
      .from(gscRedirects)
      .where(sql`${gscRedirects.targetUrl} LIKE '%/search?q=%'`);

    let updateCount = 0;
    for (const redirect of oldRedirects) {
      if (redirect.targetUrl) {
        const newUrl = redirect.targetUrl.replace('/search?q=', '/shop/?search_query=');
        await db
          .update(gscRedirects)
          .set({ targetUrl: newUrl, updatedAt: new Date() })
          .where(eq(gscRedirects.id, redirect.id));
        updateCount++;
      }
    }
    
    return updateCount;
  }

  async getProcessedRedirectsForReprocessing(batchId?: string): Promise<GscRedirect[]> {
    if (batchId) {
      return db
        .select()
        .from(gscRedirects)
        .where(
          and(
            eq(gscRedirects.batchId, batchId),
            eq(gscRedirects.status, 'processed')
          )
        );
    }
    return db
      .select()
      .from(gscRedirects)
      .where(eq(gscRedirects.status, 'processed'));
  }

  // AP Manifest Batch management functions
  async markApManifestBatchComplete(batchId: string, userId: number): Promise<void> {
    await db
      .update(apManifestBatches)
      .set({ 
        isCompleted: true, 
        completedBy: userId, 
        completedAt: new Date() 
      })
      .where(eq(apManifestBatches.batchId, batchId));
  }

  async deleteApManifestBatch(batchId: string): Promise<void> {
    // First delete all items in the batch
    await db.delete(apManifestItems).where(eq(apManifestItems.batchId, batchId));
    // Then delete the batch itself
    await db.delete(apManifestBatches).where(eq(apManifestBatches.batchId, batchId));
  }

  async updateApManifestBatchDateRange(batchId: string, dateRangeStart: string, dateRangeEnd: string): Promise<void> {
    await db
      .update(apManifestBatches)
      .set({ dateRangeStart, dateRangeEnd })
      .where(eq(apManifestBatches.batchId, batchId));
  }

  // Get unique shipping methods from orders
  async getUniqueShippingMethods(): Promise<string[]> {
    const result = await db
      .selectDistinct({ shippingMethod: orders.shippingMethod })
      .from(orders)
      .where(and(
        isNotNull(orders.shippingMethod),
        ne(orders.shippingMethod, ''),
        ne(orders.shippingMethod, 'null')
      ))
      .orderBy(orders.shippingMethod);
    
    return result.map(row => row.shippingMethod!).filter(Boolean);
  }

  // Product operations
  async getProduct(id: number): Promise<Product | undefined> {
    const [product] = await db.select().from(products).where(eq(products.id, id));
    return product;
  }

  async getProductBySku(sku: string): Promise<Product | undefined> {
    const [product] = await db.select().from(products).where(eq(products.sku, sku));
    return product;
  }

  async getProductsBySku(skus: string[]): Promise<Product[]> {
    if (skus.length === 0) return [];
    // Process in chunks of 100 to avoid potential query size limits
    const chunkSize = 100;
    const results: Product[] = [];
    
    for (let i = 0; i < skus.length; i += chunkSize) {
      const chunk = skus.slice(i, i + chunkSize);
      const chunkResults = await db.select().from(products).where(inArray(products.sku, chunk));
      results.push(...chunkResults);
    }
    
    return results;
  }

  async getProductByGtin(gtin: string): Promise<Product | undefined> {
    const [product] = await db.select().from(products).where(eq(products.gtin, gtin));
    return product;
  }

  async getProductByUpc(upc: string): Promise<Product | undefined> {
    const [product] = await db.select().from(products).where(eq(products.upc, upc));
    return product;
  }

  async getProductByBigCommerceId(bigcommerceId: number): Promise<Product | undefined> {
    const [product] = await db.select().from(products).where(eq(products.bigcommerceId, bigcommerceId));
    return product;
  }

  async searchProducts(query: string): Promise<Product[]> {
    const searchPattern = `%${query}%`;
    return db.select().from(products).where(
      or(
        ilike(products.name, searchPattern),
        ilike(products.sku, searchPattern),
        ilike(products.description, searchPattern)
      )
    );
  }

  async searchProductByBarcode(barcode: string): Promise<Product | undefined> {
    console.log(`[Storage] Comprehensive barcode search for: ${barcode}`);
    
    // First, try exact matches on UPC and GTIN (prioritize barcode fields)
    const exactMatch = await db.select().from(products).where(
      or(
        eq(products.upc, barcode),
        eq(products.gtin, barcode)
      )
    ).limit(1);
    
    if (exactMatch.length > 0) {
      console.log(`[Storage] Found exact barcode match: ${exactMatch[0].name} (${exactMatch[0].sku})`);
      return exactMatch[0];
    }
    
    // If no exact match, try case-insensitive search (handles potential case differences)
    const caseInsensitiveMatch = await db.select().from(products).where(
      or(
        ilike(products.upc, barcode),
        ilike(products.gtin, barcode)
      )
    ).limit(1);
    
    if (caseInsensitiveMatch.length > 0) {
      console.log(`[Storage] Found case-insensitive barcode match: ${caseInsensitiveMatch[0].name} (${caseInsensitiveMatch[0].sku})`);
      return caseInsensitiveMatch[0];
    }
    
    // Finally, try SKU as fallback (some barcodes might be stored as SKU)
    const skuMatch = await db.select().from(products).where(
      eq(products.sku, barcode)
    ).limit(1);
    
    if (skuMatch.length > 0) {
      console.log(`[Storage] Found SKU match for barcode: ${skuMatch[0].name} (${skuMatch[0].sku})`);
      return skuMatch[0];
    }
    
    console.log(`[Storage] No product found for barcode: ${barcode}`);
    return undefined;
  }

  async upsertProduct(product: InsertProduct): Promise<Product> {
    const existingProduct = await this.getProductByBigCommerceId(product.bigcommerceId);
    
    // Debug logging for bin picking numbers
    if (product.binPickingNumber) {
      console.log(`[Storage] Upserting product ${product.sku} with bin: ${product.binPickingNumber}`);
    }
    
    if (existingProduct) {
      // Preserve existing bin picking number if new one is null/empty
      const updateData = {
        ...product,
        updatedAt: new Date(),
        syncVersion: sql`${products.syncVersion} + 1`
      };
      
      // CRITICAL: Don't overwrite existing bin picking number with null
      if (!product.binPickingNumber && existingProduct.binPickingNumber) {
        updateData.binPickingNumber = existingProduct.binPickingNumber;
        console.log(`[Storage] Preserving existing bin for ${product.sku}: "${existingProduct.binPickingNumber}"`);
      }
      
      // Update existing product
      const [updated] = await db
        .update(products)
        .set(updateData)
        .where(eq(products.bigcommerceId, product.bigcommerceId))
        .returning();
      
      // Verify the update
      if (product.binPickingNumber) {
        // The returned object uses different field name - check both
        const actualBin = updated.binPickingNumber;
        if (!actualBin) {
          console.error(`[Storage] ERROR: Failed to update bin for ${product.sku}. Expected: ${product.binPickingNumber}, Got: ${actualBin}`);
          console.log(`[Storage] DEBUG: Updated object keys:`, Object.keys(updated));
        }
      }
      
      return updated;
    } else {
      // Insert new product
      const [inserted] = await db.insert(products).values(product).returning();
      return inserted;
    }
  }

  async upsertProducts(productList: InsertProduct[]): Promise<Product[]> {
    const results: Product[] = [];
    
    // Process in batches to avoid overwhelming the database
    const batchSize = 50;
    for (let i = 0; i < productList.length; i += batchSize) {
      const batch = productList.slice(i, i + batchSize);
      const batchResults = await Promise.all(
        batch.map(product => this.upsertProduct(product))
      );
      results.push(...batchResults);
    }
    
    return results;
  }

  async updateProduct(id: number, updates: Partial<InsertProduct>): Promise<Product> {
    const [updated] = await db
      .update(products)
      .set({
        ...updates,
        updatedAt: new Date(),
        syncVersion: sql`${products.syncVersion} + 1`
      })
      .where(eq(products.id, id))
      .returning();
    return updated;
  }

  // Sync status operations
  async getSyncStatus(syncType: string): Promise<SyncStatus | undefined> {
    const [status] = await db
      .select()
      .from(syncStatus)
      .where(eq(syncStatus.syncType, syncType))
      .orderBy(desc(syncStatus.createdAt))
      .limit(1);
    return status;
  }

  async getLatestSyncStatus(syncType: string): Promise<SyncStatus | undefined> {
    const [status] = await db
      .select()
      .from(syncStatus)
      .where(
        and(
          eq(syncStatus.syncType, syncType),
          eq(syncStatus.status, 'completed')
        )
      )
      .orderBy(desc(syncStatus.completedAt))
      .limit(1);
    return status;
  }

  async createSyncStatus(status: InsertSyncStatus): Promise<SyncStatus> {
    const [created] = await db.insert(syncStatus).values(status).returning();
    return created;
  }

  async updateSyncStatus(id: number, updates: Partial<InsertSyncStatus>): Promise<SyncStatus> {
    const [updated] = await db
      .update(syncStatus)
      .set(updates)
      .where(eq(syncStatus.id, id))
      .returning();
    return updated;
  }

  async getActiveSyncs(): Promise<SyncStatus[]> {
    return db
      .select()
      .from(syncStatus)
      .where(eq(syncStatus.status, 'running'))
      .orderBy(desc(syncStatus.startedAt));
  }

  async cancelStuckSyncs(): Promise<number> {
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    
    const result = await db
      .update(syncStatus)
      .set({
        status: 'cancelled',
        completedAt: new Date(),
        errorMessage: 'Cancelled on startup - sync was stuck from previous session'
      })
      .where(
        and(
          eq(syncStatus.status, 'running'),
          sql`${syncStatus.startedAt} < ${oneHourAgo}`
        )
      )
      .returning();
    
    console.log(`[Storage] Cancelled ${result.length} stuck sync records older than 1 hour`);
    return result.length;
  }

  async cancelStuckFredSyncs(): Promise<void> {
    const thirtyMinutesAgo = new Date(Date.now() - 30 * 60 * 1000);
    const result = await db.execute(sql`
      UPDATE fred_sync_status
      SET sync_status = 'failed',
          last_error = 'Sync was interrupted mid-batch (server restarted). Re-trigger to sync again.',
          last_failed_sync = NOW()
      WHERE sync_status = 'syncing'
        AND (pending_response_id IS NULL OR pending_response_id = '')
        AND (current_cursor IS NULL OR current_cursor = '')
        AND last_synced_at < ${thirtyMinutesAgo}
      RETURNING data_type
    `);
    const count = (result as any).rowCount ?? 0;
    if (count > 0) {
      console.warn(`⚠️ [Fred] Stale 'syncing' status detected (no pendingResponseId or cursor, >30m old) — resetting to failed for ${count} sync type(s)`);
    }
  }
  
  // Invoice operations
  async getInvoice(id: number): Promise<Invoice | undefined> {
    const [invoice] = await db.select().from(invoices).where(eq(invoices.id, id));
    return invoice;
  }

  async getInvoiceByOrderId(orderId: string): Promise<Invoice | undefined> {
    const [invoice] = await db
      .select()
      .from(invoices)
      .where(eq(invoices.orderId, orderId))
      .limit(1);
    return invoice;
  }
  
  async getInvoiceByToken(token: string): Promise<Invoice | undefined> {
    const [invoice] = await db
      .select()
      .from(invoices)
      .where(eq(invoices.pdfToken, token))
      .limit(1);
    return invoice;
  }
  
  async getInvoices(limit: number = 100): Promise<Invoice[]> {
    return db
      .select()
      .from(invoices)
      .orderBy(desc(invoices.createdAt))
      .limit(limit);
  }
  
  async createInvoice(invoice: InsertInvoice): Promise<Invoice> {
    const [created] = await db.insert(invoices).values(invoice as any).returning();
    return created;
  }
  
  async updateInvoice(id: number, updates: Partial<InsertInvoice>): Promise<Invoice> {
    const [updated] = await db
      .update(invoices)
      .set({
        ...updates,
        updatedAt: new Date()
      } as any)
      .where(eq(invoices.id, id))
      .returning();
    return updated;
  }

  async deleteInvoice(id: number): Promise<void> {
    // First delete all related invoice jobs to avoid foreign key constraint violation
    await db.delete(invoiceJobs).where(eq(invoiceJobs.invoiceId, id));
    
    // Then delete all related invoice history records
    await db.delete(invoiceHistory).where(eq(invoiceHistory.invoiceId, id));
    
    // Finally delete the invoice itself
    await db.delete(invoices).where(eq(invoices.id, id));
  }

  async searchInvoices(params: {
    search?: string;
    sortBy?: 'createdAt' | 'orderId' | 'totalAmount' | 'paymentStatus' | 'lastSentAt';
    sortOrder?: 'asc' | 'desc';
    page?: number;
    limit?: number;
    statusFilter?: 'all' | 'paid' | 'unpaid' | 'manual';
  }): Promise<{ invoices: Invoice[]; total: number; page: number; totalPages: number }> {
    const { 
      search = '', 
      sortBy = 'createdAt', 
      sortOrder = 'desc', 
      page = 1, 
      limit = 20,
      statusFilter = 'all'
    } = params;

    // Collect WHERE conditions
    const conditions: ReturnType<typeof eq>[] = [];

    // Add search filters if provided
    if (search && search.trim()) {
      const searchTerm = `%${search.trim().toLowerCase()}%`;
      
      const searchCondition = or(
        ilike(invoices.orderId, searchTerm),
        ilike(invoices.billingEmail, searchTerm),
        ilike(sql`lower(${invoices.billingDetails}::text)`, searchTerm),
        ilike(sql`lower(${invoices.shippingDetails}::text)`, searchTerm)
      );

      if (searchCondition) {
        conditions.push(searchCondition);
      }
    }

    // Add payment status filter if not 'all'
    if (statusFilter && statusFilter !== 'all') {
      conditions.push(eq(invoices.paymentStatus, statusFilter));
    }

    // Build the final condition
    const finalCondition = conditions.length === 0 
      ? undefined 
      : conditions.length === 1 
        ? conditions[0] 
        : and(...conditions);

    // Get total count for pagination
    const countResult = finalCondition 
      ? await db.select({ count: sql<number>`count(*)` }).from(invoices).where(finalCondition)
      : await db.select({ count: sql<number>`count(*)` }).from(invoices);
    const totalCount = countResult[0].count;

    // Add sorting - for lastSentAt, nulls sort last when ascending, first when descending
    const sortColumn = {
      'createdAt': invoices.createdAt,
      'orderId': invoices.orderId,
      'totalAmount': sql`(${invoices.totals}->>'grandTotal')::numeric`,
      'paymentStatus': invoices.paymentStatus,
      'lastSentAt': sql`COALESCE(${invoices.lastSentAt}, '1970-01-01'::timestamp)`
    }[sortBy];

    const orderByColumn = sortOrder === 'asc' ? sortColumn : desc(sortColumn);

    // Add pagination
    const offset = (page - 1) * limit;

    // Execute query
    const results = finalCondition
      ? await db.select().from(invoices).where(finalCondition).orderBy(orderByColumn).limit(limit).offset(offset)
      : await db.select().from(invoices).orderBy(orderByColumn).limit(limit).offset(offset);

    // Calculate pagination info
    const totalPages = Math.ceil(totalCount / limit);

    return {
      invoices: results,
      total: totalCount,
      page,
      totalPages
    };
  }
  
  // Invoice history operations
  async createInvoiceHistory(history: InsertInvoiceHistory): Promise<InvoiceHistory> {
    const [created] = await db.insert(invoiceHistory).values(history).returning();
    return created;
  }
  
  async getInvoiceHistory(invoiceId: number): Promise<InvoiceHistory[]> {
    return db
      .select()
      .from(invoiceHistory)
      .where(eq(invoiceHistory.invoiceId, invoiceId))
      .orderBy(desc(invoiceHistory.createdAt));
  }
  
  async getInvoiceHistoryByOrderId(orderId: string): Promise<InvoiceHistory[]> {
    return db
      .select({
        id: invoiceHistory.id,
        invoiceId: invoiceHistory.invoiceId,
        action: invoiceHistory.action,
        sentTo: invoiceHistory.sentTo,
        sentCc: invoiceHistory.sentCc,
        emailStatus: invoiceHistory.emailStatus,
        emailError: invoiceHistory.emailError,
        sendgridMessageId: invoiceHistory.sendgridMessageId,
        readAt: invoiceHistory.readAt,
        readCount: invoiceHistory.readCount,
        lastReadAt: invoiceHistory.lastReadAt,
        readConfirmed: invoiceHistory.readConfirmed,
        linksClicked: invoiceHistory.linksClicked,
        timeSpentReading: invoiceHistory.timeSpentReading,
        userAgent: invoiceHistory.userAgent,
        readLocation: invoiceHistory.readLocation,
        changedFields: invoiceHistory.changedFields,
        previousValues: invoiceHistory.previousValues,
        pdfVersion: invoiceHistory.pdfVersion,
        actionDetails: invoiceHistory.actionDetails,
        ipAddress: invoiceHistory.ipAddress,
        notes: invoiceHistory.notes,
        performedBy: invoiceHistory.performedBy,
        createdAt: invoiceHistory.createdAt
      })
      .from(invoiceHistory)
      .innerJoin(invoices, eq(invoiceHistory.invoiceId, invoices.id))
      .where(eq(invoices.orderId, orderId))
      .orderBy(desc(invoiceHistory.createdAt));
  }
  
  // Invoice settings operations
  async getInvoiceSetting(key: string): Promise<InvoiceSettings | undefined> {
    const [setting] = await db
      .select()
      .from(invoiceSettings)
      .where(eq(invoiceSettings.key, key))
      .limit(1);
    return setting;
  }
  
  async setInvoiceSetting(key: string, value: any): Promise<InvoiceSettings> {
    const existing = await this.getInvoiceSetting(key);
    
    if (existing) {
      const [updated] = await db
        .update(invoiceSettings)
        .set({
          value,
          updatedAt: new Date()
        })
        .where(eq(invoiceSettings.key, key))
        .returning();
      return updated;
    } else {
      const [created] = await db
        .insert(invoiceSettings)
        .values({ key, value })
        .returning();
      return created;
    }
  }

  // Backup operations (READ-ONLY for data protection)
  async getAllOrders(): Promise<Order[]> {
    return db.select().from(orders).orderBy(desc(orders.createdAt));
  }

  async getAllInvoices(): Promise<Invoice[]> {
    return db.select().from(invoices).orderBy(desc(invoices.createdAt));
  }

  async getAllInvoiceHistory(): Promise<InvoiceHistory[]> {
    return db.select().from(invoiceHistory).orderBy(desc(invoiceHistory.createdAt));
  }

  async getAllInvoiceSettings(): Promise<InvoiceSettings[]> {
    return db.select().from(invoiceSettings).orderBy(invoiceSettings.key);
  }

  async getAllB2bQuotes(): Promise<B2bQuote[]> {
    return db.select().from(b2bQuotes).orderBy(desc(b2bQuotes.createdAt));
  }

  async getAllB2bQuoteItems(): Promise<B2bQuoteItem[]> {
    return db.select().from(b2bQuoteItems).orderBy(b2bQuoteItems.quoteId);
  }

  async getAllProducts(): Promise<Product[]> {
    return db.select().from(products).orderBy(products.sku);
  }

  async getAllPickLists(): Promise<PickList[]> {
    return db.select().from(pickLists).orderBy(desc(pickLists.createdAt));
  }

  async getAllPickListItems(): Promise<PickListItemDB[]> {
    return db.select().from(pickListItems).orderBy(pickListItems.pickListId);
  }

  async getAllSyncStatus(): Promise<SyncStatus[]> {
    return db.select().from(syncStatus).orderBy(desc(syncStatus.startedAt));
  }

  // Backup log operations
  async createBackupLog(log: InsertBackupLog): Promise<BackupLog> {
    const [created] = await db.insert(backupLogs).values(log).returning();
    return created;
  }

  async getBackupLogs(limit: number = 50): Promise<BackupLog[]> {
    return db
      .select()
      .from(backupLogs)
      .orderBy(desc(backupLogs.downloadedAt))
      .limit(limit);
  }

  // Webhook log operations
  async createWebhookLog(log: InsertWebhookLog): Promise<WebhookLog> {
    const [created] = await db.insert(webhookLogs).values(log).returning();
    return created;
  }

  async getWebhookLogs(limit: number = 100): Promise<WebhookLog[]> {
    return db
      .select()
      .from(webhookLogs)
      .orderBy(desc(webhookLogs.createdAt))
      .limit(limit);
  }

  async getWebhookLogsByOrderId(orderId: string): Promise<WebhookLog[]> {
    return db
      .select()
      .from(webhookLogs)
      .where(eq(webhookLogs.orderId, orderId))
      .orderBy(desc(webhookLogs.createdAt));
  }

  async getWebhookLogsAfterDate(afterDate: Date, limit: number = 500): Promise<WebhookLog[]> {
    return db
      .select()
      .from(webhookLogs)
      .where(gte(webhookLogs.createdAt, afterDate))
      .orderBy(desc(webhookLogs.createdAt))
      .limit(limit);
  }

  // Webhook event tracking operations
  async createWebhookEvent(event: InsertWebhookEvent): Promise<WebhookEvent> {
    const [created] = await db.insert(webhookEvents).values(event).returning();
    return created;
  }

  async getWebhookEventsByOrderId(orderId: string): Promise<WebhookEvent[]> {
    return db
      .select()
      .from(webhookEvents)
      .where(eq(webhookEvents.orderId, orderId))
      .orderBy(desc(webhookEvents.processedAt));
  }

  async getRecentWebhookEvents(orderId: string, seconds: number): Promise<WebhookEvent[]> {
    const cutoffTime = new Date(Date.now() - seconds * 1000);
    return db
      .select()
      .from(webhookEvents)
      .where(
        and(
          eq(webhookEvents.orderId, orderId),
          gte(webhookEvents.createdAt, cutoffTime)
        )
      )
      .orderBy(desc(webhookEvents.createdAt));
  }

  async getWebhookEventByHash(webhookHash: string): Promise<WebhookEvent | undefined> {
    const results = await db
      .select()
      .from(webhookEvents)
      .where(eq(webhookEvents.webhookHash, webhookHash))
      .limit(1);
    return results[0];
  }

  async updateWebhookEventStatus(webhookHash: string, orderStatus: string): Promise<void> {
    await db
      .update(webhookEvents)
      .set({ orderStatus })
      .where(eq(webhookEvents.webhookHash, webhookHash));
  }

  async updateWebhookEventInvoiceStatus(webhookHash: string, updates: { invoiceGenerated: boolean; invoiceId: number | null }): Promise<void> {
    await db
      .update(webhookEvents)
      .set({
        invoiceGenerated: updates.invoiceGenerated,
        invoiceId: updates.invoiceId
      })
      .where(eq(webhookEvents.webhookHash, webhookHash));
  }

  async hasExistingInvoiceForOrder(orderId: string): Promise<boolean> {
    const existingInvoice = await db
      .select({ id: invoices.id })
      .from(invoices)
      .where(eq(invoices.orderId, orderId))
      .limit(1);
    
    return existingInvoice.length > 0;
  }

  // Invoice backfill operations
  async getOrdersWithoutInvoices(startDate: Date, endDate: Date, limit: number = 50, offset: number = 0): Promise<Order[]> {
    console.log(`DATABASE: Finding orders without invoices between ${startDate.toISOString()} and ${endDate.toISOString()}`);
    
    // CRITICAL FIX: Add maximum order age constraint (90 days)
    // This prevents ancient orders (e.g., from 2020) from being picked up
    // just because they were modified recently in BigCommerce
    const maxAgeDate = new Date();
    maxAgeDate.setDate(maxAgeDate.getDate() - 90);
    console.log(`DATABASE: Maximum order age cutoff: ${maxAgeDate.toISOString()} (orders must be created after this date)`);
    
    // Check BOTH dateCreated AND bigcommerceModifiedAt to ensure we catch:
    // 1. New orders that haven't been modified yet (dateCreated in range)
    // 2. Older orders that were recently shipped/modified (bigcommerceModifiedAt in range)
    // BUT: Always enforce maximum age based on dateCreated to prevent ancient orders
    const ordersWithoutInvoices = await db
      .select()
      .from(orders)
      .leftJoin(invoices, eq(orders.bigcommerceOrderId, invoices.orderId))
      .where(
        and(
          // CRITICAL: Maximum age constraint - orders must be created within last 90 days
          gte(orders.dateCreated, maxAgeDate),
          or(
            // Orders created in the date range
            and(
              gte(orders.dateCreated, startDate),
              lte(orders.dateCreated, endDate)
            ),
            // OR orders modified in the date range
            and(
              gte(orders.bigcommerceModifiedAt, startDate),
              lte(orders.bigcommerceModifiedAt, endDate)
            )
          ),
          sql`${invoices.id} IS NULL` // No corresponding invoice
        )
      )
      // Order by most recently modified first, then by creation date as tiebreaker
      // This ensures recently shipped orders get priority while still catching new orders
      .orderBy(desc(orders.bigcommerceModifiedAt), desc(orders.dateCreated))
      .limit(limit)
      .offset(offset);

    // Extract only the orders from the join result
    return ordersWithoutInvoices.map(result => result.orders);
  }

  async countOrdersWithoutInvoices(startDate: Date, endDate: Date): Promise<number> {
    // CRITICAL FIX: Add maximum order age constraint (90 days) - must match getOrdersWithoutInvoices
    const maxAgeDate = new Date();
    maxAgeDate.setDate(maxAgeDate.getDate() - 90);
    
    const result = await db
      .select({ count: sql<number>`count(*)` })
      .from(orders)
      .leftJoin(invoices, eq(orders.bigcommerceOrderId, invoices.orderId))
      .where(
        and(
          // CRITICAL: Maximum age constraint - orders must be created within last 90 days
          gte(orders.dateCreated, maxAgeDate),
          or(
            // Orders created in the date range
            and(
              gte(orders.dateCreated, startDate),
              lte(orders.dateCreated, endDate)
            ),
            // OR orders modified in the date range
            and(
              gte(orders.bigcommerceModifiedAt, startDate),
              lte(orders.bigcommerceModifiedAt, endDate)
            )
          ),
          sql`${invoices.id} IS NULL` // No corresponding invoice
        )
      );

    return result[0]?.count || 0;
  }

  async getOrdersByTimeRange(startDate: Date, endDate: Date): Promise<Order[]> {
    const ordersList = await db
      .select()
      .from(orders)
      .where(
        and(
          gte(orders.createdAt, startDate),
          lte(orders.createdAt, endDate)
        )
      )
      .orderBy(desc(orders.createdAt));

    return ordersList;
  }

  async getIncompleteInvoices(limit: number = 50): Promise<Invoice[]> {
    console.log(`DATABASE: Finding incomplete invoices (missing PDF) - limit: ${limit}`);
    
    const maxAgeDate = new Date();
    maxAgeDate.setDate(maxAgeDate.getDate() - 7);
    
    const incompleteInvoices = await db
      .select()
      .from(invoices)
      .where(
        and(
          gte(invoices.createdAt, maxAgeDate),
          or(
            isNull(invoices.pdfUrl),
            eq(invoices.pdfUrl, ''),
            isNull(invoices.pdfPath),
            eq(invoices.pdfPath, '')
          )
        )
      )
      .orderBy(desc(invoices.createdAt))
      .limit(limit);
    
    console.log(`DATABASE: Found ${incompleteInvoices.length} incomplete invoices`);
    return incompleteInvoices;
  }

  async getUnsentInvoices(limit: number = 50): Promise<Invoice[]> {
    console.log(`DATABASE: Finding unsent invoices (have PDF but never sent) - limit: ${limit}`);
    
    const maxAgeDate = new Date();
    maxAgeDate.setDate(maxAgeDate.getDate() - 7);
    
    // Clear any stuck sending locks older than 5 minutes
    const lockTimeout = new Date(Date.now() - 5 * 60 * 1000);
    await db
      .update(invoices)
      .set({ sendingLockAt: null })
      .where(
        and(
          isNotNull(invoices.sendingLockAt),
          lt(invoices.sendingLockAt, lockTimeout),
          isNull(invoices.lastSentAt)
        )
      );
    
    // Find invoices with PDFs but never sent
    const unsentInvoices = await db
      .select()
      .from(invoices)
      .where(
        and(
          gte(invoices.createdAt, maxAgeDate),
          isNotNull(invoices.pdfUrl),
          sql`${invoices.pdfUrl} != ''`,
          isNotNull(invoices.pdfPath),
          sql`${invoices.pdfPath} != ''`,
          isNull(invoices.lastSentAt),
          isNull(invoices.sendingLockAt) // Not currently being processed
        )
      )
      .orderBy(desc(invoices.createdAt))
      .limit(limit);
    
    console.log(`DATABASE: Found ${unsentInvoices.length} unsent invoices`);
    return unsentInvoices;
  }

  // Pending order processing operations
  async createPendingOrder(pendingOrder: InsertPendingOrderProcessing): Promise<PendingOrderProcessing> {
    const [created] = await db.insert(pendingOrderProcessing).values(pendingOrder).returning();
    return created;
  }

  async getPendingOrderByOrderId(orderId: string): Promise<PendingOrderProcessing | undefined> {
    const [pendingOrder] = await db
      .select()
      .from(pendingOrderProcessing)
      .where(eq(pendingOrderProcessing.orderId, orderId))
      .limit(1);
    return pendingOrder;
  }

  async getPendingOrdersReadyForCheck(): Promise<PendingOrderProcessing[]> {
    const now = new Date();
    return db
      .select()
      .from(pendingOrderProcessing)
      .where(
        and(
          eq(pendingOrderProcessing.status, 'pending'),
          lte(pendingOrderProcessing.nextCheckAt, now)
        )
      )
      .orderBy(pendingOrderProcessing.nextCheckAt);
  }

  async updatePendingOrder(id: number, updates: Partial<InsertPendingOrderProcessing>): Promise<PendingOrderProcessing> {
    const [updated] = await db
      .update(pendingOrderProcessing)
      .set({
        ...updates,
        updatedAt: new Date()
      })
      .where(eq(pendingOrderProcessing.id, id))
      .returning();
    return updated;
  }

  async markPendingOrderCompleted(orderId: string, processedVia: string): Promise<void> {
    await db
      .update(pendingOrderProcessing)
      .set({
        status: 'completed',
        processedVia,
        updatedAt: new Date()
      })
      .where(eq(pendingOrderProcessing.orderId, orderId));
  }

  async deletePendingOrder(id: number): Promise<void> {
    await db.delete(pendingOrderProcessing).where(eq(pendingOrderProcessing.id, id));
  }

  // Fred POS Integration implementations
  
  // Fred sync settings methods
  async getFredSyncSettings(): Promise<FredSyncSettings | undefined> {
    const [settings] = await db
      .select()
      .from(fredSyncSettings)
      .limit(1);
    if (!settings) return settings;
    // Normalize: if syncOrderStatuses includes 'Shipped' but not 'External Delivery Completed',
    // treat 'External Delivery Completed' as equally eligible (read-time normalization, no DB write).
    if (
      settings.syncOrderStatuses &&
      settings.syncOrderStatuses.includes('Shipped') &&
      !settings.syncOrderStatuses.includes('External Delivery Completed')
    ) {
      return {
        ...settings,
        syncOrderStatuses: [...settings.syncOrderStatuses, 'External Delivery Completed'],
      };
    }
    return settings;
  }

  async updateFredSyncSettings(settings: Partial<InsertFredSyncSettings>): Promise<FredSyncSettings> {
    const existing = await this.getFredSyncSettings();
    if (existing) {
      const [updated] = await db
        .update(fredSyncSettings)
        .set({
          ...settings,
          updatedAt: new Date()
        })
        .where(eq(fredSyncSettings.id, existing.id))
        .returning();
      return updated;
    } else {
      const [created] = await db
        .insert(fredSyncSettings)
        .values(settings)
        .returning();
      return created;
    }
  }
  
  // Fred sync status methods
  async getFredSyncStatus(dataType: string): Promise<FredSyncStatus | undefined> {
    const [status] = await db
      .select()
      .from(fredSyncStatus)
      .where(eq(fredSyncStatus.dataType, dataType))
      .limit(1);
    return status;
  }

  async updateFredSyncStatus(dataType: string, updates: Partial<FredSyncStatus>): Promise<FredSyncStatus> {
    const existing = await this.getFredSyncStatus(dataType);
    if (existing) {
      const [updated] = await db
        .update(fredSyncStatus)
        .set({
          ...updates,
          updatedAt: new Date()
        })
        .where(eq(fredSyncStatus.dataType, dataType))
        .returning();
      return updated;
    } else {
      const [created] = await db
        .insert(fredSyncStatus)
        .values({
          dataType,
          ...updates
        })
        .returning();
      return created;
    }
  }

  async getAllFredSyncStatus(): Promise<FredSyncStatus[]> {
    return db
      .select()
      .from(fredSyncStatus)
      .orderBy(desc(fredSyncStatus.updatedAt));
  }
  
  // Fred items methods
  async upsertFredItems(items: Partial<FredItem>[]): Promise<void> {
    if (items.length === 0) return;
    
    for (const item of items) {
      if (!item.itemId) continue;
      
      await db
        .insert(fredItems)
        .values({
          ...item,
          itemId: item.itemId,
          syncedAt: new Date(),
          updatedAt: new Date()
        })
        .onConflictDoUpdate({
          target: fredItems.itemId,
          set: {
            ...item,
            syncedAt: new Date(),
            updatedAt: new Date()
          }
        });
    }
  }

  async getFredItemByBarcode(barcode: string): Promise<FredItem | undefined> {
    const [item] = await db
      .select()
      .from(fredItems)
      .where(eq(fredItems.barcode, barcode))
      .limit(1);
    return item;
  }

  async getFredItemBySku(sku: string): Promise<FredItem | undefined> {
    const [item] = await db
      .select()
      .from(fredItems)
      .where(eq(fredItems.sku, sku))
      .limit(1);
    return item;
  }

  async getFredItemById(itemId: number): Promise<FredItem | undefined> {
    const [item] = await db
      .select()
      .from(fredItems)
      .where(eq(fredItems.itemId, itemId))
      .limit(1);
    return item;
  }

  async getFredItemByHqId(hqId: number): Promise<FredItem | undefined> {
    const [item] = await db
      .select()
      .from(fredItems)
      .where(eq(fredItems.hqId, hqId))
      .limit(1);
    return item;
  }

  async getFredItemByAnyBarcode(barcode: string): Promise<FredItem | undefined> {
    // First check the multi-barcode table (covers secondary barcodes)
    const [barcodeRow] = await db
      .select({ itemId: fredItemBarcodes.itemId })
      .from(fredItemBarcodes)
      .where(and(eq(fredItemBarcodes.barcode, barcode), eq(fredItemBarcodes.isActive, true)))
      .limit(1);

    if (barcodeRow) {
      return this.getFredItemById(barcodeRow.itemId);
    }

    // Fallback: check primary barcode on fred_items directly
    return this.getFredItemByBarcode(barcode);
  }

  async upsertFredItemBarcodes(itemId: number, barcodes: Array<{ barcode: string; barcodeSetupId?: string; isActive?: boolean; isPrimary?: boolean }>): Promise<void> {
    if (barcodes.length === 0) return;
    for (const bc of barcodes) {
      await db
        .insert(fredItemBarcodes)
        .values({
          itemId,
          barcode: bc.barcode,
          barcodeSetupId: bc.barcodeSetupId,
          isActive: bc.isActive ?? true,
          isPrimary: bc.isPrimary ?? false,
          syncedAt: new Date()
        })
        .onConflictDoUpdate({
          target: [fredItemBarcodes.itemId, fredItemBarcodes.barcode],
          set: {
            barcodeSetupId: bc.barcodeSetupId,
            isActive: bc.isActive ?? true,
            isPrimary: bc.isPrimary ?? false,
            syncedAt: new Date()
          }
        });
    }
  }

  async getBarcodesForFredItem(itemId: number): Promise<FredItemBarcode[]> {
    return db
      .select()
      .from(fredItemBarcodes)
      .where(eq(fredItemBarcodes.itemId, itemId))
      .orderBy(desc(fredItemBarcodes.isPrimary), fredItemBarcodes.barcode);
  }

  async addFredItemBarcode(itemId: number, barcode: string, barcodeSetupId?: string): Promise<FredItemBarcode> {
    const [row] = await db
      .insert(fredItemBarcodes)
      .values({ itemId, barcode, barcodeSetupId, isActive: true, isPrimary: false, syncedAt: new Date() })
      .onConflictDoUpdate({
        target: [fredItemBarcodes.itemId, fredItemBarcodes.barcode],
        set: { isActive: true, syncedAt: new Date() }
      })
      .returning();
    return row;
  }

  async deactivateFredItemBarcode(itemId: number, barcode: string): Promise<void> {
    await db
      .update(fredItemBarcodes)
      .set({ isActive: false })
      .where(and(eq(fredItemBarcodes.itemId, itemId), eq(fredItemBarcodes.barcode, barcode)));
  }

  async searchFredItems(query: string, limit: number = 100, offset: number = 0): Promise<FredItem[]> {
    const searchCondition = or(
      ilike(fredItems.itemName, `%${query}%`),
      ilike(fredItems.description, `%${query}%`),
      ilike(fredItems.barcode, `%${query}%`),
      ilike(fredItems.sku, `%${query}%`),
      ilike(fredItems.code, `%${query}%`),
      ilike(sql<string>`cast(${fredItems.hqId} as text)`, `%${query}%`)
    );
    return db
      .select()
      .from(fredItems)
      .where(searchCondition)
      .orderBy(fredItems.itemId)
      .limit(limit)
      .offset(offset);
  }

  async countFredItemsSearch(query: string): Promise<number> {
    const searchCondition = or(
      ilike(fredItems.itemName, `%${query}%`),
      ilike(fredItems.description, `%${query}%`),
      ilike(fredItems.barcode, `%${query}%`),
      ilike(fredItems.sku, `%${query}%`),
      ilike(fredItems.code, `%${query}%`),
      ilike(sql<string>`cast(${fredItems.hqId} as text)`, `%${query}%`)
    );
    const [result] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(fredItems)
      .where(searchCondition);
    return result?.count || 0;
  }

  async getAllFredItems(limit: number = 1000, offset: number = 0): Promise<FredItem[]> {
    return db
      .select()
      .from(fredItems)
      .orderBy(fredItems.itemId)
      .limit(limit)
      .offset(offset);
  }

  async countFredItems(): Promise<number> {
    const [result] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(fredItems);
    return result?.count || 0;
  }
  
  async getFredItemsWithBcStatus(limit: number, offset: number, search?: string, bcStatus?: string): Promise<{ items: any[]; total: number }> {
    const searchConditions = search
      ? or(
          ilike(fredItems.code, `%${search}%`),
          ilike(fredItems.sku, `%${search}%`),
          ilike(fredItems.barcode, `%${search}%`),
          ilike(fredItems.itemName, `%${search}%`),
          ilike(sql<string>`cast(${fredItems.hqId} as text)`, `%${search}%`)
        )
      : undefined;

    if (bcStatus === 'in_bc') {
      const baseQuery = db
        .select({
          fredItem: fredItems,
          bcSku: products.sku,
        })
        .from(fredItems)
        .innerJoin(products, eq(fredItems.sku, products.sku));

      const countQuery = db
        .select({ count: sql<number>`count(*)::int` })
        .from(fredItems)
        .innerJoin(products, eq(fredItems.sku, products.sku));

      if (searchConditions) {
        const rows = await baseQuery.where(searchConditions).orderBy(fredItems.itemId).limit(limit).offset(offset);
        const [countResult] = await countQuery.where(searchConditions);
        return {
          items: rows.map(r => ({ ...r.fredItem, inBigCommerce: true })),
          total: countResult?.count || 0,
        };
      } else {
        const rows = await baseQuery.orderBy(fredItems.itemId).limit(limit).offset(offset);
        const [countResult] = await countQuery;
        return {
          items: rows.map(r => ({ ...r.fredItem, inBigCommerce: true })),
          total: countResult?.count || 0,
        };
      }
    } else if (bcStatus === 'not_in_bc') {
      const notInBcCondition = or(
        isNull(fredItems.sku),
        not(exists(
          db.select({ one: sql`1` }).from(products).where(eq(products.sku, fredItems.sku))
        ))
      );
      const combinedCondition = searchConditions ? and(searchConditions, notInBcCondition) : notInBcCondition;

      const rows = await db
        .select()
        .from(fredItems)
        .where(combinedCondition!)
        .orderBy(fredItems.itemId)
        .limit(limit)
        .offset(offset);

      const [countResult] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(fredItems)
        .where(combinedCondition!);

      return {
        items: rows.map(r => ({ ...r, inBigCommerce: false })),
        total: countResult?.count || 0,
      };
    } else {
      const rows = searchConditions
        ? await db.select().from(fredItems).where(searchConditions).orderBy(fredItems.itemId).limit(limit).offset(offset)
        : await db.select().from(fredItems).orderBy(fredItems.itemId).limit(limit).offset(offset);

      const [countResult] = searchConditions
        ? await db.select({ count: sql<number>`count(*)::int` }).from(fredItems).where(searchConditions)
        : await db.select({ count: sql<number>`count(*)::int` }).from(fredItems);

      const skus = rows.map(r => r.sku).filter(Boolean) as string[];
      let bcSkuSet = new Set<string>();
      if (skus.length > 0) {
        const bcProducts = await this.getProductsBySku(skus);
        bcSkuSet = new Set(bcProducts.map(p => p.sku));
      }

      return {
        items: rows.map(r => ({ ...r, inBigCommerce: r.sku ? bcSkuSet.has(r.sku) : false })),
        total: countResult?.count || 0,
      };
    }
  }

  async searchFredItemsForModal(query: string, limit: number = 20): Promise<Array<{ source: 'synced' | 'seed'; itemId?: number; code: string; barcode?: string | null; hqId?: number | null; itemName?: string | null; stockOnHand?: number | null }>> {
    const syncedCondition = or(
      ilike(fredItems.itemName, `%${query}%`),
      ilike(fredItems.barcode, `%${query}%`),
      ilike(fredItems.sku, `%${query}%`),
      ilike(fredItems.code, `%${query}%`),
      ilike(sql<string>`cast(${fredItems.hqId} as text)`, `%${query}%`)
    );

    const seedCondition = or(
      ilike(fredItemSeeds.itemName, `%${query}%`),
      ilike(fredItemSeeds.barcode, `%${query}%`),
      ilike(fredItemSeeds.code, `%${query}%`),
      ilike(sql<string>`cast(${fredItemSeeds.hqId} as text)`, `%${query}%`)
    );

    const [syncedRows, seedRows] = await Promise.all([
      db.select({
        itemId: fredItems.itemId,
        code: fredItems.code,
        barcode: fredItems.barcode,
        hqId: fredItems.hqId,
        itemName: fredItems.itemName,
        stockOnHand: fredItems.stockOnHand,
      })
      .from(fredItems)
      .where(syncedCondition)
      .orderBy(fredItems.itemId)
      .limit(limit),

      db.select({
        code: fredItemSeeds.code,
        barcode: fredItemSeeds.barcode,
        hqId: fredItemSeeds.hqId,
        itemName: fredItemSeeds.itemName,
        stockOnHand: fredItemSeeds.stockOnHand,
      })
      .from(fredItemSeeds)
      .where(seedCondition)
      .orderBy(fredItemSeeds.id)
      .limit(limit),
    ]);

    const syncedResults = syncedRows.map(r => ({ source: 'synced' as const, ...r }));
    const seedResults = seedRows.map(r => ({ source: 'seed' as const, itemId: undefined, ...r }));

    const combined: typeof syncedResults = [];
    const si = syncedResults[Symbol.iterator]();
    const di = seedResults[Symbol.iterator]();
    let sv = si.next(), dv = di.next();
    while (combined.length < limit && (!sv.done || !dv.done)) {
      if (!sv.done) { combined.push(sv.value); sv = si.next(); }
      if (!dv.done && combined.length < limit) { combined.push(dv.value as any); dv = di.next(); }
    }
    return combined;
  }

  // Fred suppliers methods
  async upsertFredSuppliers(suppliers: Partial<FredSupplier>[]): Promise<void> {
    if (suppliers.length === 0) return;
    
    for (const supplier of suppliers) {
      if (!supplier.supplierId) continue;
      
      await db
        .insert(fredSuppliers)
        .values({
          ...supplier,
          supplierId: supplier.supplierId,
          syncedAt: new Date(),
          updatedAt: new Date()
        })
        .onConflictDoUpdate({
          target: fredSuppliers.supplierId,
          set: {
            ...supplier,
            syncedAt: new Date(),
            updatedAt: new Date()
          }
        });
    }
  }

  async getFredSupplierById(supplierId: number): Promise<FredSupplier | undefined> {
    const [supplier] = await db
      .select()
      .from(fredSuppliers)
      .where(eq(fredSuppliers.supplierId, supplierId))
      .limit(1);
    return supplier;
  }

  async getAllFredSuppliers(): Promise<FredSupplier[]> {
    return db
      .select()
      .from(fredSuppliers)
      .orderBy(fredSuppliers.name);
  }
  
  // Fred stock levels methods
  async upsertFredStockLevels(stockLevels: Partial<FredStockLevel>[]): Promise<void> {
    if (stockLevels.length === 0) return;
    
    for (const stockLevel of stockLevels) {
      if (!stockLevel.itemId) continue;
      
      // Get the latest existing stock level for comparison
      const [existing] = await db
        .select()
        .from(fredStockLevels)
        .where(eq(fredStockLevels.itemId, stockLevel.itemId))
        .orderBy(desc(fredStockLevels.syncedAt))
        .limit(1);
      
      const previousLevel = existing?.stockOnHand;
      const changeAmount = stockLevel.stockOnHand && previousLevel 
        ? Number(stockLevel.stockOnHand) - Number(previousLevel) 
        : null;
      
      await db
        .insert(fredStockLevels)
        .values({
          itemId: stockLevel.itemId,
          hqId: stockLevel.hqId,
          barcode: stockLevel.barcode,
          stockOnHand: stockLevel.stockOnHand ?? "0",
          reservedStock: stockLevel.reservedStock,
          availableStock: stockLevel.availableStock ?? "0",
          previousLevel,
          changeAmount: changeAmount?.toString(),
          changeReason: stockLevel.changeReason,
          fredModifiedDate: stockLevel.fredModifiedDate,
          syncedAt: new Date()
        });
    }
  }

  async getFredStockByItemId(itemId: number): Promise<FredStockLevel | undefined> {
    const [stockLevel] = await db
      .select()
      .from(fredStockLevels)
      .where(eq(fredStockLevels.itemId, itemId))
      .orderBy(desc(fredStockLevels.syncedAt))
      .limit(1);
    return stockLevel;
  }

  async getFredLowStockItems(threshold: number): Promise<FredItem[]> {
    return db
      .select()
      .from(fredItems)
      .where(
        and(
          lte(fredItems.stockOnHand, threshold.toString()),
          eq(fredItems.isActive, true)
        )
      )
      .orderBy(fredItems.stockOnHand);
  }
  
  // Fred invoices received methods
  async upsertFredInvoicesReceived(invoices: Partial<FredInvoiceReceived>[]): Promise<void> {
    if (invoices.length === 0) return;
    
    for (const invoice of invoices) {
      if (!invoice.invoiceId) continue;
      
      await db
        .insert(fredInvoicesReceived)
        .values({
          ...invoice,
          invoiceId: invoice.invoiceId,
          syncedAt: new Date(),
          updatedAt: new Date()
        })
        .onConflictDoUpdate({
          target: fredInvoicesReceived.invoiceId,
          set: {
            ...invoice,
            syncedAt: new Date(),
            updatedAt: new Date()
          }
        });
    }
  }

  async getFredInvoicesByDateRange(startDate: Date, endDate: Date): Promise<FredInvoiceReceived[]> {
    return db
      .select()
      .from(fredInvoicesReceived)
      .where(
        and(
          gte(fredInvoicesReceived.invoiceDate, startDate),
          lte(fredInvoicesReceived.invoiceDate, endDate)
        )
      )
      .orderBy(desc(fredInvoicesReceived.invoiceDate));
  }

  async getFredInvoicesBySupplierId(supplierId: number): Promise<FredInvoiceReceived[]> {
    return db
      .select()
      .from(fredInvoicesReceived)
      .where(eq(fredInvoicesReceived.supplierId, supplierId))
      .orderBy(desc(fredInvoicesReceived.invoiceDate));
  }
  
  // Fred departments and categories methods
  async upsertFredDepartments(departments: Partial<FredDepartment>[]): Promise<void> {
    if (departments.length === 0) return;
    
    for (const department of departments) {
      if (!department.departmentId) continue;
      
      await db
        .insert(fredDepartments)
        .values({
          ...department,
          departmentId: department.departmentId,
          syncedAt: new Date()
        })
        .onConflictDoUpdate({
          target: fredDepartments.departmentId,
          set: {
            ...department,
            syncedAt: new Date()
          }
        });
    }
  }

  async upsertFredCategories(categories: Partial<FredCategory>[]): Promise<void> {
    if (categories.length === 0) return;
    
    for (const category of categories) {
      if (!category.categoryId) continue;
      
      await db
        .insert(fredCategories)
        .values({
          ...category,
          categoryId: category.categoryId,
          syncedAt: new Date()
        })
        .onConflictDoUpdate({
          target: fredCategories.categoryId,
          set: {
            ...category,
            syncedAt: new Date()
          }
        });
    }
  }

  async getAllFredDepartments(): Promise<FredDepartment[]> {
    return db
      .select()
      .from(fredDepartments)
      .orderBy(fredDepartments.departmentName);
  }

  async getAllFredCategories(): Promise<FredCategory[]> {
    return db
      .select()
      .from(fredCategories)
      .orderBy(fredCategories.categoryName);
  }
  
  // Fred rebates methods
  async upsertFredRebates(rebates: Partial<FredRebate>[]): Promise<void> {
    if (rebates.length === 0) return;
    
    for (const rebate of rebates) {
      if (!rebate.itemRebateId || !rebate.itemId) continue;
      
      const rebateData = {
        itemRebateId: rebate.itemRebateId,
        itemId: rebate.itemId,
        appCatHqId: rebate.appCatHqId,
        startDate: rebate.startDate,
        endDate: rebate.endDate,
        rebateAmount: rebate.rebateAmount,
        rebateType: rebate.rebateType,
        fredModifiedDate: rebate.fredModifiedDate,
        syncedAt: new Date()
      };
      
      await db
        .insert(fredRebates)
        .values(rebateData)
        .onConflictDoUpdate({
          target: fredRebates.itemRebateId,
          set: {
            itemId: rebate.itemId,
            appCatHqId: rebate.appCatHqId,
            startDate: rebate.startDate,
            endDate: rebate.endDate,
            rebateAmount: rebate.rebateAmount,
            rebateType: rebate.rebateType,
            fredModifiedDate: rebate.fredModifiedDate,
            syncedAt: new Date()
          }
        });
    }
  }

  async getActiveFredRebates(): Promise<FredRebate[]> {
    const now = new Date();
    return db
      .select()
      .from(fredRebates)
      .where(
        and(
          lte(fredRebates.startDate, now),
          gte(fredRebates.endDate, now)
        )
      )
      .orderBy(fredRebates.itemId);
  }
  
  // Fred SKU mappings methods
  async createFredSkuMapping(mapping: InsertFredSkuMapping): Promise<FredSkuMapping> {
    const [created] = await db
      .insert(fredSkuMappings)
      .values({
        ...mapping,
        mappedAt: new Date(),
        createdAt: new Date(),
        updatedAt: new Date()
      })
      .returning();
    return created;
  }

  async updateFredSkuMapping(id: number, updates: Partial<InsertFredSkuMapping>): Promise<FredSkuMapping> {
    const [updated] = await db
      .update(fredSkuMappings)
      .set({
        ...updates,
        updatedAt: new Date()
      })
      .where(eq(fredSkuMappings.id, id))
      .returning();
    return updated;
  }

  async getFredSkuMapping(bigcommerceSku: string): Promise<FredSkuMapping | undefined> {
    const [mapping] = await db
      .select()
      .from(fredSkuMappings)
      .where(eq(fredSkuMappings.bigcommerceSku, bigcommerceSku))
      .limit(1);
    return mapping;
  }

  async getUnmappedFredSkus(limit: number = 100): Promise<string[]> {
    // Get orders with items that don't have mappings
    const unmappedSkusResult = await db
      .selectDistinct({ sku: orders.items })
      .from(orders)
      .leftJoin(fredSkuMappings, sql`false`) // We'll handle the join logic manually
      .where(
        sql`NOT EXISTS (
          SELECT 1 FROM ${fredSkuMappings} 
          WHERE ${fredSkuMappings.bigcommerceSku} = ANY(
            SELECT jsonb_array_elements(${orders.items}) ->> 'sku'
          )
        )`
      )
      .limit(limit);
    
    // Extract unique SKUs from the JSON items
    const uniqueSkus = new Set<string>();
    for (const row of unmappedSkusResult) {
      if (row.sku && Array.isArray(row.sku)) {
        for (const item of row.sku as any[]) {
          if (item.sku && !uniqueSkus.has(item.sku)) {
            uniqueSkus.add(item.sku);
            if (uniqueSkus.size >= limit) break;
          }
        }
        if (uniqueSkus.size >= limit) break;
      }
    }
    
    return Array.from(uniqueSkus);
  }

  async searchFredSkuMappings(query: string): Promise<FredSkuMapping[]> {
    return db
      .select()
      .from(fredSkuMappings)
      .where(
        or(
          ilike(fredSkuMappings.bigcommerceSku, `%${query}%`),
          ilike(fredSkuMappings.fredBarcode, `%${query}%`),
          ilike(fredSkuMappings.notes, `%${query}%`)
        )
      )
      .orderBy(desc(fredSkuMappings.updatedAt));
  }
  
  // Fred order sync logs methods
  async createFredOrderSyncLog(log: InsertFredOrderSyncLog): Promise<FredOrderSyncLog> {
    const [created] = await db
      .insert(fredOrderSyncLogs)
      .values({
        ...log,
        createdAt: new Date(),
        updatedAt: new Date()
      })
      .returning();
    return created;
  }

  async updateFredOrderSyncLog(id: number, updates: Partial<InsertFredOrderSyncLog>): Promise<FredOrderSyncLog> {
    const [updated] = await db
      .update(fredOrderSyncLogs)
      .set({
        ...updates,
        updatedAt: new Date()
      })
      .where(eq(fredOrderSyncLogs.id, id))
      .returning();
    return updated;
  }

  async getFredOrderSyncLogByOrderId(orderId: string): Promise<FredOrderSyncLog | undefined> {
    const [log] = await db
      .select()
      .from(fredOrderSyncLogs)
      .where(eq(fredOrderSyncLogs.bigcommerceOrderId, orderId))
      .orderBy(desc(fredOrderSyncLogs.createdAt))
      .limit(1);
    return log;
  }

  async getFredOrderSyncLogsByOrderIds(orderIds: string[]): Promise<Map<string, FredOrderSyncLog>> {
    if (orderIds.length === 0) return new Map();
    const logs = await db
      .select()
      .from(fredOrderSyncLogs)
      .where(inArray(fredOrderSyncLogs.bigcommerceOrderId, orderIds))
      .orderBy(desc(fredOrderSyncLogs.createdAt));
    const map = new Map<string, FredOrderSyncLog>();
    for (const log of logs) {
      if (!map.has(log.bigcommerceOrderId)) {
        map.set(log.bigcommerceOrderId, log);
      }
    }
    return map;
  }

  async getEligibleFredOrders(params: {
    statuses: string[];
    minOrderId?: number | null;
    syncFromDate?: string | null;
    limit: number;
    offset: number;
    search?: string;
  }): Promise<{ orders: Order[]; total: number }> {
    const { statuses, minOrderId, syncFromDate, limit, offset, search } = params;

    const conditions: any[] = [];

    if (search) {
      const searchTerm = `%${search}%`;
      conditions.push(
        or(
          ilike(orders.bigcommerceOrderId, searchTerm),
          ilike(orders.customerName, searchTerm)
        )
      );
    } else {
      if (statuses.length > 0) {
        conditions.push(inArray(orders.orderStatus, statuses));
      }
      if (minOrderId !== null && minOrderId !== undefined) {
        conditions.push(sql`CAST(${orders.bigcommerceOrderId} AS INTEGER) >= ${minOrderId}`);
      } else if (syncFromDate) {
        conditions.push(gte(orders.dateCreated, new Date(syncFromDate)));
      }
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const [countResult, rows] = await Promise.all([
      db.select({ count: sql<number>`COUNT(*)` }).from(orders).where(where),
      db.select().from(orders).where(where).orderBy(desc(orders.dateCreated)).limit(limit).offset(offset),
    ]);

    return {
      orders: rows,
      total: Number(countResult[0]?.count ?? 0),
    };
  }

  async getFredSuccessSyncLogByOrderId(orderId: string): Promise<FredOrderSyncLog | undefined> {
    const [log] = await db
      .select()
      .from(fredOrderSyncLogs)
      .where(
        and(
          eq(fredOrderSyncLogs.bigcommerceOrderId, orderId),
          eq(fredOrderSyncLogs.syncStatus, 'success')
        )
      )
      .orderBy(desc(fredOrderSyncLogs.createdAt))
      .limit(1);
    return log;
  }

  async getFredOrderSyncLogs(limit: number = 100, status?: string): Promise<FredOrderSyncLog[]> {
    if (status) {
      // Only return orders where the LATEST log entry matches the requested status.
      // We find the max ID per order (IDs are serial/monotonic, so max = most recent),
      // then filter those rows by status.
      const latestIds = await db
        .select({ id: sql<number>`MAX(${fredOrderSyncLogs.id})` })
        .from(fredOrderSyncLogs)
        .groupBy(fredOrderSyncLogs.bigcommerceOrderId);
      const ids = latestIds.map(r => r.id).filter((id): id is number => id != null);
      if (ids.length === 0) return [];
      return db
        .select()
        .from(fredOrderSyncLogs)
        .where(and(inArray(fredOrderSyncLogs.id, ids), eq(fredOrderSyncLogs.syncStatus, status)))
        .orderBy(desc(fredOrderSyncLogs.createdAt))
        .limit(limit);
    }
    
    return db
      .select()
      .from(fredOrderSyncLogs)
      .orderBy(desc(fredOrderSyncLogs.createdAt))
      .limit(limit);
  }

  async getFredOrderSyncErrors(limit: number = 50): Promise<FredOrderSyncLog[]> {
    // Only return orders where the LATEST log entry is 'failed' (not superseded by a retry).
    const latestIds = await db
      .select({ id: sql<number>`MAX(${fredOrderSyncLogs.id})` })
      .from(fredOrderSyncLogs)
      .groupBy(fredOrderSyncLogs.bigcommerceOrderId);
    const ids = latestIds.map(r => r.id).filter((id): id is number => id != null);
    if (ids.length === 0) return [];
    return db
      .select()
      .from(fredOrderSyncLogs)
      .where(and(inArray(fredOrderSyncLogs.id, ids), eq(fredOrderSyncLogs.syncStatus, 'failed')))
      .orderBy(desc(fredOrderSyncLogs.createdAt))
      .limit(limit);
  }

  async getFredOrderSyncLogById(id: number): Promise<FredOrderSyncLog | undefined> {
    const [log] = await db
      .select()
      .from(fredOrderSyncLogs)
      .where(eq(fredOrderSyncLogs.id, id))
      .limit(1);
    return log;
  }

  async deleteFredOrderSyncLog(id: number): Promise<void> {
    await db
      .delete(fredOrderSyncLogs)
      .where(eq(fredOrderSyncLogs.id, id));
  }
  
  // Fred manual review queue methods
  async createFredManualReviewItem(item: InsertFredManualReviewQueue): Promise<FredManualReviewQueue> {
    const [created] = await db
      .insert(fredManualReviewQueue)
      .values(item as any)
      .returning();
    return created;
  }

  async updateFredManualReviewItem(id: number, updates: Partial<InsertFredManualReviewQueue>): Promise<FredManualReviewQueue> {
    const [updated] = await db
      .update(fredManualReviewQueue)
      .set({
        ...updates,
        updatedAt: new Date()
      } as any)
      .where(eq(fredManualReviewQueue.id, id))
      .returning();
    return updated;
  }

  async getFredManualReviewQueue(status?: string): Promise<FredManualReviewQueue[]> {
    if (status) {
      return db
        .select()
        .from(fredManualReviewQueue)
        .where(eq(fredManualReviewQueue.reviewStatus, status))
        .orderBy(desc(fredManualReviewQueue.priority), fredManualReviewQueue.createdAt);
    }
    
    return db
      .select()
      .from(fredManualReviewQueue)
      .orderBy(desc(fredManualReviewQueue.priority), fredManualReviewQueue.createdAt);
  }

  async getFredManualReviewByOrderId(orderId: string): Promise<FredManualReviewQueue | undefined> {
    const [item] = await db
      .select()
      .from(fredManualReviewQueue)
      .where(eq(fredManualReviewQueue.bigcommerceOrderId, orderId))
      .limit(1);
    return item;
  }

  async resolveFredManualReviewItem(id: number, resolvedBy: string, notes?: string): Promise<void> {
    await db
      .update(fredManualReviewQueue)
      .set({
        reviewStatus: 'resolved',
        resolvedBy,
        resolvedAt: new Date(),
        resolutionNotes: notes,
        updatedAt: new Date()
      })
      .where(eq(fredManualReviewQueue.id, id));
  }
  
  // Fred catalogue reset
  async getFredCatalogueCounts(): Promise<{ fredItems: number; fredSuppliers: number; fredItemBarcodes: number; fredStockLevels: number; fredSkuMappings: number }> {
    const [itemCount] = await db.select({ count: sql<number>`count(*)::int` }).from(fredItems);
    const [supplierCount] = await db.select({ count: sql<number>`count(*)::int` }).from(fredSuppliers);
    const [barcodeCount] = await db.select({ count: sql<number>`count(*)::int` }).from(fredItemBarcodes);
    const [stockCount] = await db.select({ count: sql<number>`count(*)::int` }).from(fredStockLevels);
    const [skuCount] = await db.select({ count: sql<number>`count(*)::int` }).from(fredSkuMappings);
    return {
      fredItems: itemCount.count,
      fredSuppliers: supplierCount.count,
      fredItemBarcodes: barcodeCount.count,
      fredStockLevels: stockCount.count,
      fredSkuMappings: skuCount.count,
    };
  }

  async resetFredCatalogue(): Promise<{ fredItems: number; fredSuppliers: number; fredItemBarcodes: number; fredStockLevels: number; fredSkuMappings: number }> {
    return await db.transaction(async (tx) => {
      const [itemCount] = await tx.select({ count: sql<number>`count(*)::int` }).from(fredItems);
      const [supplierCount] = await tx.select({ count: sql<number>`count(*)::int` }).from(fredSuppliers);
      const [barcodeCount] = await tx.select({ count: sql<number>`count(*)::int` }).from(fredItemBarcodes);
      const [stockCount] = await tx.select({ count: sql<number>`count(*)::int` }).from(fredStockLevels);
      const [skuCount] = await tx.select({ count: sql<number>`count(*)::int` }).from(fredSkuMappings);

      await tx.execute(sql`TRUNCATE TABLE fred_item_barcodes, fred_stock_levels, fred_sku_mappings, fred_items, fred_suppliers`);

      // Reset record counts in sync status so the UI reflects 0 immediately
      for (const dataType of ['items', 'suppliers', 'stock']) {
        await tx.update(fredSyncStatus)
          .set({ recordCount: 0 })
          .where(eq(fredSyncStatus.dataType, dataType));
      }

      return {
        fredItems: itemCount.count,
        fredSuppliers: supplierCount.count,
        fredItemBarcodes: barcodeCount.count,
        fredStockLevels: stockCount.count,
        fredSkuMappings: skuCount.count,
      };
    });
  }

  async resetFredItems(): Promise<{ fredItems: number; fredItemBarcodes: number }> {
    return await db.transaction(async (tx) => {
      const [itemCount] = await tx.select({ count: sql<number>`count(*)::int` }).from(fredItems);
      const [barcodeCount] = await tx.select({ count: sql<number>`count(*)::int` }).from(fredItemBarcodes);

      await tx.execute(sql`TRUNCATE TABLE fred_item_barcodes, fred_items`);

      await tx.update(fredSyncStatus)
        .set({ recordCount: 0 })
        .where(eq(fredSyncStatus.dataType, 'items'));

      return {
        fredItems: itemCount.count,
        fredItemBarcodes: barcodeCount.count,
      };
    });
  }

  // Fred item seeds methods
  async upsertFredItemSeeds(seeds: InsertFredItemSeed[]): Promise<void> {
    if (seeds.length === 0) return;
    const BATCH = 200;
    for (let i = 0; i < seeds.length; i += BATCH) {
      const batch = seeds.slice(i, i + BATCH);
      await db
        .insert(fredItemSeeds)
        .values(batch)
        .onConflictDoUpdate({
          target: fredItemSeeds.code,
          set: {
            hqId: sql`EXCLUDED.hq_id`,
            barcode: sql`EXCLUDED.barcode`,
            itemName: sql`EXCLUDED.item_name`,
            retailPrice: sql`EXCLUDED.retail_price`,
            costPrice: sql`EXCLUDED.cost_price`,
            stockOnHand: sql`EXCLUDED.stock_on_hand`,
            department: sql`EXCLUDED.department`,
            itemType: sql`EXCLUDED.item_type`,
            primaryVendorName: sql`EXCLUDED.primary_vendor_name`,
            primaryVendorCode: sql`EXCLUDED.primary_vendor_code`,
            fredCreatedDate: sql`EXCLUDED.fred_created_date`,
            fredModifiedDate: sql`EXCLUDED.fred_modified_date`,
            lastSold: sql`EXCLUDED.last_sold`,
            appCatLinked: sql`EXCLUDED.app_cat_linked`,
          }
        });
    }
  }

  async getFredItemSeedStats(): Promise<{ total: number; resolved: number; unresolved: number }> {
    const [row] = await db
      .select({
        total: sql<number>`count(*)::int`,
        resolved: sql<number>`count(*) filter (where is_resolved = true)::int`,
        unresolved: sql<number>`count(*) filter (where is_resolved = false)::int`,
      })
      .from(fredItemSeeds);
    return row ?? { total: 0, resolved: 0, unresolved: 0 };
  }

  async getUnresolvedFredItemSeeds(limit = 100, offset = 0): Promise<FredItemSeed[]> {
    return db
      .select()
      .from(fredItemSeeds)
      .where(eq(fredItemSeeds.isResolved, false))
      .orderBy(fredItemSeeds.id)
      .limit(limit)
      .offset(offset);
  }

  async markFredItemSeedResolved(code: string, resolvedItemId: number): Promise<void> {
    await db
      .update(fredItemSeeds)
      .set({ isResolved: true, resolvedItemId, resolvedAt: new Date() })
      .where(and(eq(fredItemSeeds.code, code), eq(fredItemSeeds.isResolved, false)));
  }

  async reconcileFredItemSeeds(items: Array<{ itemId: number; hqId: number | null; barcode: string | null }>): Promise<number> {
    if (items.length === 0) return 0;
    let resolved = 0;
    const now = new Date();

    // Primary pass: match by hqId
    const hqItems = items.filter(i => i.hqId != null);
    if (hqItems.length > 0) {
      const hqIds = hqItems.map(i => i.hqId as number);
      const matchingSeeds = await db
        .select({ id: fredItemSeeds.id, code: fredItemSeeds.code, hqId: fredItemSeeds.hqId })
        .from(fredItemSeeds)
        .where(and(
          eq(fredItemSeeds.isResolved, false),
          inArray(fredItemSeeds.hqId, hqIds)
        ));
      for (const seed of matchingSeeds) {
        const matchItem = hqItems.find(i => i.hqId === seed.hqId);
        if (matchItem) {
          await db.update(fredItemSeeds)
            .set({ isResolved: true, resolvedItemId: matchItem.itemId, resolvedAt: now })
            .where(eq(fredItemSeeds.id, seed.id));
          resolved++;
        }
      }
    }

    // Secondary pass: match by barcode (only for seeds with null hqId)
    const barcodeItems = items.filter(i => i.barcode);
    if (barcodeItems.length > 0) {
      const barcodes = barcodeItems.map(i => i.barcode as string);
      const matchingSeeds = await db
        .select({ id: fredItemSeeds.id, barcode: fredItemSeeds.barcode })
        .from(fredItemSeeds)
        .where(and(
          eq(fredItemSeeds.isResolved, false),
          isNull(fredItemSeeds.hqId),
          isNotNull(fredItemSeeds.barcode),
          inArray(fredItemSeeds.barcode, barcodes)
        ));
      for (const seed of matchingSeeds) {
        const matchItem = barcodeItems.find(i => i.barcode === seed.barcode);
        if (matchItem) {
          await db.update(fredItemSeeds)
            .set({ isResolved: true, resolvedItemId: matchItem.itemId, resolvedAt: now })
            .where(eq(fredItemSeeds.id, seed.id));
          resolved++;
        }
      }
    }

    return resolved;
  }

  async getFredItemSeedByCode(code: string): Promise<FredItemSeed | undefined> {
    const [seed] = await db
      .select()
      .from(fredItemSeeds)
      .where(eq(fredItemSeeds.code, code))
      .limit(1);
    return seed;
  }

  async getFredItemSeedByBarcode(barcode: string): Promise<FredItemSeed | undefined> {
    const [seed] = await db
      .select()
      .from(fredItemSeeds)
      .where(eq(fredItemSeeds.barcode, barcode))
      .limit(1);
    return seed;
  }

  // Fred purchase orders methods
  async upsertFredPurchaseOrders(orders: Partial<FredPurchaseOrder>[]): Promise<void> {
    if (orders.length === 0) return;
    
    for (const order of orders) {
      if (!order.purchaseOrderId) continue;
      
      await db
        .insert(fredPurchaseOrders)
        .values({
          ...order,
          purchaseOrderId: order.purchaseOrderId,
          syncedAt: new Date()
        })
        .onConflictDoUpdate({
          target: fredPurchaseOrders.purchaseOrderId,
          set: {
            ...order,
            syncedAt: new Date()
          }
        });
    }
  }

  async getFredPurchaseOrderById(purchaseOrderId: number): Promise<FredPurchaseOrder | undefined> {
    const [order] = await db
      .select()
      .from(fredPurchaseOrders)
      .where(eq(fredPurchaseOrders.purchaseOrderId, purchaseOrderId))
      .limit(1);
    return order;
  }

  async getFredPurchaseOrdersBySupplierId(supplierId: number): Promise<FredPurchaseOrder[]> {
    return db
      .select()
      .from(fredPurchaseOrders)
      .where(eq(fredPurchaseOrders.supplierId, supplierId))
      .orderBy(desc(fredPurchaseOrders.createdDate));
  }
  
  // CloudTalk integration methods
  async createCloudTalkContact(contact: InsertCloudTalkContact): Promise<CloudTalkContact> {
    const [newContact] = await db
      .insert(cloudtalkContacts)
      .values(contact)
      .returning();
    return newContact;
  }

  async updateCloudTalkContact(id: number, updates: Partial<InsertCloudTalkContact>): Promise<CloudTalkContact> {
    const [updated] = await db
      .update(cloudtalkContacts)
      .set({
        ...updates,
        updatedAt: new Date()
      })
      .where(eq(cloudtalkContacts.id, id))
      .returning();
    return updated;
  }

  async getCloudTalkContactByCloudTalkId(cloudtalkContactId: string): Promise<CloudTalkContact | undefined> {
    const [contact] = await db
      .select()
      .from(cloudtalkContacts)
      .where(eq(cloudtalkContacts.cloudtalkContactId, cloudtalkContactId))
      .limit(1);
    return contact;
  }

  async getCloudTalkContactByPhone(phoneNumber: string): Promise<CloudTalkContact | undefined> {
    const [contact] = await db
      .select()
      .from(cloudtalkContacts)
      .where(eq(cloudtalkContacts.customerPhone, phoneNumber))
      .limit(1);
    return contact;
  }

  async getCloudTalkContactByEmail(email: string): Promise<CloudTalkContact | undefined> {
    if (!email) return undefined;
    const [contact] = await db
      .select()
      .from(cloudtalkContacts)
      .where(eq(cloudtalkContacts.customerEmail, email))
      .limit(1);
    return contact;
  }

  async createCloudTalkInteraction(interaction: InsertCloudTalkInteraction): Promise<CloudTalkInteraction> {
    const [newInteraction] = await db
      .insert(cloudtalkInteractions)
      .values(interaction)
      .returning();
    return newInteraction;
  }

  async getCloudTalkInteractionsByOrderId(orderId: string): Promise<CloudTalkInteraction[]> {
    return db
      .select()
      .from(cloudtalkInteractions)
      .where(eq(cloudtalkInteractions.bigcommerceOrderId, orderId))
      .orderBy(desc(cloudtalkInteractions.createdAt));
  }

  async getCloudTalkInteractionsByPhone(phoneNumber: string): Promise<CloudTalkInteraction[]> {
    return db
      .select()
      .from(cloudtalkInteractions)
      .where(eq(cloudtalkInteractions.phoneNumber, phoneNumber))
      .orderBy(desc(cloudtalkInteractions.createdAt));
  }

  async getCloudTalkInteractionsCount(phoneNumber: string): Promise<number> {
    const result = await db
      .select({ count: sql<number>`cast(count(*) as integer)` })
      .from(cloudtalkInteractions)
      .where(eq(cloudtalkInteractions.phoneNumber, phoneNumber));
    return result[0]?.count || 0;
  }

  async getRecentCloudTalkInteractions(limit: number): Promise<CloudTalkInteraction[]> {
    return db
      .select()
      .from(cloudtalkInteractions)
      .orderBy(desc(cloudtalkInteractions.createdAt))
      .limit(limit);
  }

  async getCloudTalkSetting(key: string): Promise<CloudTalkSettings | undefined> {
    const [setting] = await db
      .select()
      .from(cloudtalkSettings)
      .where(eq(cloudtalkSettings.key, key))
      .limit(1);
    return setting;
  }

  async setCloudTalkSetting(key: string, value: any, description?: string): Promise<CloudTalkSettings> {
    const existing = await this.getCloudTalkSetting(key);
    
    if (existing) {
      const [updated] = await db
        .update(cloudtalkSettings)
        .set({
          value,
          description,
          updatedAt: new Date()
        })
        .where(eq(cloudtalkSettings.key, key))
        .returning();
      return updated;
    }
    
    const [newSetting] = await db
      .insert(cloudtalkSettings)
      .values({
        key,
        value,
        description
      })
      .returning();
    return newSetting;
  }

  // FRED POS Reconciliation methods
  async createFredReconciliationRun(run: InsertFredReconciliationRun): Promise<FredReconciliationRun> {
    const [newRun] = await db
      .insert(fredReconciliationRuns)
      .values(run)
      .returning();
    return newRun;
  }

  async getFredReconciliationRun(id: number): Promise<FredReconciliationRun | undefined> {
    const [run] = await db
      .select()
      .from(fredReconciliationRuns)
      .where(eq(fredReconciliationRuns.id, id))
      .limit(1);
    return run;
  }

  async getFredReconciliationRuns(limit: number = 50, offset: number = 0): Promise<FredReconciliationRun[]> {
    return db
      .select()
      .from(fredReconciliationRuns)
      .orderBy(desc(fredReconciliationRuns.createdAt))
      .limit(limit)
      .offset(offset);
  }

  async createFredReconciliationResults(results: InsertFredReconciliationResult[]): Promise<void> {
    if (results.length === 0) return;
    
    // Batch inserts to avoid "Maximum call stack size exceeded" with large datasets
    const BATCH_SIZE = 500;
    for (let i = 0; i < results.length; i += BATCH_SIZE) {
      const batch = results.slice(i, i + BATCH_SIZE);
      await db.insert(fredReconciliationResults).values(batch as any);
    }
  }

  async getFredReconciliationResults(runId: number): Promise<FredReconciliationResult[]> {
    return db
      .select()
      .from(fredReconciliationResults)
      .where(eq(fredReconciliationResults.runId, runId))
      .orderBy(desc(fredReconciliationResults.flaggedForReview), fredReconciliationResults.bigcommerceOrderId);
  }

  async getOrdersByDateRangeAndStatus(startDate: Date, endDate: Date, statuses: string[]): Promise<Order[]> {
    return db
      .select()
      .from(orders)
      .where(
        and(
          gte(orders.dateCreated, startDate),
          lte(orders.dateCreated, endDate),
          inArray(orders.orderStatus, statuses)
        )
      )
      .orderBy(orders.dateCreated);
  }
  
  // Click & Collect operations
  async getClickCollectOrders(status?: string): Promise<ClickCollectOrder[]> {
    const query = db.select().from(clickCollectOrders);
    
    if (status) {
      return query.where(eq(clickCollectOrders.status, status))
        .orderBy(desc(clickCollectOrders.createdAt));
    }
    
    return query.orderBy(desc(clickCollectOrders.createdAt));
  }
  
  async getAllClickCollectOrders(): Promise<ClickCollectOrder[]> {
    return this.getClickCollectOrders();
  }
  
  async getClickCollectOrder(id: number): Promise<ClickCollectOrder | undefined> {
    const [order] = await db
      .select()
      .from(clickCollectOrders)
      .where(eq(clickCollectOrders.id, id));
    return order;
  }
  
  async getClickCollectOrderByBigCommerceId(bigcommerceOrderId: string): Promise<ClickCollectOrder | undefined> {
    const [order] = await db
      .select()
      .from(clickCollectOrders)
      .where(eq(clickCollectOrders.bigcommerceOrderId, bigcommerceOrderId));
    return order;
  }
  
  async createClickCollectOrder(order: InsertClickCollectOrder): Promise<ClickCollectOrder> {
    const [newOrder] = await db
      .insert(clickCollectOrders)
      .values(order)
      .returning();
    return newOrder;
  }
  
  async updateClickCollectOrder(id: number, updates: Partial<InsertClickCollectOrder>): Promise<ClickCollectOrder> {
    const [updatedOrder] = await db
      .update(clickCollectOrders)
      .set({
        ...updates,
        updatedAt: new Date()
      })
      .where(eq(clickCollectOrders.id, id))
      .returning();
    return updatedOrder;
  }
  
  async searchClickCollectOrders(query: string): Promise<ClickCollectOrder[]> {
    return db
      .select()
      .from(clickCollectOrders)
      .where(
        or(
          ilike(clickCollectOrders.orderNumber, `%${query}%`),
          ilike(clickCollectOrders.customerName, `%${query}%`),
          ilike(clickCollectOrders.customerPhone, `%${query}%`)
        )
      )
      .orderBy(desc(clickCollectOrders.createdAt));
  }
  
  // Click & Collect activity operations
  async createClickCollectActivity(activity: InsertClickCollectActivity): Promise<ClickCollectActivity> {
    const [newActivity] = await db
      .insert(clickCollectActivities)
      .values(activity as any)
      .returning();
    return newActivity;
  }
  
  async getClickCollectActivities(orderId: number): Promise<ClickCollectActivity[]> {
    return db
      .select()
      .from(clickCollectActivities)
      .where(eq(clickCollectActivities.orderId, orderId))
      .orderBy(desc(clickCollectActivities.timestamp));
  }
  
  async getClickCollectActivitiesByOrderId(orderId: number): Promise<ClickCollectActivity[]> {
    return this.getClickCollectActivities(orderId);
  }
  
  // Click & Collect SMS template operations
  async getClickCollectSmsTemplates(): Promise<ClickCollectSmsTemplate[]> {
    return db
      .select()
      .from(clickCollectSmsTemplates)
      .where(eq(clickCollectSmsTemplates.isActive, true))
      .orderBy(clickCollectSmsTemplates.triggerDay);
  }
  
  async getAllClickCollectSMSTemplates(): Promise<ClickCollectSmsTemplate[]> {
    return db
      .select()
      .from(clickCollectSmsTemplates)
      .orderBy(clickCollectSmsTemplates.triggerDay);
  }
  
  async getClickCollectSmsTemplate(id: number): Promise<ClickCollectSmsTemplate | undefined> {
    const [template] = await db
      .select()
      .from(clickCollectSmsTemplates)
      .where(eq(clickCollectSmsTemplates.id, id));
    return template;
  }
  
  async createClickCollectSmsTemplate(template: InsertClickCollectSmsTemplate): Promise<ClickCollectSmsTemplate> {
    const [newTemplate] = await db
      .insert(clickCollectSmsTemplates)
      .values(template)
      .returning();
    return newTemplate;
  }
  
  async createClickCollectSMSTemplate(template: InsertClickCollectSmsTemplate): Promise<ClickCollectSmsTemplate> {
    return this.createClickCollectSmsTemplate(template);
  }
  
  async updateClickCollectSmsTemplate(id: number, updates: Partial<InsertClickCollectSmsTemplate>): Promise<ClickCollectSmsTemplate> {
    const [updatedTemplate] = await db
      .update(clickCollectSmsTemplates)
      .set({
        ...updates,
        updatedAt: new Date()
      })
      .where(eq(clickCollectSmsTemplates.id, id))
      .returning();
    return updatedTemplate;
  }
  
  async updateClickCollectSMSTemplate(id: number, updates: Partial<InsertClickCollectSmsTemplate>): Promise<ClickCollectSmsTemplate> {
    return this.updateClickCollectSmsTemplate(id, updates);
  }
  
  async deleteClickCollectSmsTemplate(id: number): Promise<void> {
    await db.delete(clickCollectSmsTemplates).where(eq(clickCollectSmsTemplates.id, id));
  }
  
  async deleteClickCollectSMSTemplate(id: number): Promise<void> {
    return this.deleteClickCollectSmsTemplate(id);
  }
  
  // Click & Collect SMS log operations
  async createClickCollectSmsLog(log: InsertClickCollectSmsLog): Promise<ClickCollectSmsLog> {
    const [newLog] = await db
      .insert(clickCollectSmsLog)
      .values(log)
      .returning();
    return newLog;
  }
  
  async getClickCollectSmsLogs(orderId: number): Promise<ClickCollectSmsLog[]> {
    return db
      .select()
      .from(clickCollectSmsLog)
      .where(eq(clickCollectSmsLog.orderId, orderId))
      .orderBy(desc(clickCollectSmsLog.sentAt));
  }
  
  async getAllClickCollectSmsLogs(limit: number = 100): Promise<ClickCollectSmsLog[]> {
    return db
      .select()
      .from(clickCollectSmsLog)
      .orderBy(desc(clickCollectSmsLog.sentAt))
      .limit(limit);
  }
  
  async updateClickCollectSmsLog(id: number, updates: Partial<InsertClickCollectSmsLog>): Promise<ClickCollectSmsLog> {
    const [updatedLog] = await db
      .update(clickCollectSmsLog)
      .set(updates)
      .where(eq(clickCollectSmsLog.id, id))
      .returning();
    return updatedLog;
  }
  
  // Click & Collect signature operations
  async createClickCollectSignature(signature: InsertClickCollectSignature): Promise<ClickCollectSignature> {
    const [newSignature] = await db
      .insert(clickCollectSignatures)
      .values(signature)
      .returning();
    return newSignature;
  }
  
  async getClickCollectSignature(orderId: number): Promise<ClickCollectSignature | undefined> {
    const [signature] = await db
      .select()
      .from(clickCollectSignatures)
      .where(eq(clickCollectSignatures.orderId, orderId))
      .orderBy(desc(clickCollectSignatures.signedAt))
      .limit(1);
    return signature;
  }
  
  async getClickCollectSignatureByOrderId(orderId: number): Promise<ClickCollectSignature | undefined> {
    return this.getClickCollectSignature(orderId);
  }
  
  // Click & Collect automation rules operations
  async getClickCollectAutomationRules(): Promise<ClickCollectAutomationRule[]> {
    return db.select().from(clickCollectAutomationRules).orderBy(clickCollectAutomationRules.id);
  }

  async getClickCollectAutomationRule(ruleKey: string): Promise<ClickCollectAutomationRule | undefined> {
    const [rule] = await db
      .select()
      .from(clickCollectAutomationRules)
      .where(eq(clickCollectAutomationRules.ruleKey, ruleKey));
    return rule;
  }

  async upsertClickCollectAutomationRule(rule: InsertClickCollectAutomationRule): Promise<ClickCollectAutomationRule> {
    const existing = await this.getClickCollectAutomationRule(rule.ruleKey);
    if (existing) {
      const [updated] = await db
        .update(clickCollectAutomationRules)
        .set({ ...rule, updatedAt: new Date() })
        .where(eq(clickCollectAutomationRules.ruleKey, rule.ruleKey))
        .returning();
      return updated;
    }
    const [created] = await db
      .insert(clickCollectAutomationRules)
      .values(rule)
      .returning();
    return created;
  }

  async updateClickCollectAutomationRule(id: number, updates: Partial<InsertClickCollectAutomationRule>): Promise<ClickCollectAutomationRule> {
    const [updated] = await db
      .update(clickCollectAutomationRules)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(clickCollectAutomationRules.id, id))
      .returning();
    return updated;
  }

  // Order status change audit log operations
  async createOrderStatusChange(change: InsertOrderStatusChange): Promise<OrderStatusChange> {
    const [newChange] = await db
      .insert(orderStatusChanges)
      .values(change as any)
      .returning();
    return newChange;
  }
  
  async getOrderStatusChanges(orderId: string, limit: number = 50): Promise<OrderStatusChange[]> {
    return db
      .select()
      .from(orderStatusChanges)
      .where(eq(orderStatusChanges.orderId, orderId))
      .orderBy(desc(orderStatusChanges.createdAt))
      .limit(limit);
  }
  
  async getRecentOrderStatusChanges(limit: number = 100): Promise<OrderStatusChange[]> {
    return db
      .select()
      .from(orderStatusChanges)
      .orderBy(desc(orderStatusChanges.createdAt))
      .limit(limit);
  }

  async getStatusUpdateRules(): Promise<StatusUpdateRule[]> {
    return db
      .select()
      .from(statusUpdateRules)
      .orderBy(statusUpdateRules.sortOrder);
  }

  async getStatusUpdateRule(ruleKey: string): Promise<StatusUpdateRule | undefined> {
    const [rule] = await db
      .select()
      .from(statusUpdateRules)
      .where(eq(statusUpdateRules.ruleKey, ruleKey));
    return rule;
  }

  async getStatusUpdateRuleById(id: number): Promise<StatusUpdateRule | undefined> {
    const [rule] = await db
      .select()
      .from(statusUpdateRules)
      .where(eq(statusUpdateRules.id, id));
    return rule;
  }

  async upsertStatusUpdateRule(rule: InsertStatusUpdateRule): Promise<StatusUpdateRule> {
    const existing = await this.getStatusUpdateRule(rule.ruleKey);
    if (existing) {
      const [updated] = await db
        .update(statusUpdateRules)
        .set({ ...rule, updatedAt: new Date() })
        .where(eq(statusUpdateRules.id, existing.id))
        .returning();
      return updated;
    }
    const [created] = await db
      .insert(statusUpdateRules)
      .values(rule)
      .returning();
    return created;
  }

  async updateStatusUpdateRule(id: number, updates: Partial<InsertStatusUpdateRule>): Promise<StatusUpdateRule> {
    const [updated] = await db
      .update(statusUpdateRules)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(statusUpdateRules.id, id))
      .returning();
    return updated;
  }

  async createStatusUpdateRuleLog(log: InsertStatusUpdateRuleLog): Promise<StatusUpdateRuleLog> {
    const [created] = await db
      .insert(statusUpdateRuleLogs)
      .values(log)
      .returning();
    return created;
  }

  async getStatusUpdateRuleLogs(filters?: { ruleId?: number; orderId?: string; limit?: number }): Promise<StatusUpdateRuleLog[]> {
    const conditions = [];
    if (filters?.ruleId) {
      conditions.push(eq(statusUpdateRuleLogs.ruleId, filters.ruleId));
    }
    if (filters?.orderId) {
      conditions.push(eq(statusUpdateRuleLogs.orderId, filters.orderId));
    }

    let query = db
      .select()
      .from(statusUpdateRuleLogs)
      .orderBy(desc(statusUpdateRuleLogs.executedAt))
      .limit(filters?.limit || 100);

    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }

    return query;
  }

  async getAppConfig(key: string): Promise<string | null> {
    const rows = await db
      .select()
      .from(appConfig)
      .where(eq(appConfig.key, key))
      .limit(1);
    return rows[0]?.value ?? null;
  }

  async setAppConfig(key: string, value: string): Promise<void> {
    await db
      .insert(appConfig)
      .values({ key, value, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: appConfig.key,
        set: { value, updatedAt: new Date() },
      });
  }

  async getPartialOrders(params: {
    dateStart: Date;
    dateEnd: Date;
    page: number;
    pageSize: number;
    search?: string;
    shippingMethod?: string;
    fulfillmentStatus?: string;
    sortField: string;
    sortDirection: string;
    skuOrderIds?: string[];
    b2bOrderIds?: string[];
  }): Promise<{ data: PartialOrderRow[]; total: number }> {
    const {
      dateStart,
      dateEnd,
      page,
      pageSize,
      search,
      shippingMethod,
      fulfillmentStatus,
      sortField,
      sortDirection,
      skuOrderIds,
      b2bOrderIds,
    } = params;

    const offset = (page - 1) * pageSize;

    // Whitelist-validated sort column - prevents SQL injection
    const sortColMap: Record<string, ReturnType<typeof sql.raw>> = {
      orderId: sql.raw('CAST(ll.order_id AS BIGINT)'),
      customerName: sql.raw('o.customer_name'),
      createdAt: sql.raw('o.created_at'),
      lastUpdated: sql.raw('ll.timestamp'),
      progress: sql.raw(`(
        SELECT COALESCE(SUM((item->>'scanned')::numeric + (item->>'manual')::numeric), 0) /
               NULLIF(SUM((item->>'expected')::numeric), 0)
        FROM jsonb_array_elements(ll.items::jsonb) AS item
      )`),
      orderTotal: sql.raw('CAST(o.order_total AS NUMERIC)'),
    };

    const sortCol = sortColMap[sortField] || sql.raw('o.created_at');
    const sortDirRaw = sortDirection === 'asc' ? sql.raw('ASC') : sql.raw('DESC');

    // Build filter conditions using Drizzle sql template literals for safe parameterization
    const conditions: ReturnType<typeof sql>[] = [
      sql`o.order_status IS NOT NULL`,
      sql`o.order_status != ''`,
      sql`o.created_at >= ${dateStart}`,
      sql`o.created_at <= ${dateEnd}`,
    ];

    if (fulfillmentStatus && fulfillmentStatus !== 'all') {
      if (fulfillmentStatus === 'active') {
        // 'active' means partial + incomplete — orders that need attention (excludes auto-created 'new')
        conditions.push(sql`ll.status IN ('partial', 'incomplete')`);
      } else {
        conditions.push(sql`ll.status = ${fulfillmentStatus}`);
      }
    }
    if (shippingMethod && shippingMethod !== 'all') {
      conditions.push(sql`o.shipping_method = ${shippingMethod}`);
    }
    // SKU search and text search are mutually exclusive: SKU search takes precedence
    if (skuOrderIds && skuOrderIds.length > 0) {
      // Safely bind array as values via sql.join
      const idPlaceholders = sql.join(skuOrderIds.map(id => sql`${id}`), sql`, `);
      conditions.push(sql`ll.order_id IN (${idPlaceholders})`);
    } else if (search && search.trim()) {
      const searchPattern = `%${search.trim()}%`;
      conditions.push(sql`(o.customer_name ILIKE ${searchPattern} OR ll.order_id ILIKE ${searchPattern})`);
    }
    // b2bOrderIds: defined means B2B filter is active (even if empty = return 0 rows)
    if (b2bOrderIds !== undefined) {
      if (b2bOrderIds.length === 0) {
        // B2B filter active but no B2B orders exist — force zero results
        conditions.push(sql`1 = 0`);
      } else {
        const idPlaceholders = sql.join(b2bOrderIds.map(id => sql`${id}`), sql`, `);
        conditions.push(sql`ll.order_id IN (${idPlaceholders})`);
      }
    }

    const whereClause = sql.join(conditions, sql` AND `);

    const dataQuery = sql`
      WITH latest_logs AS (
        SELECT DISTINCT ON (order_id)
          id, order_id, status, timestamp, items, notes, completed_by
        FROM fulfillment_logs
        ORDER BY order_id, timestamp DESC
      )
      SELECT
        ll.id,
        ll.order_id,
        ll.status,
        ll.timestamp,
        ll.items,
        ll.notes,
        ll.completed_by,
        o.id AS order_db_id,
        o.bigcommerce_order_id,
        o.customer_name,
        o.order_status,
        o.created_at AS order_created_at,
        o.last_synced_at AS order_updated_at,
        o.order_total,
        o.shipping_method,
        o.communication_status,
        o.items AS order_items
      FROM latest_logs ll
      JOIN orders o ON o.bigcommerce_order_id = ll.order_id
      WHERE ll.status IN ('partial', 'incomplete', 'new')
      AND o.order_status NOT IN ('Cancelled', 'Declined', 'Refunded', 'Partially Refunded', 'Manual Verification Required')
      AND ${whereClause}
      ORDER BY ${sortCol} ${sortDirRaw} NULLS LAST
      LIMIT ${pageSize} OFFSET ${offset}
    `;

    const countQuery = sql`
      WITH latest_logs AS (
        SELECT DISTINCT ON (order_id)
          id, order_id, status, timestamp, items, notes, completed_by
        FROM fulfillment_logs
        ORDER BY order_id, timestamp DESC
      )
      SELECT COUNT(*) AS total
      FROM latest_logs ll
      JOIN orders o ON o.bigcommerce_order_id = ll.order_id
      WHERE ll.status IN ('partial', 'incomplete', 'new')
      AND o.order_status NOT IN ('Cancelled', 'Declined', 'Refunded', 'Partially Refunded', 'Manual Verification Required')
      AND ${whereClause}
    `;

    const [dataResult, countResult] = await Promise.all([
      db.execute(dataQuery),
      db.execute(countQuery),
    ]);

    const rows = (dataResult as { rows: Record<string, unknown>[] }).rows ?? (dataResult as unknown as Record<string, unknown>[]);
    const countRows = (countResult as { rows: Record<string, unknown>[] }).rows ?? (countResult as unknown as Record<string, unknown>[]);
    const total = parseInt(String(countRows[0]?.total ?? 0), 10);

    const data: PartialOrderRow[] = rows.map((row: Record<string, unknown>) => ({
      id: row.id as number,
      orderId: row.order_id as string,
      status: row.status as string,
      timestamp: row.timestamp as Date,
      items: typeof row.items === 'string' ? JSON.parse(row.items) : (row.items ?? []),
      notes: (row.notes as string | null) ?? null,
      completedBy: (row.completed_by as string | null) ?? null,
      orderData: {
        id: row.order_db_id as number,
        bigcommerceOrderId: row.bigcommerce_order_id as string,
        customerName: (row.customer_name as string | null) ?? null,
        orderStatus: (row.order_status as string | null) ?? null,
        createdAt: row.order_created_at as Date,
        updatedAt: (row.order_updated_at as Date | null) ?? null,
        orderTotal: (row.order_total as string | null) ?? null,
        shippingMethod: (row.shipping_method as string | null) ?? null,
        communicationStatus: (row.communication_status as string | null) ?? null,
        items: typeof row.order_items === 'string' ? JSON.parse(row.order_items) : (row.order_items ?? []),
      },
    }));

    return { data, total };
  }

  async getSkuSummary(params: {
    dateStart: Date;
    dateEnd: Date;
    logStatuses?: string[];
  }): Promise<SkuSummaryRow[]> {
    const { dateStart, dateEnd, logStatuses = ['partial', 'incomplete', 'new'] } = params;

    // Validate statuses to prevent SQL injection (only allow known values)
    const allowed = new Set(['partial', 'incomplete', 'new']);
    const safeStatuses = logStatuses.filter(s => allowed.has(s));
    const statusList = safeStatuses.length > 0 ? safeStatuses : ['partial', 'incomplete', 'new'];

    // Query: for each order whose latest fulfillment log is in the requested statuses,
    // explode the order items and the log items to compute remaining quantity per SKU.
    // Only include orders created within the date range with a valid order status.
    const query = sql`
      WITH latest_logs AS (
        SELECT DISTINCT ON (order_id)
          order_id, status, items AS log_items
        FROM fulfillment_logs
        ORDER BY order_id, timestamp DESC
      ),
      active_orders AS (
        SELECT
          ll.order_id,
          ll.status       AS log_status,
          ll.log_items,
          o.created_at,
          o.order_status,
          o.shipping_method,
          o.items         AS order_items
        FROM latest_logs ll
        JOIN orders o ON o.bigcommerce_order_id = ll.order_id
        WHERE ll.status IN (${sql.join(statusList.map(s => sql`${s}`), sql`, `)})
          AND o.created_at >= ${dateStart}
          AND o.created_at <= ${dateEnd}
          AND o.order_status IS NOT NULL
          AND o.order_status != ''
          AND NOT (
            o.order_status ILIKE 'Shipped'
            AND o.shipping_method ~* 'geat.?2.?go'
          )
      ),
      order_items_expanded AS (
        SELECT
          ao.order_id,
          ao.order_status,
          oi->>'sku'       AS sku,
          oi->>'name'      AS product_name,
          (oi->>'quantity')::numeric AS expected_qty,
          COALESCE(
            (
              SELECT
                COALESCE((li->>'scanned')::numeric, 0)
                + COALESCE((li->>'manual')::numeric, 0)
              FROM jsonb_array_elements(
                CASE
                  WHEN jsonb_typeof(ao.log_items::jsonb) = 'array' THEN ao.log_items::jsonb
                  ELSE '[]'::jsonb
                END
              ) li
              WHERE LOWER(li->>'sku') = LOWER(oi->>'sku')
              LIMIT 1
            ),
            0
          ) AS fulfilled_qty,
          COALESCE(
            (
              SELECT li->>'manualOrderFlag'
              FROM jsonb_array_elements(
                CASE
                  WHEN jsonb_typeof(ao.log_items::jsonb) = 'array' THEN ao.log_items::jsonb
                  ELSE '[]'::jsonb
                END
              ) li
              WHERE LOWER(li->>'sku') = LOWER(oi->>'sku')
              LIMIT 1
            ),
            NULL
          ) AS manual_order_flag,
          NULL::text AS bin_picking_number
        FROM active_orders ao,
             jsonb_array_elements(ao.order_items::jsonb) AS oi
        WHERE oi->>'sku' IS NOT NULL AND oi->>'sku' != ''
      ),
      remaining AS (
        SELECT *,
          GREATEST(0, expected_qty - fulfilled_qty) AS remaining_qty
        FROM order_items_expanded
      ),
      sku_agg AS (
        SELECT
          sku,
          MAX(product_name) AS product_name,
          SUM(remaining_qty) AS quantity,
          array_agg(DISTINCT order_id) AS order_ids,
          array_agg(DISTINCT order_status) FILTER (WHERE order_status IS NOT NULL) AS bc_statuses,
          COUNT(*) FILTER (WHERE manual_order_flag = 'needs-ordering') AS flag_needs_ordering,
          COUNT(*) FILTER (WHERE manual_order_flag = 'ordered') AS flag_ordered,
          COUNT(*) FILTER (WHERE manual_order_flag = 'dropship') AS flag_dropship,
          COUNT(*) FILTER (WHERE manual_order_flag IS NULL OR manual_order_flag NOT IN ('needs-ordering','ordered','dropship')) AS flag_none
        FROM remaining
        WHERE remaining_qty > 0
        GROUP BY sku
      )
      SELECT
        s.sku,
        s.product_name,
        s.quantity,
        s.order_ids,
        s.bc_statuses,
        s.flag_needs_ordering,
        s.flag_ordered,
        s.flag_dropship,
        s.flag_none,
        p.bin_picking_number
      FROM sku_agg s
      LEFT JOIN (SELECT DISTINCT ON (sku) sku, bin_picking_number FROM products ORDER BY sku, id) p ON p.sku = s.sku
      ORDER BY s.quantity DESC
    `;

    const result = await db.execute(query);
    const rows = (result as { rows: Record<string, unknown>[] }).rows ?? (result as unknown as Record<string, unknown>[]);

    return rows.map((row: Record<string, unknown>) => {
      const flagNeedsOrdering = Number(row.flag_needs_ordering ?? 0);
      const flagOrdered = Number(row.flag_ordered ?? 0);
      const flagDropship = Number(row.flag_dropship ?? 0);
      const flagNone = Number(row.flag_none ?? 0);

      const activeFlags = [
        flagNeedsOrdering > 0 ? 'needs-ordering' : null,
        flagOrdered > 0 ? 'ordered' : null,
        flagDropship > 0 ? 'dropship' : null,
      ].filter(Boolean);

      let manualOrderFlag: SkuSummaryRow['manualOrderFlag'] = null;
      if (activeFlags.length > 1) {
        manualOrderFlag = 'mixed';
      } else if (flagNeedsOrdering > 0) {
        manualOrderFlag = 'needs-ordering';
      } else if (flagOrdered > 0) {
        manualOrderFlag = 'ordered';
      } else if (flagDropship > 0) {
        manualOrderFlag = 'dropship';
      }

      const hasManualOrderFlag = manualOrderFlag !== null;

      const orderIdsRaw = row.order_ids;
      const orderIds: string[] = Array.isArray(orderIdsRaw) ? orderIdsRaw.map(String) : [];

      const bcStatusesRaw = row.bc_statuses;
      const bcStatuses: string[] = Array.isArray(bcStatusesRaw) ? bcStatusesRaw.filter(Boolean).map(String) : [];

      return {
        sku: row.sku as string,
        productName: (row.product_name as string | null) ?? `Unknown Product (${row.sku})`,
        quantity: Number(row.quantity ?? 0),
        orderIds,
        binPickingNumber: (row.bin_picking_number as string | null) ?? null,
        manualOrderFlag,
        hasManualOrderFlag,
        flagCounts: {
          'needs-ordering': flagNeedsOrdering,
          'ordered': flagOrdered,
          'dropship': flagDropship,
          'none': flagNone,
        },
        bcStatuses,
      } satisfies SkuSummaryRow;
    });
  }

  async getSkuOrderDetails(params: {
    sku: string;
    dateStart: Date;
    dateEnd: Date;
  }): Promise<SkuOrderDetail[]> {
    const { sku, dateStart, dateEnd } = params;

    const query = sql`
      WITH latest_logs AS (
        SELECT DISTINCT ON (order_id)
          id, order_id, status, timestamp, items AS log_items, completed_by
        FROM fulfillment_logs
        ORDER BY order_id, timestamp DESC
      )
      SELECT
        ll.id AS log_id,
        ll.order_id,
        ll.timestamp,
        ll.log_items,
        o.customer_name,
        o.items AS order_items
      FROM latest_logs ll
      JOIN orders o ON o.bigcommerce_order_id = ll.order_id
      WHERE ll.status IN ('partial', 'incomplete', 'new')
        AND o.created_at >= ${dateStart}
        AND o.created_at <= ${dateEnd}
        AND o.order_status IS NOT NULL
        AND o.order_status != ''
        AND NOT (
          o.order_status ILIKE 'Shipped'
          AND o.shipping_method ~* 'geat.?2.?go'
        )
        AND EXISTS (
          SELECT 1
          FROM jsonb_array_elements(o.items::jsonb) oi
          WHERE oi->>'sku' = ${sku}
        )
      ORDER BY ll.timestamp DESC
    `;

    const result = await db.execute(query);
    const rows = (result as { rows: Record<string, unknown>[] }).rows ?? (result as unknown as Record<string, unknown>[]);

    return rows.map((row: Record<string, unknown>) => {
      const orderItemsRaw = typeof row.order_items === 'string'
        ? JSON.parse(row.order_items)
        : (row.order_items ?? []) as any[];
      const logItemsRaw = typeof row.log_items === 'string'
        ? JSON.parse(row.log_items)
        : (row.log_items ?? []) as any[];

      const items = (Array.isArray(orderItemsRaw) ? orderItemsRaw : []).map((oi: any) => {
        const expectedQty = Number(oi.quantity ?? 0);
        const logItem = Array.isArray(logItemsRaw)
          ? logItemsRaw.find((li: any) => li.sku === oi.sku)
          : null;
        const fulfilledQty = logItem
          ? (Number(logItem.scanned ?? 0) + Number(logItem.manual ?? 0))
          : 0;
        const remainingQty = Math.max(0, expectedQty - fulfilledQty);
        return {
          sku: oi.sku as string,
          name: (oi.name as string) ?? '',
          expectedQty,
          fulfilledQty,
          remainingQty,
          progress: expectedQty > 0 ? (fulfilledQty / expectedQty) * 100 : 0,
          manualOrderFlag: logItem?.manualOrderFlag ?? null,
        };
      });

      const totalItems = items.length;
      const completedItems = items.filter(i => i.remainingQty === 0).length;

      return {
        orderId: row.order_id as string,
        logId: row.log_id as number,
        timestamp: row.timestamp as Date,
        customerName: (row.customer_name as string | null) ?? 'Unknown Customer',
        items,
        totalItems,
        completedItems,
      } satisfies SkuOrderDetail;
    });
  }
}

export const storage = new DatabaseStorage();
