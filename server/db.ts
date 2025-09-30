import { Pool, neonConfig } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-serverless';
import ws from "ws";
import * as schema from "@shared/schema";

// Configure WebSocket with better error handling for Reserved VM
neonConfig.webSocketConstructor = ws;
neonConfig.fetchConnectionCache = true;
neonConfig.pipelineConnect = false; // Disable pipelining for stability

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

// Optimize connection string for Reserved VM - relax channel_binding for WebSocket compatibility
const connectionString = process.env.DATABASE_URL.replace('channel_binding=require', 'channel_binding=prefer');

// Configure pool for Reserved VM deployment with proper connection limits and timeouts
export const pool = new Pool({ 
  connectionString,
  max: 10, // Maximum pool size for Reserved VM
  idleTimeoutMillis: 30000, // Close idle connections after 30s
  connectionTimeoutMillis: 20000, // Increased connection timeout for Reserved VM
  keepAlive: true, // Enable TCP keep-alive
  keepAliveInitialDelayMillis: 10000, // Keep-alive delay
});

// Increase max listeners for WebSocket to prevent memory leak warnings
pool.on('connect', (client) => {
  if (client && typeof client.setMaxListeners === 'function') {
    client.setMaxListeners(20);
  }
});

// Handle connection errors gracefully
pool.on('error', (err) => {
  console.error('⚠️ Database pool error:', err.message);
});

export const db = drizzle({ client: pool, schema });