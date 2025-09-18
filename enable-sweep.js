console.log("🚀 Implementing invoice fixes..."); 

// Step 1: Enable sweep service via database
const enableSweep = async () => {
  const pg = require("pg");
  const client = new pg.Client(process.env.DATABASE_URL);
  await client.connect();
  
  console.log("⚡ Enabling sweep service...");
  await client.query("INSERT INTO invoice_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = $2", ["sweep_enabled", "true"]);
  await client.query("INSERT INTO invoice_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = $2", ["sweep_interval_minutes", "5"]);
  await client.query("INSERT INTO invoice_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = $2", ["sweep_max_orders", "100"]);
  await client.query("INSERT INTO invoice_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = $2", ["sweep_lookback_days", "7"]);
  await client.query("INSERT INTO invoice_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = $2", ["sweep_rate_limit_ms", "250"]);
  
  console.log("✅ Sweep service enabled!");
  console.log("✅ Will run every 5 minutes checking for missing invoices");
  console.log("✅ Fallback protection now active for future orders");
  
  await client.end();
};

enableSweep().catch(console.error);
