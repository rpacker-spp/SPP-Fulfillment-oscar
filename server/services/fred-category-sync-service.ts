import { storage } from '../storage';
import { FredApiClient } from './fred-api-client';
import { FredDepartment, FredCategory } from '@shared/schema';

export class FredCategorySyncService {
  private apiClient: FredApiClient | null = null;
  private isRunning = false;

  constructor() {
    console.log('📁 Fred Category/Department Sync Service initialized');
  }

  async initialize(): Promise<void> {
    const settings = await storage.getFredSyncSettings();
    if (settings && settings.fredApiKey) {
      this.apiClient = FredApiClient.fromSettings(settings);
    }
  }

  async syncCategoriesAndDepartments(forceFullSync = false): Promise<{
    success: boolean;
    departmentsProcessed: number;
    categoriesProcessed: number;
    error?: string;
  }> {
    if (this.isRunning) {
      return { 
        success: false, 
        departmentsProcessed: 0,
        categoriesProcessed: 0,
        error: 'Sync already in progress' 
      };
    }

    this.isRunning = true;
    const startTime = Date.now();
    let departmentsProcessed = 0;
    let categoriesProcessed = 0;

    try {
      await this.initialize();
      if (!this.apiClient) {
        throw new Error('Fred API client not initialized - missing API key');
      }

      const syncStatus = await storage.getFredSyncStatus('categories');
      
      let lastUpdated: string | undefined;
      if (!forceFullSync && syncStatus?.lastSuccessfulSync) {
        lastUpdated = FredApiClient.formatDate(syncStatus.lastSuccessfulSync);
      }

      await storage.updateFredSyncStatus('categories', {
        syncStatus: 'syncing',
        lastSyncedAt: new Date()
      });

      // Sync Departments first
      console.log(`📁 Fetching Fred departments${lastUpdated ? ` updated since ${lastUpdated}` : ' (full sync)'}`);
      
      const departmentResponse = await this.apiClient.getDepartmentsAsync({
        lastUpdated
      });

      if (departmentResponse.data && Array.isArray(departmentResponse.data)) {
        const departments = departmentResponse.data;
        console.log(`📊 Received ${departments.length} departments from Fred`);

        const transformedDepartments: Partial<FredDepartment>[] = departments.map(dept => ({
          departmentId: dept.departmentId,
          departmentName: dept.departmentName || dept.name,
          departmentCode: dept.departmentCode || dept.code,
          description: dept.description,
          appCatHqId: dept.appCatHqId,
          isActive: dept.isActive !== false,
          fredModifiedDate: dept.modifiedDate ? new Date(dept.modifiedDate) : undefined,
          syncedAt: new Date()
        }));

        await storage.upsertFredDepartments(transformedDepartments);
        departmentsProcessed = departments.length;
      }

      // Then sync Categories
      console.log(`📁 Fetching Fred categories${lastUpdated ? ` updated since ${lastUpdated}` : ' (full sync)'}`);
      
      const categoryResponse = await this.apiClient.getCategoriesAsync({
        lastUpdated
      });

      if (categoryResponse.data && Array.isArray(categoryResponse.data)) {
        const categories = categoryResponse.data;
        console.log(`📊 Received ${categories.length} categories from Fred`);

        const transformedCategories: Partial<FredCategory>[] = categories.map(cat => ({
          categoryId: cat.categoryId,
          categoryName: cat.categoryName || cat.name,
          categoryCode: cat.categoryCode || cat.code,
          departmentId: cat.departmentId,
          parentCategoryId: cat.parentCategoryId,
          description: cat.description,
          appCatHqId: cat.appCatHqId,
          isActive: cat.isActive !== false,
          fredModifiedDate: cat.modifiedDate ? new Date(cat.modifiedDate) : undefined,
          syncedAt: new Date()
        }));

        await storage.upsertFredCategories(transformedCategories);
        categoriesProcessed = categories.length;
      }

      const duration = Date.now() - startTime;
      await storage.updateFredSyncStatus('categories', {
        syncStatus: 'success',
        lastSuccessfulSync: new Date(),
        recordCount: departmentsProcessed + categoriesProcessed,
        syncDuration: duration,
        lastError: null
      });

      console.log(`✅ Fred category sync completed: ${departmentsProcessed} departments, ${categoriesProcessed} categories in ${duration}ms`);

      return { 
        success: true, 
        departmentsProcessed,
        categoriesProcessed
      };

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error('❌ Fred category sync failed:', errorMessage);

      await storage.updateFredSyncStatus('categories', {
        syncStatus: 'failed',
        lastFailedSync: new Date(),
        lastError: errorMessage,
        syncDuration: Date.now() - startTime
      });

      return { 
        success: false, 
        departmentsProcessed: 0,
        categoriesProcessed: 0,
        error: errorMessage 
      };
    } finally {
      this.isRunning = false;
    }
  }

  async isReady(): Promise<boolean> {
    const settings = await storage.getFredSyncSettings();
    return !!(settings?.fredApiKey && settings?.categorySyncEnabled);
  }
}

export const fredCategorySyncService = new FredCategorySyncService();