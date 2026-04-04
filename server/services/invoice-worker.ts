import { invoiceQueueService } from './invoice-queue-service';
import { sendInvoice } from './invoice-service';
import { launchBrowser, isChromiumPrewarmed, cleanupOrphanedChromium } from './chromium-manager';
import { InvoiceJob } from '@shared/schema';

const POLL_INTERVAL_MS = 10 * 1000; // 10 seconds
const CHROMIUM_CHECK_INITIAL_MS = 30 * 1000; // 30 seconds — first retry interval
const CHROMIUM_CHECK_MAX_MS = 5 * 60 * 1000; // 5 minutes — backoff cap
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes

class InvoiceWorker {
  private isRunning = false;
  private pollTimer: NodeJS.Timeout | null = null;
  private chromiumReady = false;
  private chromiumCheckTimer: NodeJS.Timeout | null = null;
  private chromiumCheckIntervalMs = CHROMIUM_CHECK_INITIAL_MS;
  private cleanupTimer: NodeJS.Timeout | null = null;
  private processingCount = 0;
  private maxConcurrent = 1; // Process one at a time to avoid Chromium contention

  async start(): Promise<void> {
    if (this.isRunning) {
      console.log('⚠️ Invoice worker already running');
      return;
    }

    this.isRunning = true;
    console.log('🚀 Invoice worker starting...');

    // Check if Chromium is already pre-warmed (non-blocking)
    // Don't await - let the polling handle it lazily to speed up startup
    if (isChromiumPrewarmed()) {
      this.chromiumReady = true;
      console.log('✅ Chromium already pre-warmed');
    } else {
      console.log('⏳ Chromium pre-warming in progress, worker will wait...');
    }

    this.startPolling();
    this.startChromiumHealthCheck();
    this.startOrphanedProcessCleanup();

    console.log('✅ Invoice worker started successfully');
  }

  stop(): void {
    this.isRunning = false;
    
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
    
    if (this.chromiumCheckTimer) {
      clearTimeout(this.chromiumCheckTimer);
      this.chromiumCheckTimer = null;
    }
    
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }

    console.log('🛑 Invoice worker stopped');
  }

  private async checkChromiumReadiness(): Promise<boolean> {
    const MAX_RETRIES = 3;
    const TIMEOUT_MS = 45000; // 45 seconds per attempt
    
    try {
      if (isChromiumPrewarmed()) {
        this.chromiumReady = true;
        console.log('✅ Chromium already pre-warmed, skipping redundant check');
        return true;
      }
      
      // Try multiple times silently; only log the outcome
      for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
        try {
          const browser = await Promise.race([
            launchBrowser(),
            new Promise<never>((_, reject) => 
              setTimeout(() => reject(new Error(`Chromium check timeout after ${TIMEOUT_MS/1000}s`)), TIMEOUT_MS)
            )
          ]);
          
          await browser.close();
          this.chromiumReady = true;
          this.chromiumCheckIntervalMs = CHROMIUM_CHECK_INITIAL_MS; // reset backoff on success
          console.log('✅ Chromium is ready for PDF generation');
          return true;
        } catch {
          if (attempt < MAX_RETRIES) {
            cleanupOrphanedChromium();
            await new Promise(resolve => setTimeout(resolve, 2000)); // 2s between retries
          }
        }
      }
      
      // All attempts failed
      throw new Error('All Chromium initialization attempts failed');
    } catch {
      this.chromiumReady = false;
      cleanupOrphanedChromium();
      return false;
    }
  }

  private scheduleChromiumHealthCheck(): void {
    if (!this.isRunning) return;

    this.chromiumCheckTimer = setTimeout(async () => {
      if (!this.chromiumReady && this.isRunning) {
        const ready = await this.checkChromiumReadiness();

        if (!ready) {
          // Apply exponential backoff (double each failure, cap at max)
          const nextInterval = Math.min(this.chromiumCheckIntervalMs * 2, CHROMIUM_CHECK_MAX_MS);
          const nextMinutes = Math.round(nextInterval / 60000);
          const nextSeconds = Math.round(nextInterval / 1000);
          const retryLabel = nextInterval >= 60000 ? `${nextMinutes}m` : `${nextSeconds}s`;
          console.warn(`⚠️ Chromium unavailable — PDF generation disabled until next retry in ${retryLabel}`);
          this.chromiumCheckIntervalMs = nextInterval;
        }
      }

      // Schedule the next check (only if still running and Chromium not ready)
      if (this.isRunning && !this.chromiumReady) {
        this.scheduleChromiumHealthCheck();
      }
    }, this.chromiumCheckIntervalMs);
  }

  private startChromiumHealthCheck(): void {
    this.scheduleChromiumHealthCheck();
  }

  private startOrphanedProcessCleanup(): void {
    // Periodically check for and clean up orphaned Chromium processes
    this.cleanupTimer = setInterval(() => {
      if (this.isRunning) {
        cleanupOrphanedChromium();
      }
    }, CLEANUP_INTERVAL_MS);
  }

  private startPolling(): void {
    const poll = async () => {
      if (!this.isRunning) return;

      try {
        await invoiceQueueService.cleanupStaleLocks();

        // Check global prewarm state to sync chromiumReady faster than the health-check interval
        if (!this.chromiumReady && isChromiumPrewarmed()) {
          this.chromiumReady = true;
          console.log('✅ Chromium is now ready (synced from prewarm)');
        }

        // Only process jobs when Chromium is confirmed ready.
        // Chromium initialization retries are managed exclusively by the exponential-backoff
        // health-check scheduler (scheduleChromiumHealthCheck); the poll loop never triggers
        // its own Chromium launch attempts.
        if (this.chromiumReady && this.processingCount < this.maxConcurrent) {
          await this.processNextJob();
        }
      } catch (error) {
        console.error('❌ Error in worker poll cycle:', error);
      }

      if (this.isRunning) {
        this.pollTimer = setTimeout(poll, POLL_INTERVAL_MS);
      }
    };

    poll();
  }

  private async processNextJob(): Promise<void> {
    const job = await invoiceQueueService.claimNextJob();
    
    if (!job) {
      return;
    }

    this.processingCount++;

    try {
      await this.processJob(job);
    } finally {
      this.processingCount--;
    }
  }

  private async processJob(job: InvoiceJob): Promise<void> {
    const startTime = Date.now();
    const orderId = job.orderId;
    
    console.log(`📋 Processing invoice job ${job.id} for order ${orderId} (attempt ${job.attempts}/${job.maxAttempts})`);

    try {
      // DUPLICATE PREVENTION: Check if invoice was already sent before processing
      // This handles the case where sweep service sent the invoice while this job was pending
      const { storage } = await import('../storage');
      const existingInvoice = await storage.getInvoiceByOrderId(orderId);
      
      if (existingInvoice?.lastSentAt) {
        const minutesAgo = Math.floor((Date.now() - existingInvoice.lastSentAt.getTime()) / 60000);
        console.log(`⏭️ Job ${job.id} skipped: Invoice for order ${orderId} was already sent ${minutesAgo} minutes ago`);
        await invoiceQueueService.markCompleted(job.id, existingInvoice.id);
        return;
      }
      
      if (!this.chromiumReady) {
        const ready = await this.checkChromiumReadiness();
        if (!ready) {
          throw new Error('Chromium not available for PDF generation');
        }
      }

      const result = await sendInvoice(
        orderId,
        undefined, // toEmail - will use billing email from order
        undefined, // ccEmail
        false,     // allowDraft - do NOT allow incomplete orders (they should be retried)
        'invoice-worker', // performedBy
        false      // manualOverride
      );

      const duration = Date.now() - startTime;

      if (result.success) {
        console.log(`✅ Job ${job.id} completed successfully in ${duration}ms`);
        await invoiceQueueService.markCompleted(job.id, result.invoice?.id);
      } else if (result.retriableFailure) {
        // Retriable failures (e.g., Incomplete order) should be marked as failed
        // so they can be retried when order status changes
        console.log(`⏸️ Job ${job.id} deferred (retriable): ${result.message}`);
        await invoiceQueueService.markFailed(
          job.id,
          result.message || 'Retriable failure - will retry on status change',
          job.attempts,
          job.maxAttempts
        );
      } else if (result.expectedFailure) {
        // Expected permanent failures (eBay, SHOPIFY, old orders) - mark as completed
        console.log(`⏭️ Job ${job.id} skipped (expected): ${result.message}`);
        await invoiceQueueService.markCompleted(job.id);
      } else {
        throw new Error(result.message || 'Invoice sending failed');
      }
    } catch (error: any) {
      const duration = Date.now() - startTime;
      const errorMessage = error.message || 'Unknown error';
      
      console.error(`❌ Job ${job.id} failed after ${duration}ms:`, errorMessage);

      if (errorMessage.includes('Chromium') || errorMessage.includes('browser') || errorMessage.includes('TimeoutError')) {
        this.chromiumReady = false;
        console.log('🔴 Chromium marked as not ready due to error');
        // Immediately cleanup orphaned processes when Chromium fails
        cleanupOrphanedChromium();
      }

      await invoiceQueueService.markFailed(
        job.id,
        errorMessage,
        job.attempts,
        job.maxAttempts
      );
    }
  }

  async getStatus(): Promise<{
    running: boolean;
    chromiumReady: boolean;
    processingCount: number;
    queueStats: Awaited<ReturnType<typeof invoiceQueueService.getQueueStats>>;
  }> {
    const queueStats = await invoiceQueueService.getQueueStats();
    
    return {
      running: this.isRunning,
      chromiumReady: this.chromiumReady,
      processingCount: this.processingCount,
      queueStats,
    };
  }
}

export const invoiceWorker = new InvoiceWorker();
