import { storage } from '../storage';
import { FredApiClient } from './fred-api-client';
import { FredSupplier } from '@shared/schema';

export class FredSupplierSyncService {
  private apiClient: FredApiClient | null = null;
  private isRunning = false;

  constructor() {
    console.log('🏢 Fred Supplier Sync Service initialized');
  }

  async initialize(): Promise<void> {
    const settings = await storage.getFredSyncSettings();
    if (settings && settings.fredApiKey) {
      this.apiClient = FredApiClient.fromSettings(settings);
    }
  }

  async syncSuppliers(forceFullSync = false): Promise<{
    success: boolean;
    suppliersProcessed: number;
    error?: string;
  }> {
    if (this.isRunning) {
      return { 
        success: false, 
        suppliersProcessed: 0, 
        error: 'Sync already in progress' 
      };
    }

    this.isRunning = true;
    const startTime = Date.now();

    try {
      await this.initialize();
      if (!this.apiClient) {
        throw new Error('Fred API client not initialized - missing API key');
      }

      const syncStatus = await storage.getFredSyncStatus('suppliers');
      
      let lastUpdated: string | undefined;
      if (!forceFullSync && syncStatus?.lastSuccessfulSync) {
        lastUpdated = FredApiClient.formatDate(syncStatus.lastSuccessfulSync);
      }

      await storage.updateFredSyncStatus('suppliers', {
        syncStatus: 'syncing',
        lastSyncedAt: new Date()
      });

      console.log(`🏢 Fetching Fred suppliers${lastUpdated ? ` updated since ${lastUpdated}` : ' (full sync)'}`);

      const response = await this.apiClient.getSuppliersAsync({
        lastUpdated
      });

      if (!response.data || !Array.isArray(response.data)) {
        throw new Error('Invalid response from Fred API');
      }

      const suppliers = response.data;
      console.log(`📊 Received ${suppliers.length} suppliers from Fred`);

      // Transform and upsert suppliers
      const transformedSuppliers: Partial<FredSupplier>[] = suppliers.map(supplier => ({
        supplierId: supplier.supplierId,
        appCatHqId: supplier.appCatHqId,
        name: supplier.name,
        code: supplier.code,
        abn: supplier.abn,
        
        // Contact information
        addressLine1: supplier.addressLine1,
        addressLine2: supplier.addressLine2,
        city: supplier.city || supplier.addressCity,
        state: supplier.state || supplier.addressState,
        postCode: supplier.postCode || supplier.addressPostCode,
        email: supplier.email,
        phoneNumber: supplier.phoneNumber,
        faxNumber: supplier.faxNumber,
        
        // Settings
        applyTax: supplier.applyTax !== false,
        isManufacturer: supplier.isManufacturer || false,
        isTransfer: supplier.isTransfer || false,
        isActive: !supplier.inActive,
        isGatewaySupported: supplier.isGatewaySupported || false,
        minimumOrderAmount: supplier.minimumOrderAmount?.toString(),
        
        remarks: supplier.remarks,
        fredModifiedDate: supplier.modifiedDate ? new Date(supplier.modifiedDate) : undefined,
        syncedAt: new Date()
      }));

      await storage.upsertFredSuppliers(transformedSuppliers);

      const duration = Date.now() - startTime;
      await storage.updateFredSyncStatus('suppliers', {
        syncStatus: 'success',
        lastSuccessfulSync: new Date(),
        recordCount: suppliers.length,
        syncDuration: duration,
        lastError: null
      });

      console.log(`✅ Fred supplier sync completed: ${suppliers.length} suppliers in ${duration}ms`);

      return { 
        success: true, 
        suppliersProcessed: suppliers.length 
      };

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error('❌ Fred supplier sync failed:', errorMessage);

      await storage.updateFredSyncStatus('suppliers', {
        syncStatus: 'failed',
        lastFailedSync: new Date(),
        lastError: errorMessage,
        syncDuration: Date.now() - startTime
      });

      return { 
        success: false, 
        suppliersProcessed: 0, 
        error: errorMessage 
      };
    } finally {
      this.isRunning = false;
    }
  }

  async isReady(): Promise<boolean> {
    const settings = await storage.getFredSyncSettings();
    return !!(settings?.fredApiKey && settings?.supplierSyncEnabled);
  }
}

export const fredSupplierSyncService = new FredSupplierSyncService();