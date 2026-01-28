import { Pool, neonConfig } from '@neondatabase/serverless';
import { neon } from '@neondatabase/serverless';
import { drizzle as drizzleNeon } from 'drizzle-orm/neon-serverless';
import { drizzle as drizzleHttp } from 'drizzle-orm/neon-http';
import ws from "ws";
import * as schema from "@shared/schema";

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

// Determine if running in production (Reserved VM/Autoscale)
const isProduction = process.env.NODE_ENV === 'production';

// Optimize connection string for compatibility
const connectionString = process.env.DATABASE_URL.replace('channel_binding=require', 'channel_binding=prefer');

// Use HTTP driver for production (more stable for Reserved VM/Autoscale)
// Use WebSocket pooling for development (better for long-running connections)
let pool: Pool | null = null;

if (isProduction) {
  console.log('📡 Using Neon HTTP driver for production stability');
} else {
  // Configure WebSocket for development
  neonConfig.webSocketConstructor = ws;
  neonConfig.pipelineConnect = false;
  
  pool = new Pool({ 
    connectionString,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 20000,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10000,
  });

  pool.on('connect', (client) => {
    if (client && typeof client.setMaxListeners === 'function') {
      client.setMaxListeners(20);
    }
  });

  pool.on('error', (err) => {
    console.error('⚠️ Database pool error:', err.message);
  });
}

// Create the appropriate drizzle instance
export const db = isProduction
  ? drizzleHttp(neon(connectionString), { schema })
  : drizzleNeon({ client: pool!, schema });

export { pool };