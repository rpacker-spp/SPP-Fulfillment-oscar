import puppeteer from 'puppeteer';
import type { Browser } from 'puppeteer';
import { execSync } from 'child_process';

// @sparticuz/chromium for serverless/production environments
let sparticuzChromium: any = null;

let isInitializing = false;
let orphanedBrowserCount = 0;

/**
 * Cleanup orphaned Chromium processes that may have been left behind
 * after timeouts or crashes. Should be called sparingly.
 */
export function cleanupOrphanedChromium(): void {
  try {
    // Count chromium processes owned by current user
    const countResult = execSync('pgrep -c -f "chromium" 2>/dev/null || echo "0"', {
      encoding: 'utf8',
      timeout: 5000
    }).trim();
    
    const processCount = parseInt(countResult, 10) || 0;
    
    // If there are more than 5 chromium processes, something is wrong
    if (processCount > 5) {
      console.warn(`⚠️ Found ${processCount} Chromium processes, cleaning up orphans...`);
      orphanedBrowserCount++;
      
      // Kill all chromium processes (aggressive cleanup)
      try {
        execSync('pkill -9 -f "chromium" 2>/dev/null || true', {
          timeout: 5000,
          stdio: 'ignore'
        });
        console.log('✅ Orphaned Chromium processes killed');
      } catch {
        // Ignore kill errors
      }
    }
  } catch (error) {
    // Ignore errors in cleanup - it's best effort
  }
}

export function getOrphanedBrowserCount(): number {
  return orphanedBrowserCount;
}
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
      const isProduction = process.env.NODE_ENV === 'production';
      console.log(`   Environment: ${isProduction ? 'production' : 'development'}`);
      
      // Strategy 0 (PRODUCTION PRIORITY): Use @sparticuz/chromium for serverless/Reserved VM
      // This package provides a Chromium binary that works in containerized environments
      // where the Nix-provided Chromium is not available
      if (isProduction) {
        try {
          console.log('🔍 Production mode: Attempting to load @sparticuz/chromium...');
          sparticuzChromium = await import('@sparticuz/chromium');
          
          // Get the executable path from @sparticuz/chromium
          const sparticuzPath = await sparticuzChromium.default.executablePath();
          
          if (sparticuzPath) {
            chromiumPath = sparticuzPath;
            console.log(`✅ Using @sparticuz/chromium for production: ${chromiumPath}`);
            return;
          }
        } catch (sparticuzError: any) {
          console.warn(`⚠️ @sparticuz/chromium not available: ${sparticuzError.message}`);
          console.log('   Falling back to other Chromium detection methods...');
        }
      }
      
      // Strategy 1: Use native Nix Chromium via 'which' (most reliable in Replit development)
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
      
      // Strategy 3: Check common Nix store paths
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
      
      // Strategy 4: In production, try @sparticuz/chromium as absolute last resort
      // (even if not explicitly production mode - some deployments may not set NODE_ENV)
      if (!sparticuzChromium) {
        try {
          console.log('🔍 Last resort: Attempting to load @sparticuz/chromium...');
          sparticuzChromium = await import('@sparticuz/chromium');
          const sparticuzPath = await sparticuzChromium.default.executablePath();
          
          if (sparticuzPath) {
            chromiumPath = sparticuzPath;
            console.log(`✅ Using @sparticuz/chromium (fallback): ${chromiumPath}`);
            return;
          }
        } catch (sparticuzError: any) {
          console.warn(`⚠️ @sparticuz/chromium fallback failed: ${sparticuzError.message}`);
        }
      }
      
      // Strategy 5: Let Puppeteer find its own browser (final fallback)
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

      // Use @sparticuz/chromium's recommended args when available
      let launchArgs: string[];
      if (sparticuzChromium && sparticuzChromium.default?.args) {
        // @sparticuz/chromium provides optimized args for serverless environments
        launchArgs = sparticuzChromium.default.args;
        console.log('🔧 Using @sparticuz/chromium optimized args');
      } else {
        // Fallback to standard Puppeteer args
        launchArgs = [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-gpu',
          '--no-first-run',
          '--no-zygote',
          '--single-process',
          '--disable-extensions',
        ];
      }

      const launchOptions: any = {
        headless: sparticuzChromium ? 'shell' : true, // @sparticuz recommends 'shell' mode
        timeout: 60000,
        dumpio: false,
        args: launchArgs,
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
