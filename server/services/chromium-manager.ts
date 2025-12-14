import puppeteer from 'puppeteer';
import type { Browser } from 'puppeteer';
import { execSync } from 'child_process';

let isInitializing = false;
let initializationPromise: Promise<void> | null = null;
let chromiumPath: string | null = null;
let chromiumPrewarmed = false;

export function isChromiumPrewarmed(): boolean {
  return chromiumPrewarmed;
}

export function markChromiumPrewarmed(): void {
  chromiumPrewarmed = true;
}

const launchQueue: Array<{
  resolve: (browser: Browser) => void;
  reject: (error: any) => void;
}> = [];
let isProcessingQueue = false;

async function initializeChromium(): Promise<void> {
  if (chromiumPath) {
    return;
  }

  if (isInitializing) {
    if (initializationPromise) {
      await initializationPromise;
    }
    return;
  }

  isInitializing = true;
  initializationPromise = (async () => {
    try {
      console.log('🔄 Initializing Chromium...');
      
      // Strategy 1: Use native Nix Chromium via 'which' (most reliable in Replit)
      try {
        const whichResult = execSync('which chromium-browser || which chromium', { 
          encoding: 'utf8',
          stdio: ['pipe', 'pipe', 'ignore'] 
        }).trim();
        
        if (whichResult) {
          execSync(`test -x "${whichResult}"`, { stdio: 'ignore' });
          chromiumPath = whichResult;
          console.log(`✅ Using native Nix Chromium: ${chromiumPath}`);
          return;
        }
      } catch {
        console.log('ℹ️ Native Chromium not found via which, trying other methods...');
      }
      
      // Strategy 2: Check CHROMIUM_PATH environment variable
      const envPath = process.env.CHROMIUM_PATH;
      if (envPath) {
        try {
          execSync(`test -x "${envPath}"`, { stdio: 'ignore' });
          chromiumPath = envPath;
          console.log(`✅ Using Chromium from CHROMIUM_PATH: ${chromiumPath}`);
          return;
        } catch {
          console.warn(`⚠️ CHROMIUM_PATH set but not executable: ${envPath}`);
        }
      }
      
      // Strategy 3: Check Playwright installed Chromium (production)
      const playwrightPaths = [
        `${process.env.HOME}/.cache/ms-playwright/chromium-1194/chrome-linux/chrome`,
        `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1194/chrome-linux/headless_shell`,
        '/home/runner/.cache/ms-playwright/chromium-1194/chrome-linux/chrome',
      ];
      
      for (const path of playwrightPaths) {
        try {
          execSync(`test -x "${path}"`, { stdio: 'ignore' });
          chromiumPath = path;
          console.log(`✅ Found Playwright Chromium at: ${chromiumPath}`);
          return;
        } catch {
          // Path doesn't exist, try next
        }
      }
      
      // Strategy 4: Check common Nix store paths
      const nixPaths = [
        '/nix/store/zi4f80l169xlmivz8vja8wlphq74qqk0-chromium-125.0.6422.141/bin/chromium-browser',
        '/usr/bin/chromium-browser',
        '/usr/bin/chromium'
      ];
      
      for (const path of nixPaths) {
        try {
          execSync(`test -x "${path}"`, { stdio: 'ignore' });
          chromiumPath = path;
          console.log(`✅ Found Chromium at: ${chromiumPath}`);
          return;
        } catch {
          // Path doesn't exist, try next
        }
      }
      
      // Strategy 4: Let Puppeteer find its own browser
      console.log('ℹ️ No Chromium found, will let Puppeteer use bundled browser...');
      chromiumPath = 'auto';
      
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

async function processLaunchQueue(): Promise<void> {
  if (isProcessingQueue || launchQueue.length === 0) {
    return;
  }

  isProcessingQueue = true;

  while (launchQueue.length > 0) {
    const request = launchQueue.shift();
    if (!request) continue;

    try {
      await new Promise(resolve => setTimeout(resolve, 200));

      const launchOptions: any = {
        headless: true,
        timeout: 60000,
        dumpio: false,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-gpu',
          '--no-first-run',
          '--no-zygote',
          '--single-process',
          '--disable-extensions',
        ],
      };

      // Only set executablePath if we found a specific Chromium
      if (chromiumPath && chromiumPath !== 'auto') {
        launchOptions.executablePath = chromiumPath;
      }

      const browser = await puppeteer.launch(launchOptions);
      request.resolve(browser);
    } catch (error: any) {
      if (error.code === 'ETXTBSY') {
        console.log('⚠️ ETXTBSY error, requeueing browser launch...');
        launchQueue.unshift(request);
        await new Promise(resolve => setTimeout(resolve, 1000));
      } else {
        request.reject(error);
      }
    }
  }

  isProcessingQueue = false;
}

export async function launchBrowser(): Promise<Browser> {
  await initializeChromium();

  return new Promise<Browser>((resolve, reject) => {
    launchQueue.push({ resolve, reject });
    processLaunchQueue().catch(reject);
  });
}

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
        delay *= 2;
      }
    }
  }

  throw lastError;
}
