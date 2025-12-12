import { Server } from 'http';

type CleanupCallback = () => Promise<void> | void;

interface CleanupTask {
  name: string;
  callback: CleanupCallback;
  priority: number;
}

class ShutdownManager {
  private tasks: CleanupTask[] = [];
  private isShuttingDown = false;
  private initialized = false;

  init(): void {
    if (this.initialized) return;
    this.initialized = true;

    process.on('SIGTERM', () => this.handleShutdown('SIGTERM'));
    process.on('SIGINT', () => this.handleShutdown('SIGINT'));
    process.on('uncaughtException', (error) => {
      console.error('Uncaught exception:', error);
      this.handleShutdown('uncaughtException');
    });

    console.log('🛡️ Shutdown manager initialized');
  }

  register(name: string, callback: CleanupCallback, priority: number = 10): void {
    this.tasks.push({ name, callback, priority });
    console.log(`📋 Registered cleanup task: ${name} (priority: ${priority})`);
  }

  deregister(name: string): void {
    this.tasks = this.tasks.filter(task => task.name !== name);
  }

  registerHttpServer(server: Server): void {
    this.register('HTTP Server', async () => {
      return new Promise<void>((resolve) => {
        server.close((err) => {
          if (err) {
            console.log('⚠️ HTTP server close error:', err.message);
          }
          resolve();
        });
        setTimeout(resolve, 2000);
      });
    }, 100);
  }

  private async handleShutdown(signal: string): Promise<void> {
    if (this.isShuttingDown) {
      console.log(`⏳ Shutdown already in progress, ignoring ${signal}`);
      return;
    }

    this.isShuttingDown = true;
    console.log(`\n🔄 Received ${signal}, starting graceful shutdown...`);

    const sortedTasks = [...this.tasks].sort((a, b) => a.priority - b.priority);

    for (const task of sortedTasks) {
      try {
        console.log(`🧹 Cleaning up: ${task.name}`);
        await Promise.race([
          task.callback(),
          new Promise(resolve => setTimeout(resolve, 5000))
        ]);
        console.log(`✅ Cleaned up: ${task.name}`);
      } catch (error: any) {
        console.error(`❌ Error cleaning up ${task.name}:`, error.message);
      }
    }

    console.log('👋 Graceful shutdown complete');
    process.exit(0);
  }
}

export const shutdownManager = new ShutdownManager();

export async function waitForPort(port: number, maxRetries: number = 5, delayMs: number = 500): Promise<boolean> {
  const net = await import('net');
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    const isAvailable = await new Promise<boolean>((resolve) => {
      const server = net.createServer();
      
      server.once('error', () => {
        resolve(false);
      });
      
      server.once('listening', () => {
        server.close(() => resolve(true));
      });
      
      server.listen(port, '0.0.0.0');
    });

    if (isAvailable) {
      return true;
    }

    console.log(`⏳ Port ${port} in use, waiting... (attempt ${attempt}/${maxRetries})`);
    await new Promise(resolve => setTimeout(resolve, delayMs));
  }

  return false;
}
