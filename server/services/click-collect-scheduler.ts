import { clickCollectSMSService } from './click-collect-sms';

export class ClickCollectScheduler {
  private interval: NodeJS.Timeout | null = null;
  private readonly CHECK_INTERVAL = 24 * 60 * 60 * 1000; // 24 hours

  start() {
    console.log('📅 Starting Click & Collect reminder scheduler (daily)');

    // Run immediately on startup
    this.processReminders();

    // Run daily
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
