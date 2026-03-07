import { fredItemSyncService } from '../services/fred-item-sync-service';

async function main() {
  console.log('🚀 Starting force full Fred item sync...');
  const result = await fredItemSyncService.syncItems(true);
  console.log('✅ Sync result:', JSON.stringify(result));
  process.exit(0);
}

main().catch(err => {
  console.error('❌ Sync failed:', err.message);
  process.exit(1);
});
