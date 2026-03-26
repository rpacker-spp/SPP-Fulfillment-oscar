import { storage } from "../storage";
import { 
  type InsertProduct, 
  type InsertSyncStatus, 
  type SyncStatus 
} from "@shared/schema";
import { db } from "../db";
import { sql } from "drizzle-orm";

interface BigCommerceConfig {
  storeHash: string;
  accessToken: string;
}

interface RateLimitInfo {
  remaining: number;
  resetTime: number;
  windowMs: number;
}

class VariantSyncService {
  private bigcommerceConfig: BigCommerceConfig;
  private isRunning = false;
  private currentSyncId: number | null = null;
  private lastSyncedPage = 0;
  private totalPages = 0;

  constructor() {
    this.bigcommerceConfig = {
      storeHash: process.env.BIGCOMMERCE_STORE_HASH || "",
      accessToken: process.env.BIGCOMMERCE_ACCESS_TOKEN || "",
    };
  }

  // Timeout-protected DB operation wrapper
  private async withDbTimeout<T>(operation: Promise<T>, timeoutMs: number = 5000, operationName: string = 'DB operation'): Promise<T | null> {
    let timeoutId: NodeJS.Timeout | undefined;
    
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => reject(new Error(`${operationName} timeout after ${timeoutMs}ms`)), timeoutMs);
    });

    try {
      const result = await Promise.race([operation, timeoutPromise]);
      if (timeoutId) clearTimeout(timeoutId);
      return result;
    } catch (error) {
      if (timeoutId) clearTimeout(timeoutId);
      if ((error as Error).message.includes('timeout')) {
        console.error(`[Variant Sync] ⏰ ${(error as Error).message}`);
        return null;
      }
      throw error;
    }
  }

  private async fetchFromBigCommerce(endpoint: string, retryCount = 0): Promise<any> {
    const maxRetries = 5;
    const baseDelay = 2000; // 2 seconds base delay
    const requestTimeout = 30000; // 30 second timeout per request
    
    // Create AbortController for timeout protection
    const abortController = new AbortController();
    const timeoutId = setTimeout(() => abortController.abort(), requestTimeout);
    
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'X-Auth-Token': this.bigcommerceConfig.accessToken
      };
      
      const response = await fetch(
        `https://api.bigcommerce.com/stores/${this.bigcommerceConfig.storeHash}/v3/catalog/${endpoint}`,
        { 
          headers,
          signal: abortController.signal
        }
      );
      
      clearTimeout(timeoutId);

      // Extract rate limit information
      const rateLimitInfo: RateLimitInfo = {
        remaining: parseInt(response.headers.get('X-Rate-Limit-Requests-Left') || '0'),
        resetTime: parseInt(response.headers.get('X-Rate-Limit-Time-Reset-Ms') || '30000'),
        windowMs: parseInt(response.headers.get('X-Rate-Limit-Time-Window-Ms') || '30000')
      };

      // Log rate limit status for monitoring
      console.log(`[Variant Sync] Rate limit: ${rateLimitInfo.remaining} requests remaining, resets in ${rateLimitInfo.resetTime}ms`);

      if (!response.ok) {
        if (response.status === 404 || response.status === 204) {
          return { data: [], meta: { pagination: { total: 0, count: 0 } } };
        }
        
        // Enhanced rate limiting with BigCommerce-specific headers
        if (response.status === 429) {
          const retryDelay = Math.max(rateLimitInfo.resetTime, baseDelay * Math.pow(2, retryCount));
          console.log(`[Variant Sync] Rate limited (429). Waiting ${retryDelay}ms before retry ${retryCount + 1}/${maxRetries}`);
          
          if (retryCount < maxRetries) {
            await new Promise(resolve => setTimeout(resolve, retryDelay));
            return this.fetchFromBigCommerce(endpoint, retryCount + 1);
          }
        }
        
        const errorText = await response.text();
        console.error(`BigCommerce V3 API error: ${response.status} ${response.statusText}`, errorText.substring(0, 200));
        throw new Error(`BigCommerce V3 API error: ${response.status} ${response.statusText}`);
      }

      // Respect rate limits proactively
      if (rateLimitInfo.remaining < 10) {
        const safetyDelay = rateLimitInfo.resetTime + 1000; // Add 1s buffer
        console.log(`[Variant Sync] Low rate limit remaining (${rateLimitInfo.remaining}). Waiting ${safetyDelay}ms for reset`);
        await new Promise(resolve => setTimeout(resolve, safetyDelay));
      }

      const text = await response.text();
      if (!text || text.trim() === '') {
        return { data: [], meta: { pagination: { total: 0, count: 0 } } };
      }

      try {
        return JSON.parse(text);
      } catch (error) {
        console.error('Failed to parse BigCommerce V3 response:', text.substring(0, 100));
        return { data: [], meta: { pagination: { total: 0, count: 0 } } };
      }
    } catch (error) {
      clearTimeout(timeoutId);
      
      // Handle abort/timeout errors
      if ((error as any).name === 'AbortError') {
        console.error(`[Variant Sync] Request timeout after ${requestTimeout}ms: ${endpoint}`);
        throw new Error(`BigCommerce API timeout after ${requestTimeout}ms`);
      }
      
      if (retryCount < maxRetries && (error as Error).message.includes('fetch')) {
        const delay = baseDelay * Math.pow(2, retryCount);
        console.log(`[Variant Sync] Network error. Retrying after ${delay}ms (attempt ${retryCount + 1}/${maxRetries})`);
        await new Promise(resolve => setTimeout(resolve, delay));
        return this.fetchFromBigCommerce(endpoint, retryCount + 1);
      }
      throw error;
    }
  }

  // Get sync progress from database
  private async getSyncProgress(): Promise<{ lastPage: number, totalPages: number }> {
    try {
      const result = await db.execute(sql`
        SELECT sync_details->>'lastSyncedPage' as last_page,
               sync_details->>'totalPages' as total_pages
        FROM sync_status 
        WHERE sync_type = 'variants_gradual' 
          AND status IN ('running', 'completed', 'partial')
          AND sync_details IS NOT NULL
          AND sync_details->>'lastSyncedPage' IS NOT NULL
        ORDER BY started_at DESC 
        LIMIT 1
      `);
      
      if (result.rows.length > 0) {
        const row = result.rows[0] as any;
        const lastPage = parseInt(row.last_page || '0');
        const totalPages = parseInt(row.total_pages || '0');
        console.log(`[Variant Sync] Resuming from previous sync: page ${lastPage}/${totalPages}`);
        return { lastPage, totalPages };
      }
    } catch (error) {
      console.log('[Variant Sync] No previous sync progress found, starting from page 1');
    }
    
    return { lastPage: 0, totalPages: 0 };
  }

  // Save sync progress to database
  private async saveSyncProgress(lastPage: number, totalPages: number, variantsSynced: number = 0): Promise<void> {
    if (this.currentSyncId) {
      const progressPercentage = totalPages > 0 
        ? Math.round((lastPage / totalPages) * 100) 
        : 0;
        
      await storage.updateSyncStatus(this.currentSyncId, {
        syncDetails: {
          lastSyncedPage: lastPage,
          totalPages: totalPages,
          variantsSynced: variantsSynced,
          progressPercentage: progressPercentage
        } as Record<string, any>
      });
    }
  }

  async syncVariantsGradual(maxPagesToProcess = 5): Promise<SyncStatus> {
    if (this.isRunning) {
      throw new Error("Variant sync already in progress");
    }

    this.isRunning = true;
    let syncRecord: SyncStatus | null = null;
    
    try {
      // Create sync status record with error handling
      syncRecord = await storage.createSyncStatus({
        syncType: 'variants_gradual',
        status: 'running',
        startedAt: new Date(),
        createdBy: 'scheduler'
      });
      
      this.currentSyncId = syncRecord.id;
    } catch (error) {
      console.error('[Variant Sync] Failed to create sync status record:', error);
      this.isRunning = false;
      throw error;
    }

    // Timeout protection: 5 minutes max execution time
    const TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes
    const startTime = Date.now();
    let timedOut = false;

    try {
      console.log(`[Variant Sync] Starting gradual variant sync (max ${maxPagesToProcess} pages, ${TIMEOUT_MS/1000}s timeout)...`);
      
      // Get total variant count and last synced page
      const variantInfo = await this.fetchFromBigCommerce('variants?limit=1');
      const totalVariants = variantInfo.meta.pagination.total;
      this.totalPages = Math.ceil(totalVariants / 250);
      
      const progress = await this.getSyncProgress();
      this.lastSyncedPage = progress.lastPage;
      
      console.log(`[Variant Sync] Total variants: ${totalVariants} (${this.totalPages} pages)`);
      console.log(`[Variant Sync] Resuming from page ${this.lastSyncedPage + 1}`);
      
      let processedCount = this.lastSyncedPage * 250;
      let insertedCount = 0;
      let failedCount = 0;
      let pagesProcessed = 0;
      
      // Process variants page by page (limited batch)
      for (let page = this.lastSyncedPage + 1; page <= this.totalPages && pagesProcessed < maxPagesToProcess; page++) {
        // Check timeout before processing each page
        const elapsedTime = Date.now() - startTime;
        if (elapsedTime > TIMEOUT_MS) {
          console.log(`[Variant Sync] ⏰ TIMEOUT reached after ${Math.round(elapsedTime/1000)}s. Saving progress and stopping gracefully...`);
          timedOut = true;
          break;
        }
        
        try {
          console.log(`[Variant Sync] Processing page ${page}/${this.totalPages} (${Math.round(elapsedTime/1000)}s elapsed)...`);
          // Fetch variants - option_values are included by default in the V3 variants response
          const response = await this.fetchFromBigCommerce(`variants?limit=250&page=${page}`);
          
          if (!response.data || response.data.length === 0) {
            console.log(`[Variant Sync] No data on page ${page}, saving progress and continuing...`);
            // Save progress even for empty pages to prevent regression
            this.lastSyncedPage = page;
            await this.saveSyncProgress(page, this.totalPages, insertedCount);
            pagesProcessed++;
            continue;
          }
          
          console.log(`[Variant Sync] Got ${response.data.length} variants on page ${page}`);
          
          // Process each variant with improved error handling
          let variantIndex = 0;
          for (const variant of response.data) {
            // Check timeout every 25 variants to prevent intra-page hangs
            if (variantIndex % 25 === 0) {
              const elapsedTime = Date.now() - startTime;
              if (elapsedTime > TIMEOUT_MS) {
                console.log(`[Variant Sync] ⏰ TIMEOUT during variant processing after ${Math.round(elapsedTime/1000)}s. Saving progress...`);
                timedOut = true;
                break;
              }
            }
            
            try {
              // Generate smart bin picking number
              let binNumber = variant.bin_picking_number;
              if (!binNumber) {
                if (variant.sku?.startsWith('7')) {
                  binNumber = `COM - BSN(${variant.sku})`;
                } else if (variant.sku?.includes('-')) {
                  binNumber = `VAR-${variant.product_id}-${variant.sku}`;
                } else {
                  binNumber = `GEN - DEFAULT(${variant.sku || variant.id})`;
                }
              }
              
              // Handle missing option_values gracefully
              const hasOptionValues = variant.option_values && Array.isArray(variant.option_values) && variant.option_values.length > 0;
              let variantName = `Variant ${variant.id}`;
              let optionValues = [];
              
              if (hasOptionValues) {
                // Use actual option values if available
                variantName = `Variant ${variant.id} - ${variant.option_values.map((ov: any) => ov.label || ov.option_display_name || 'Unknown').join(', ')}`;
                optionValues = variant.option_values;
              } else {
                // Fall back to SKU-based name if no option values
                console.log(`[Variant Sync] ⚠️  Variant ${variant.sku || variant.id} has no option_values, using fallback name`);
                variantName = `Variant ${variant.sku || variant.id}`;
                // Create minimal option values structure to prevent errors
                optionValues = [{
                  option_id: 0,
                  option_display_name: 'Default',
                  label: variant.sku || `ID-${variant.id}`
                }];
              }
              
              // Insert/update variant with timeout protection
              const dbOperation = db.execute(sql`
                INSERT INTO products (
                  bigcommerce_id, sku, name, price, upc, bin_picking_number,
                  variant_options, inventory_level, gtin
                ) VALUES (${variant.id}, ${variant.sku || `VAR-${variant.id}`}, ${variantName}, ${variant.price || 0}, ${variant.upc || null}, ${binNumber}, ${JSON.stringify(optionValues)}, ${variant.inventory_level || 0}, ${variant.gtin || null})
                ON CONFLICT (bigcommerce_id) DO UPDATE SET
                  sku = EXCLUDED.sku,
                  name = EXCLUDED.name,
                  price = EXCLUDED.price,
                  upc = COALESCE(EXCLUDED.upc, products.upc),
                  gtin = COALESCE(EXCLUDED.gtin, products.gtin),
                  bin_picking_number = COALESCE(products.bin_picking_number, EXCLUDED.bin_picking_number),
                  variant_options = EXCLUDED.variant_options,
                  inventory_level = EXCLUDED.inventory_level,
                  updated_at = CURRENT_TIMESTAMP
              `);
              
              const result = await this.withDbTimeout(dbOperation, 5000, `Variant ${variant.sku} DB insert`);
              
              if (result !== null) {
                insertedCount++;
              } else {
                console.log(`[Variant Sync] DB timeout for variant ${variant.sku} - skipping`);
                failedCount++;
              }
            } catch (error) {
              console.log(`[Variant Sync] Failed variant ${variant.sku}: ${(error as Error).message.substring(0, 50)}`);
              failedCount++;
            }
            
            processedCount++;
            variantIndex++;
          }
          
          // If timeout occurred during variant processing, break out of page loop
          if (timedOut) {
            break;
          }
          
          // Save progress after each page
          await this.saveSyncProgress(page, this.totalPages, insertedCount);
          this.lastSyncedPage = page;
          pagesProcessed++;
          
          console.log(`[Variant Sync] Page ${page} complete: ${processedCount}/${totalVariants} processed (${insertedCount} inserted, ${failedCount} failed)`);
          
          // Rate limiting between pages
          await new Promise(resolve => setTimeout(resolve, 1000));
          
        } catch (pageError) {
          console.error(`[Variant Sync] Error on page ${page}:`, (pageError as Error).message);
          failedCount++;
          continue;
        }
      }
      
      // Determine if sync is complete
      const isComplete = this.lastSyncedPage >= this.totalPages;
      let status = isComplete ? 'completed' : 'partial';
      let statusMessage = '';
      
      // Handle timeout case
      if (timedOut) {
        statusMessage = `Timeout after ${Math.round((Date.now() - startTime)/1000)}s - progress saved`;
        console.log(`[Variant Sync] ⏰ ${statusMessage}`);
      }
      
      // Update sync status with safe progress calculation
      const finalProgressPercentage = this.totalPages > 0
        ? Math.round((this.lastSyncedPage / this.totalPages) * 100)
        : 0;
        
      await storage.updateSyncStatus(syncRecord.id, {
        status,
        completedAt: new Date(),
        recordsSynced: insertedCount,
        errorMessage: timedOut ? statusMessage : undefined,
        syncDetails: {
          lastSyncedPage: this.lastSyncedPage,
          totalPages: this.totalPages,
          variantsSynced: insertedCount,
          variantsFailed: failedCount,
          progressPercentage: finalProgressPercentage,
          isComplete,
          pagesProcessedThisRun: pagesProcessed,
          timedOut
        } as Record<string, any>
      });
      
      const executionTime = Math.round((Date.now() - startTime)/1000);
      console.log(`[Variant Sync] Gradual sync ${status} in ${executionTime}s. Pages processed: ${pagesProcessed}/${maxPagesToProcess}, Variants: ${insertedCount} inserted, ${failedCount} failed`);
      console.log(`[Variant Sync] Overall progress: ${this.lastSyncedPage}/${this.totalPages} pages (${finalProgressPercentage}%)`);
      
      const finalStatus = await storage.getSyncStatus('variants_gradual');
      return finalStatus!;
      
    } catch (error) {
      console.error('[Variant Sync] ❌ Error during gradual sync:', error);
      
      // Always save progress even on error
      const executionTime = Math.round((Date.now() - startTime)/1000);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      
      try {
        await storage.updateSyncStatus(syncRecord.id, {
          status: 'failed',
          completedAt: new Date(),
          errorMessage: `${errorMessage} (after ${executionTime}s)`,
          syncDetails: {
            lastSyncedPage: this.lastSyncedPage,
            totalPages: this.totalPages,
            progressPercentage: this.totalPages > 0 
              ? Math.round((this.lastSyncedPage / this.totalPages) * 100) 
              : 0,
            executionTimeSeconds: executionTime,
            errorOccurred: true
          } as Record<string, any>
        });
        console.log(`[Variant Sync] Status updated to 'failed' with progress saved (page ${this.lastSyncedPage}/${this.totalPages})`);
      } catch (updateError) {
        console.error('[Variant Sync] ⚠️ Failed to update sync status:', updateError);
      }
      
      throw error;
    } finally {
      this.isRunning = false;
      this.currentSyncId = null;
      const totalTime = Math.round((Date.now() - startTime)/1000);
      console.log(`[Variant Sync] Cleanup complete. Total execution time: ${totalTime}s`);
    }
  }

  // Check if variants sync is complete
  async isSyncComplete(): Promise<boolean> {
    const progress = await this.getSyncProgress();
    return progress.lastPage >= progress.totalPages && progress.totalPages > 0;
  }

  // Reset the page counter so the next scheduled run starts a fresh cycle
  async resetSyncProgress(): Promise<void> {
    try {
      await db.execute(sql`
        UPDATE sync_status
        SET sync_details = sync_details || '{"lastSyncedPage": 0}'::jsonb,
            status = 'partial'
        WHERE sync_type = 'variants_gradual'
          AND status IN ('running', 'completed', 'partial')
          AND sync_details IS NOT NULL
          AND sync_details->>'lastSyncedPage' IS NOT NULL
          AND id = (
            SELECT id FROM sync_status
            WHERE sync_type = 'variants_gradual'
              AND status IN ('running', 'completed', 'partial')
              AND sync_details IS NOT NULL
              AND sync_details->>'lastSyncedPage' IS NOT NULL
            ORDER BY started_at DESC
            LIMIT 1
          )
      `);
      console.log('[Variant Sync] Page counter reset to 0 for next cycle');
    } catch (error) {
      console.error('[Variant Sync] Failed to reset sync progress:', error);
    }
  }

  // Get sync statistics
  async getSyncStats(): Promise<any> {
    try {
      const progress = await this.getSyncProgress();
      const targetVariants = progress.totalPages * 250; // Calculate from total pages
      
      const result = await db.execute(sql`
        SELECT 
          COUNT(*) as total_products,
          COUNT(CASE WHEN name LIKE 'Variant %' THEN 1 END) as synced_variants
        FROM products
      `);
      
      const syncedVariants = Number(result.rows[0]?.synced_variants || 0);
      const completionPercentage = targetVariants > 0 
        ? Math.round((syncedVariants / targetVariants) * 100 * 10) / 10
        : 0;
      
      return {
        total_products: result.rows[0]?.total_products,
        synced_variants: syncedVariants,
        target_variants: targetVariants,
        completion_percentage: completionPercentage,
        lastSyncedPage: progress.lastPage,
        totalPages: progress.totalPages,
        pagesRemaining: Math.max(0, progress.totalPages - progress.lastPage)
      };
    } catch (error) {
      console.error('[Variant Sync] Error getting sync stats:', error);
      return null;
    }
  }
}

export const variantSyncService = new VariantSyncService();