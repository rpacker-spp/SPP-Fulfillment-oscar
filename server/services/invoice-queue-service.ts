import { db } from "../db";
import { invoiceJobs, InvoiceJob, InsertInvoiceJob } from "@shared/schema";
import { eq, and, lte, sql, isNull, or } from "drizzle-orm";

const BACKOFF_DELAYS = [
  1 * 60 * 1000,      // 1 minute
  5 * 60 * 1000,      // 5 minutes  
  15 * 60 * 1000,     // 15 minutes
  30 * 60 * 1000,     // 30 minutes
  60 * 60 * 1000,     // 60 minutes
];

const LOCK_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes - if lock older than this, consider stale

export interface JobPayload {
  orderId: string;
  source: 'webhook' | 'manual' | 'sweep';
  webhookEventId?: number;
}

export class InvoiceQueueService {
  private workerId: string;

  constructor() {
    this.workerId = `worker-${process.pid}-${Date.now()}`;
  }

  async createJob(orderId: string, payload: JobPayload): Promise<InvoiceJob | null> {
    try {
      const existingJob = await db
        .select()
        .from(invoiceJobs)
        .where(eq(invoiceJobs.orderId, orderId))
        .limit(1);

      if (existingJob.length > 0) {
        const job = existingJob[0];
        
        if (job.status === 'completed') {
          // CRITICAL FIX: Check if the invoice was actually generated successfully
          // If the invoice has no PDF, the job should be requeued (not skipped)
          // This happens when orders arrive as "Incomplete" and get placeholder jobs
          const { storage } = await import('../storage');
          const invoice = await storage.getInvoiceByOrderId(orderId);
          
          if (!invoice || !invoice.pdfPath) {
            console.log(`📋 Job "completed" but invoice missing PDF for order ${orderId} - requeuing`);
            const [updatedJob] = await db
              .update(invoiceJobs)
              .set({
                status: 'pending',
                nextRunAt: new Date(),
                updatedAt: new Date(),
                lastError: null,
                attempts: 0, // Reset attempts for fresh retry
              })
              .where(eq(invoiceJobs.id, job.id))
              .returning();
            return updatedJob;
          }
          
          console.log(`📋 Job already completed with PDF for order ${orderId}, skipping`);
          return job;
        }
        
        if (job.status === 'pending') {
          // If triggered by webhook (status change), reset the job to run immediately
          // This handles the case where an order transitions from Incomplete to Complete
          if (payload.source === 'webhook') {
            console.log(`📋 Job pending for order ${orderId}, resetting to run immediately due to new webhook`);
            const [updatedJob] = await db
              .update(invoiceJobs)
              .set({
                nextRunAt: new Date(),
                updatedAt: new Date(),
              })
              .where(eq(invoiceJobs.id, job.id))
              .returning();
            return updatedJob;
          }
          console.log(`📋 Job already pending for order ${orderId}, skipping`);
          return job;
        }
        
        if (job.status === 'processing') {
          console.log(`📋 Job already processing for order ${orderId}, skipping`);
          return job;
        }
        
        if (job.status === 'failed' || job.status === 'dead') {
          console.log(`📋 Requeuing failed/dead job for order ${orderId}`);
          const [updatedJob] = await db
            .update(invoiceJobs)
            .set({
              status: 'pending',
              nextRunAt: new Date(),
              updatedAt: new Date(),
              lastError: null,
            })
            .where(eq(invoiceJobs.id, job.id))
            .returning();
          return updatedJob;
        }
      }

      console.log(`📋 Creating new invoice job for order ${orderId} (source: ${payload.source})`);
      const [newJob] = await db
        .insert(invoiceJobs)
        .values({
          orderId,
          status: 'pending',
          payload,
          nextRunAt: new Date(),
          maxAttempts: 5,
        })
        .returning();

      return newJob;
    } catch (error: any) {
      if (error.code === '23505') {
        console.log(`📋 Job already exists for order ${orderId} (concurrent insert)`);
        const [existingJob] = await db
          .select()
          .from(invoiceJobs)
          .where(eq(invoiceJobs.orderId, orderId))
          .limit(1);
        return existingJob || null;
      }
      console.error(`❌ Failed to create job for order ${orderId}:`, error);
      throw error;
    }
  }

  async claimNextJob(): Promise<InvoiceJob | null> {
    const now = new Date();
    const staleLockTime = new Date(now.getTime() - LOCK_TIMEOUT_MS);

    try {
      const result = await db.execute(sql`
        UPDATE invoice_jobs
        SET 
          status = 'processing',
          locked_at = NOW(),
          locked_by = ${this.workerId},
          started_at = COALESCE(started_at, NOW()),
          attempts = attempts + 1,
          updated_at = NOW()
        WHERE id = (
          SELECT id FROM invoice_jobs
          WHERE status = 'pending'
            AND next_run_at <= NOW()
            AND (locked_at IS NULL OR locked_at < ${staleLockTime})
          ORDER BY next_run_at ASC
          LIMIT 1
          FOR UPDATE SKIP LOCKED
        )
        RETURNING *
      `);

      if (result.rows && result.rows.length > 0) {
        const rawRow = result.rows[0] as Record<string, any>;
        // Map snake_case database columns to camelCase TypeScript properties
        const job: InvoiceJob = {
          id: rawRow.id,
          orderId: rawRow.order_id,
          status: rawRow.status,
          payload: rawRow.payload,
          attempts: rawRow.attempts,
          maxAttempts: rawRow.max_attempts,
          nextRunAt: rawRow.next_run_at,
          startedAt: rawRow.started_at,
          completedAt: rawRow.completed_at,
          lastError: rawRow.last_error,
          errorHistory: rawRow.error_history,
          createdAt: rawRow.created_at,
          updatedAt: rawRow.updated_at,
          invoiceId: rawRow.invoice_id,
          lockedAt: rawRow.locked_at,
          lockedBy: rawRow.locked_by,
        };
        console.log(`🔒 Claimed job ${job.id} for order ${job.orderId} (attempt ${job.attempts})`);
        return job;
      }

      return null;
    } catch (error) {
      console.error('❌ Failed to claim job:', error);
      return null;
    }
  }

  async markCompleted(jobId: number, invoiceId?: number): Promise<void> {
    await db
      .update(invoiceJobs)
      .set({
        status: 'completed',
        completedAt: new Date(),
        updatedAt: new Date(),
        lockedAt: null,
        lockedBy: null,
        invoiceId: invoiceId,
      })
      .where(eq(invoiceJobs.id, jobId));

    console.log(`✅ Job ${jobId} marked as completed`);
  }

  async markFailed(jobId: number, error: string, currentAttempts: number, maxAttempts: number): Promise<void> {
    const errorEntry = {
      attempt: currentAttempts,
      error: error.substring(0, 500),
      timestamp: new Date().toISOString(),
    };

    if (currentAttempts >= maxAttempts) {
      await db
        .update(invoiceJobs)
        .set({
          status: 'dead',
          lastError: error.substring(0, 1000),
          errorHistory: sql`COALESCE(error_history, '[]'::jsonb) || ${JSON.stringify([errorEntry])}::jsonb`,
          updatedAt: new Date(),
          lockedAt: null,
          lockedBy: null,
        })
        .where(eq(invoiceJobs.id, jobId));

      console.log(`💀 Job ${jobId} marked as dead after ${currentAttempts} attempts`);
    } else {
      const backoffIndex = Math.min(currentAttempts - 1, BACKOFF_DELAYS.length - 1);
      const backoffDelay = BACKOFF_DELAYS[backoffIndex];
      const nextRunAt = new Date(Date.now() + backoffDelay);

      await db
        .update(invoiceJobs)
        .set({
          status: 'pending',
          lastError: error.substring(0, 1000),
          errorHistory: sql`COALESCE(error_history, '[]'::jsonb) || ${JSON.stringify([errorEntry])}::jsonb`,
          nextRunAt,
          updatedAt: new Date(),
          lockedAt: null,
          lockedBy: null,
        })
        .where(eq(invoiceJobs.id, jobId));

      console.log(`⏳ Job ${jobId} scheduled for retry at ${nextRunAt.toISOString()} (attempt ${currentAttempts}/${maxAttempts})`);
    }
  }

  async getQueueStats(): Promise<{
    pending: number;
    processing: number;
    completed: number;
    failed: number;
    dead: number;
    total: number;
    oldestPending: Date | null;
  }> {
    const result = await db.execute(sql`
      SELECT 
        COUNT(*) FILTER (WHERE status = 'pending') as pending,
        COUNT(*) FILTER (WHERE status = 'processing') as processing,
        COUNT(*) FILTER (WHERE status = 'completed') as completed,
        COUNT(*) FILTER (WHERE status = 'failed') as failed,
        COUNT(*) FILTER (WHERE status = 'dead') as dead,
        COUNT(*) as total,
        MIN(created_at) FILTER (WHERE status = 'pending') as oldest_pending
      FROM invoice_jobs
    `);

    const row = (result as any).rows?.[0] || {};
    
    return {
      pending: parseInt(row.pending || '0'),
      processing: parseInt(row.processing || '0'),
      completed: parseInt(row.completed || '0'),
      failed: parseInt(row.failed || '0'),
      dead: parseInt(row.dead || '0'),
      total: parseInt(row.total || '0'),
      oldestPending: row.oldest_pending ? new Date(row.oldest_pending) : null,
    };
  }

  async getRecentJobs(limit: number = 20): Promise<InvoiceJob[]> {
    return db
      .select()
      .from(invoiceJobs)
      .orderBy(sql`created_at DESC`)
      .limit(limit);
  }

  async getDeadJobs(): Promise<InvoiceJob[]> {
    return db
      .select()
      .from(invoiceJobs)
      .where(eq(invoiceJobs.status, 'dead'))
      .orderBy(sql`updated_at DESC`);
  }

  async requeueDeadJob(jobId: number): Promise<void> {
    await db
      .update(invoiceJobs)
      .set({
        status: 'pending',
        nextRunAt: new Date(),
        attempts: 0,
        lastError: null,
        updatedAt: new Date(),
      })
      .where(and(
        eq(invoiceJobs.id, jobId),
        eq(invoiceJobs.status, 'dead')
      ));

    console.log(`🔄 Requeued dead job ${jobId}`);
  }

  async cleanupStaleLocks(): Promise<number> {
    const staleLockTime = new Date(Date.now() - LOCK_TIMEOUT_MS);

    const result = await db
      .update(invoiceJobs)
      .set({
        status: 'pending',
        lockedAt: null,
        lockedBy: null,
        updatedAt: new Date(),
      })
      .where(and(
        eq(invoiceJobs.status, 'processing'),
        lte(invoiceJobs.lockedAt, staleLockTime)
      ))
      .returning();

    if (result.length > 0) {
      console.log(`🔓 Released ${result.length} stale locks`);
    }

    return result.length;
  }

  async findJobsWithoutInvoices(): Promise<InvoiceJob[]> {
    return db
      .select()
      .from(invoiceJobs)
      .where(and(
        eq(invoiceJobs.status, 'completed'),
        isNull(invoiceJobs.invoiceId)
      ))
      .orderBy(sql`created_at DESC`)
      .limit(100);
  }

  async getPendingJobs(limit: number = 50): Promise<InvoiceJob[]> {
    return db
      .select()
      .from(invoiceJobs)
      .where(eq(invoiceJobs.status, 'pending'))
      .orderBy(sql`next_run_at ASC`)
      .limit(limit);
  }

  async getFailedJobs(limit: number = 50): Promise<InvoiceJob[]> {
    return db
      .select()
      .from(invoiceJobs)
      .where(or(
        eq(invoiceJobs.status, 'failed'),
        eq(invoiceJobs.status, 'dead')
      ))
      .orderBy(sql`updated_at DESC`)
      .limit(limit);
  }

  async getRecentCompletedJobs(limit: number = 20): Promise<InvoiceJob[]> {
    return db
      .select()
      .from(invoiceJobs)
      .where(eq(invoiceJobs.status, 'completed'))
      .orderBy(sql`completed_at DESC`)
      .limit(limit);
  }

  async retryJob(jobId: number): Promise<boolean> {
    const result = await db
      .update(invoiceJobs)
      .set({
        status: 'pending',
        nextRunAt: new Date(),
        attempts: 0,
        lastError: null,
        updatedAt: new Date(),
        lockedAt: null,
        lockedBy: null,
      })
      .where(and(
        eq(invoiceJobs.id, jobId),
        or(
          eq(invoiceJobs.status, 'failed'),
          eq(invoiceJobs.status, 'dead')
        )
      ))
      .returning();

    return result.length > 0;
  }

  async clearFailedJobs(): Promise<number> {
    const result = await db
      .delete(invoiceJobs)
      .where(or(
        eq(invoiceJobs.status, 'failed'),
        eq(invoiceJobs.status, 'dead')
      ))
      .returning();

    return result.length;
  }
}

export const invoiceQueueService = new InvoiceQueueService();
