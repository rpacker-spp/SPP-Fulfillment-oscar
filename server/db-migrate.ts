import { db } from "./db";
import { sql } from "drizzle-orm";

async function runMigration() {
  console.log("Starting database migration for sync functionality...");

  try {
    // Add sync metadata columns to orders table if they don't exist
    await db.execute(sql`
      ALTER TABLE orders 
      ADD COLUMN IF NOT EXISTS last_synced_at TIMESTAMP,
      ADD COLUMN IF NOT EXISTS sync_version INTEGER DEFAULT 1,
      ADD COLUMN IF NOT EXISTS bigcommerce_modified_at TIMESTAMP,
      ADD COLUMN IF NOT EXISTS order_status TEXT,
      ADD COLUMN IF NOT EXISTS order_total NUMERIC
    `);
    console.log("✓ Updated orders table with sync metadata");

    // Create indexes for orders table
    await db.execute(sql`
      CREATE INDEX IF NOT EXISTS orders_bigcommerce_order_id_idx ON orders(bigcommerce_order_id);
      CREATE INDEX IF NOT EXISTS orders_last_synced_at_idx ON orders(last_synced_at);
    `);
    console.log("✓ Created indexes for orders table");

    // Create products table if it doesn't exist
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS products (
        id SERIAL PRIMARY KEY,
        bigcommerce_id INTEGER NOT NULL UNIQUE,
        name TEXT NOT NULL,
        sku TEXT NOT NULL,
        description TEXT,
        price NUMERIC,
        sale_price NUMERIC,
        inventory_level INTEGER,
        upc TEXT,
        gtin TEXT,
        bin_picking_number TEXT,
        images JSON,
        custom_url JSON,
        variant_options JSON,
        last_synced_at TIMESTAMP,
        sync_version INTEGER DEFAULT 1,
        bigcommerce_modified_at TIMESTAMP,
        is_active BOOLEAN DEFAULT true,
        created_at TIMESTAMP DEFAULT NOW() NOT NULL,
        updated_at TIMESTAMP DEFAULT NOW() NOT NULL
      )
    `);
    console.log("✓ Created products table");

    // Create indexes for products table
    await db.execute(sql`
      CREATE INDEX IF NOT EXISTS products_sku_idx ON products(sku);
      CREATE INDEX IF NOT EXISTS products_upc_idx ON products(upc);
      CREATE INDEX IF NOT EXISTS products_gtin_idx ON products(gtin);
      CREATE INDEX IF NOT EXISTS products_bigcommerce_id_idx ON products(bigcommerce_id);
      CREATE INDEX IF NOT EXISTS products_last_synced_at_idx ON products(last_synced_at);
    `);
    console.log("✓ Created indexes for products table");

    // Create sync_status table if it doesn't exist
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS sync_status (
        id SERIAL PRIMARY KEY,
        sync_type TEXT NOT NULL,
        last_sync_at TIMESTAMP,
        started_at TIMESTAMP,
        completed_at TIMESTAMP,
        status TEXT NOT NULL DEFAULT 'pending',
        records_synced INTEGER DEFAULT 0,
        records_failed INTEGER DEFAULT 0,
        error_message TEXT,
        sync_details JSON,
        created_by TEXT,
        created_at TIMESTAMP DEFAULT NOW() NOT NULL
      )
    `);
    console.log("✓ Created sync_status table");

    // Create indexes for sync_status table
    await db.execute(sql`
      CREATE INDEX IF NOT EXISTS sync_status_sync_type_idx ON sync_status(sync_type);
      CREATE INDEX IF NOT EXISTS sync_status_status_idx ON sync_status(status);
      CREATE INDEX IF NOT EXISTS sync_status_last_sync_at_idx ON sync_status(last_sync_at);
    `);
    console.log("✓ Created indexes for sync_status table");

    // Add frequent_sync_interval_hours to fred_sync_settings (Task #24: Tier 1 SOH+Price sync)
    await db.execute(sql`
      ALTER TABLE fred_sync_settings
      ADD COLUMN IF NOT EXISTS frequent_sync_interval_hours INTEGER DEFAULT 6
    `);
    console.log("✓ Added frequent_sync_interval_hours to fred_sync_settings");

    // Add min_order_id to fred_sync_settings (Task #40: configurable minimum order ID)
    await db.execute(sql`
      ALTER TABLE fred_sync_settings
      ADD COLUMN IF NOT EXISTS min_order_id INTEGER
    `);
    console.log("✓ Added min_order_id to fred_sync_settings");

    // Add tender_code to fred_sync_settings (Task #51: configurable tender code)
    await db.execute(sql`
      ALTER TABLE fred_sync_settings
      ADD COLUMN IF NOT EXISTS tender_code TEXT DEFAULT 'eCOM'
    `);
    console.log("✓ Added tender_code to fred_sync_settings");

    // Task #48: Fix fred_item_seeds schema drift
    // Rename mismatched columns (safe no-ops if already renamed)
    await db.execute(sql`
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name='fred_item_seeds' AND column_name='resolved')
           AND NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name='fred_item_seeds' AND column_name='is_resolved') THEN
          ALTER TABLE fred_item_seeds RENAME COLUMN resolved TO is_resolved;
        END IF;
        IF EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name='fred_item_seeds' AND column_name='resolved_item_hq_id')
           AND NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name='fred_item_seeds' AND column_name='resolved_item_id') THEN
          ALTER TABLE fred_item_seeds RENAME COLUMN resolved_item_hq_id TO resolved_item_id;
        END IF;
      END $$;
    `);
    console.log("✓ Renamed fred_item_seeds columns (resolved→is_resolved, resolved_item_hq_id→resolved_item_id)");

    // Change last_sold from date to timestamp if still a date type
    await db.execute(sql`
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name='fred_item_seeds' AND column_name='last_sold' AND data_type='date') THEN
          ALTER TABLE fred_item_seeds ALTER COLUMN last_sold TYPE TIMESTAMP USING last_sold::timestamp;
        END IF;
      END $$;
    `);
    console.log("✓ Converted fred_item_seeds.last_sold from date to timestamp");

    // Add all missing columns to fred_item_seeds
    await db.execute(sql`
      ALTER TABLE fred_item_seeds
      ADD COLUMN IF NOT EXISTS stock_on_hand INTEGER,
      ADD COLUMN IF NOT EXISTS item_type TEXT,
      ADD COLUMN IF NOT EXISTS primary_vendor_name TEXT,
      ADD COLUMN IF NOT EXISTS primary_vendor_code TEXT,
      ADD COLUMN IF NOT EXISTS fred_created_date DATE,
      ADD COLUMN IF NOT EXISTS fred_modified_date TIMESTAMP,
      ADD COLUMN IF NOT EXISTS app_cat_linked BOOLEAN
    `);
    console.log("✓ Added missing columns to fred_item_seeds");

    // Task #55: Add current_cursor to fred_sync_status for item sync restart resilience
    await db.execute(sql`
      ALTER TABLE fred_sync_status
      ADD COLUMN IF NOT EXISTS current_cursor TEXT
    `);
    console.log("✓ Added current_cursor to fred_sync_status");

    console.log("\n✅ Database migration completed successfully!");

  } catch (error) {
    console.error("❌ Migration failed:", error);
    process.exit(1);
  } finally {
    process.exit(0);
  }
}

// Run the migration
runMigration();