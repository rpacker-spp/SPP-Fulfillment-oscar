import { launchBrowser, isChromiumPrewarmed } from '../server/services/chromium-manager';

async function main() {
  console.log('═══════════════════════════════════════════════════════════════');
  console.log('  Testing Chromium initialization with NODE_ENV=production');
  console.log('═══════════════════════════════════════════════════════════════');
  console.log('Current NODE_ENV:', process.env.NODE_ENV);
  console.log('');

  try {
    const browser = await launchBrowser();
    console.log('');
    console.log('Browser launched successfully!');
    console.log('Chromium prewarmed:', isChromiumPrewarmed());
    console.log('');
    console.log('✅ Production Chromium test PASSED');
    
    await browser.close();
    process.exit(0);
  } catch (error: any) {
    console.error('');
    console.error('❌ Production Chromium test FAILED:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

main();
