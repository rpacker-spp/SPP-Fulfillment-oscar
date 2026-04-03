import { fredItemSyncService } from '../server/services/fred-item-sync-service';

async function main() {
  console.log('🚀 [Trigger] Starting syncItemsFromSeeds() directly...');
  try {
    const result = await fredItemSyncService.syncItemsFromSeeds();
    console.log('✅ [Trigger] syncItemsFromSeeds() completed:', JSON.stringify(result, null, 2));
  } catch (err) {
    console.error('❌ [Trigger] syncItemsFromSeeds() failed:', err);
    process.exit(1);
  }
  process.exit(0);
}

main();
