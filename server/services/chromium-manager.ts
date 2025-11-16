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
      
      // PRODUCTION FIX: Try system Chromium first (more reliable), fallback to @sparticuz/chromium
      // System Chromium avoids Nix store corruption issues that plague /tmp/chromium
      const systemChromiumPaths = [
        '/nix/store/zi4f80l169xlmivz8vja8wlphq74qqk0-chromium-125.0.6422.141/bin/chromium-browser',
        '/usr/bin/chromium-browser',
        '/usr/bin/chromium',
        '/snap/bin/chromium'
      ];
      
      // Try system Chromium paths first
      for (const path of systemChromiumPaths) {
        try {
          const { execSync } = require('child_process');
          execSync(`test -x "${path}"`, { stdio: 'ignore' });
          chromiumPath = path;
          console.log(`✅ Using system Chromium: ${chromiumPath}`);
          return;
        } catch {
          // Path doesn't exist or not executable, try next
        }
      }
      
      // Fallback to @sparticuz/chromium (downloads to /tmp)
      console.log('ℹ️ System Chromium not found, using @sparticuz/chromium...');
      chromiumPath = await chromium.executablePath();
      console.log(`✅ Chromium initialized at: ${chromiumPath}`);
      
      // Give the extraction process time to complete
      await new Promise(resolve => setTimeout(resolve, 500));
    } catch (error) {
      console.error('❌ Failed to initialize Chromium:', error);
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