#!/usr/bin/env node

/**
 * Production Invoice Sweep Script
 * 
 * This script runs as a scheduled deployment in production to ensure
 * invoices are generated even if webhooks fail. It serves as a backup
 * to the primary webhook-based invoice generation.
 * 
 * Schedule: Every 5 minutes
 * Purpose: Catch any orders that webhooks missed
 */

import { config } from 'dotenv';
import { InvoiceSweepService } from '../services/invoice-sweep-service';
import { DatabaseStorage } from '../storage';

// Load environment variables
config();

// Validate required environment variables
const requiredEnvVars = [
  'DATABASE_URL',
  'BIGCOMMERCE_STORE_HASH',
  'BIGCOMMERCE_ACCESS_TOKEN',
  'SENDGRID_API_KEY'
];

const missingVars = requiredEnvVars.filter(varName => !process.env[varName]);
if (missingVars.length > 0) {
  console.error('❌ Missing required environment variables:', missingVars.join(', '));
  process.exit(1);
}

async function runProductionSweep() {
  const startTime = Date.now();
  console.log('🚀 Starting production invoice sweep...');
  console.log(`📅 Time: ${new Date().toISOString()}`);
  console.log(`🌍 Environment: PRODUCTION`);
  
  try {
    // Initialize storage
    const storage = new DatabaseStorage();
    
    // Initialize sweep service
    const sweepService = new InvoiceSweepService(storage);
    
    // Configure sweep parameters for production
    const sweepConfig = {
      enabled: true,
      intervalMinutes: 5, // Not used in this script, but kept for consistency
      maxOrdersPerSweep: 100, // Process up to 100 orders per run
      lookbackDays: 7, // Look back 7 days for missing invoices
      rateLimitMs: 250 // 250ms between invoice generations to avoid rate limits
    };
    
    console.log('📋 Sweep configuration:', {
      maxOrders: sweepConfig.maxOrdersPerSweep,
      lookbackDays: sweepConfig.lookbackDays,
      rateLimitMs: sweepConfig.rateLimitMs
    });
    
    // Run the sweep
    const result = await sweepService.performSweep(sweepConfig);
    
    // Log results
    const duration = Date.now() - startTime;
    console.log('✅ Production sweep completed');
    console.log(`📊 Results:`);
    console.log(`  - Orders checked: ${result.ordersChecked}`);
    console.log(`  - Invoices created: ${result.invoicesCreated}`);
    console.log(`  - Errors: ${result.errors}`);
    console.log(`  - Duration: ${duration}ms`);
    
    if (result.errorDetails && result.errorDetails.length > 0) {
      console.error('⚠️ Errors encountered:');
      result.errorDetails.forEach((error, index) => {
        console.error(`  ${index + 1}. Order ${error.orderId}: ${error.error}`);
      });
    }
    
    // Exit with appropriate code
    process.exit(result.errors > 0 ? 1 : 0);
    
  } catch (error) {
    console.error('❌ Production sweep failed:', error);
    console.error('Stack trace:', error instanceof Error ? error.stack : 'No stack trace available');
    process.exit(1);
  }
}

// Handle uncaught errors
process.on('unhandledRejection', (reason, promise) => {
  console.error('❌ Unhandled Rejection at:', promise, 'reason:', reason);
  process.exit(1);
});

process.on('uncaughtException', (error) => {
  console.error('❌ Uncaught Exception:', error);
  process.exit(1);
});

// Run the sweep
runProductionSweep();