import { Pool, neonConfig } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-serverless';
import ws from "ws";
import * as schema from "@shared/schema";

neonConfig.webSocketConstructor = ws;

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

// Configure pool for Reserved VM deployment with proper connection limits
export const pool = new Pool({ 
  connectionString: process.env.DATABASE_URL,
  max: 10, // Maximum pool size for Reserved VM
  idleTimeoutMillis: 30000, // Close idle connections after 30s
  connectionTimeoutMillis: 10000, // Connection timeout
});

// Increase max listeners for WebSocket to prevent memory leak warnings
pool.on('connect', (client) => {
  if (client && typeof client.setMaxListeners === 'function') {
    client.setMaxListeners(20);
  }
});

export const db = drizzle({ client: pool, schema });