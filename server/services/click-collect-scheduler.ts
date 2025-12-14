import { clickCollectSMSService } from './click-collect-sms';

export class ClickCollectScheduler {
  private interval: NodeJS.Timeout | null = null;
  private readonly CHECK_INTERVAL = 30 * 60 * 1000; // 30 minutes - to support hour-based triggers

  async start() {
    console.log('📅 Starting Click & Collect reminder scheduler (every 30 minutes)');

    // Wait for SMS service to be fully initialized before processing
    await clickCollectSMSService.waitForInit();

    // Run immediately on startup (after service is ready)
    this.processReminders();

    // Run every 30 minutes to support hour-based triggers
    this.interval = setInterval(() => {
      this.processReminders();
    }, this.CHECK_INTERVAL);
  }

  stop() {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
      console.log('⏸️ Click & Collect scheduler stopped');
    }
  }

  private async processReminders() {
    try {
      await clickCollectSMSService.processReminders();
    } catch (error) {
      console.error('❌ Error in Click & Collect scheduler:', error);
    }
  }
}

export const clickCollectScheduler = new ClickCollectScheduler();
