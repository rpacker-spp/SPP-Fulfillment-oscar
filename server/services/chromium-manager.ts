import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer';
import type { Browser } from 'puppeteer';

// Global lock to prevent concurrent Chromium initialization
let isInitializing = false;
let initializationPromise: Promise<void> | null = null;
let chromiumPath: string | null = null;

// Queue for browser launch requests
const launchQueue: Array<{
  resolve: (browser: Browser) => void;
  reject: (error: any) => void;
}> = [];
let isProcessingQueue = false;

// Initialize Chromium executable path once
async function initializeChromium(): Promise<void> {
  if (chromiumPath) {
    return; // Already initialized
  }

  if (isInitializing) {
    // Wait for ongoing initialization
    if (initializationPromise) {
      await initializationPromise;
    }
    return;
  }

  isInitializing = true;
  initializationPromise = (async () => {
    try {
      console.log('🔄 Initializing Chromium...');
      
      // PRODUCTION FIX: Use standalone Chromium bundle to avoid Nix store corruption
      // Strategy 1: Use Playwright's bundled Chromium (self-contained, no Nix dependencies)
      try {
        const playwright = await import('playwright');
        const { execSync } = await import('child_process');
        const playwrightChromium = playwright.chromium;
        
        // Ensure Playwright browsers are installed
        console.log('📦 Checking Playwright Chromium installation...');
        
        try {
          // Install Playwright browsers if not already installed
          // Increased timeout for slow networks/VMs
          execSync('npx playwright install chromium', { 
            stdio: ['ignore', 'pipe', 'pipe'],
            timeout: 120000,
            encoding: 'utf8'
          });
          console.log('✅ Playwright Chromium installation complete');
        } catch (installError: any) {
          // Installation might have already completed in a previous run
          console.warn('⚠️ Playwright install command had issues (may already be installed):', installError?.message);
        }
        
        // Get Playwright's Chromium executable path directly (no browser launch needed)
        const executablePath = playwrightChromium.executablePath();
        
        if (executablePath) {
          // Verify the executable exists and is runnable
          try {
            execSync(`test -x "${executablePath}"`, { stdio: 'ignore' });
            chromiumPath = executablePath;
            console.log(`✅ Using Playwright's standalone Chromium (bypasses Nix store): ${chromiumPath}`);
            return;
          } catch {
            console.warn(`⚠️ Playwright Chromium path found but not executable: ${executablePath}`);
          }
        } else {
          console.warn('⚠️ Playwright did not return an executable path');
        }
      } catch (playwrightError: any) {
        console.warn('⚠️ Playwright Chromium unavailable:', playwrightError?.message || playwrightError);
      }
      
      // Strategy 2: Check environment variable (allows production override)
      const envPath = process.env.CHROMIUM_PATH;
      if (envPath) {
        try {
          const { execSync } = require('child_process');
          execSync(`test -x "${envPath}"`, { stdio: 'ignore' });
          chromiumPath = envPath;
          console.log(`✅ Using Chromium from CHROMIUM_PATH env: ${chromiumPath}`);
          return;
        } catch {
          console.warn(`⚠️ CHROMIUM_PATH set but not executable: ${envPath}`);
        }
      }
      
      // Strategy 3: Use 'which' to find system Chromium dynamically
      try {
        const { execSync } = require('child_process');
        const whichResult = execSync('which chromium-browser || which chromium', { 
          encoding: 'utf8',
          stdio: ['pipe', 'pipe', 'ignore'] 
        }).trim();
        
        if (whichResult) {
          chromiumPath = whichResult;
          console.log(`✅ Found system Chromium via 'which': ${chromiumPath}`);
          return;
        }
      } catch {
        // which command failed, continue to next strategy
      }
      
      // Strategy 4: Check common system paths as fallback
      const commonPaths = [
        '/usr/bin/chromium-browser',
        '/usr/bin/chromium',
        '/snap/bin/chromium'
      ];
      
      for (const path of commonPaths) {
        try {
          const { execSync } = require('child_process');
          execSync(`test -x "${path}"`, { stdio: 'ignore' });
          chromiumPath = path;
          console.log(`✅ Found system Chromium at common path: ${chromiumPath}`);
          return;
        } catch {
          // Path doesn't exist, try next
        }
      }
      
      // Strategy 5: Final fallback to @sparticuz/chromium (may have Nix corruption issues)
      console.warn('⚠️ No standalone or system Chromium found');
      console.log('ℹ️ Falling back to @sparticuz/chromium (may fail in production if Nix store corrupted)...');
      chromiumPath = await chromium.executablePath();
      console.log(`✅ Using @sparticuz/chromium at: ${chromiumPath}`);
      console.warn('⚠️ If PDF generation fails with libnss3.so errors, contact Replit support about Nix store corruption');
      
      // Give the extraction process time to complete
      await new Promise(resolve => setTimeout(resolve, 500));
    } catch (error) {
      console.error('❌ Failed to initialize Chromium:', error);
      console.error('💡 Troubleshooting: Set CHROMIUM_PATH=/path/to/chromium-browser in environment');
      chromiumPath = null;
      throw error;
    } finally {
      isInitializing = false;
      initializationPromise = null;
    }
  })();

  await initializationPromise;
}

// Process the launch queue sequentially
async function processLaunchQueue(): Promise<void> {
  if (isProcessingQueue || launchQueue.length === 0) {
    return;
  }

  isProcessingQueue = true;

  while (launchQueue.length > 0) {
    const request = launchQueue.shift();
    if (!request) continue;

    try {
      // Small delay between launches to avoid ETXTBSY
      await new Promise(resolve => setTimeout(resolve, 200));

      const browser = await puppeteer.launch({
        headless: true,
        executablePath: chromiumPath!,
        timeout: 60000,
        dumpio: false,
        args: [
          ...chromium.args,
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-gpu',
          '--no-first-run',
          '--no-zygote',
          '--single-process',
          '--disable-web-security',
          '--disable-features=VizDisplayCompositor',
          '--disable-dev-tools',
          '--disable-background-timer-throttling',
          '--disable-backgrounding-occluded-windows',
          '--disable-renderer-backgrounding',
        ],
      });

      request.resolve(browser);
    } catch (error: any) {
      // Retry on ETXTBSY
      if (error.code === 'ETXTBSY') {
        console.log('⚠️ ETXTBSY error, requeueing browser launch...');
        launchQueue.unshift(request); // Put it back at the front
        await new Promise(resolve => setTimeout(resolve, 1000));
      } else {
        request.reject(error);
      }
    }
  }

  isProcessingQueue = false;
}

// Public API to launch a browser instance
export async function launchBrowser(): Promise<Browser> {
  // Ensure Chromium is initialized
  await initializeChromium();

  return new Promise<Browser>((resolve, reject) => {
    launchQueue.push({ resolve, reject });
    processLaunchQueue().catch(reject);
  });
}

// Helper to retry operations with exponential backoff
export async function retryOperation<T>(
  operation: () => Promise<T>,
  maxRetries: number = 3,
  initialDelay: number = 1000
): Promise<T> {
  let lastError: any;
  let delay = initialDelay;

  for (let i = 0; i < maxRetries; i++) {
    try {
      return await operation();
    } catch (error: any) {
      lastError = error;
      
      if (i < maxRetries - 1) {
        console.log(`⚠️ Operation failed (attempt ${i + 1}/${maxRetries}), retrying in ${delay}ms...`);
        console.log(`   Error: ${error.message}`);
        await new Promise(resolve => setTimeout(resolve, delay));
        delay *= 2; // Exponential backoff
      }
    }
  }

  throw lastError;
}