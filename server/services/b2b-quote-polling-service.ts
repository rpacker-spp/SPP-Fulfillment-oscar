// B2B Quote Polling Service
// Polls BigCommerce B2B API for new quotes since webhooks are not available
import { DatabaseStorage } from "../storage";
import { B2BAutomationService } from "./b2b-auto-service";

interface B2BQuote {
  quoteId: number;
  quoteNumber: string;
  status: number;
  createdAt: number;
  contactInfo?: {
    email?: string;
    name?: string;
  };
  totalAmount?: number;
  grandTotal?: number;
  createdBy?: string;
  shippingMethod?: {
    id?: string;
    cost?: number;
    type?: string;
    description?: string;
  };
  shippingTotal?: number;
}

export class B2BQuotePollingService {
  private static instance: B2BQuotePollingService;
  private storage: DatabaseStorage;
  private automationService: B2BAutomationService;
  private pollingInterval: NodeJS.Timeout | null = null;
  private initialDelayTimer: NodeJS.Timeout | null = null;
  private lastPollTime: Date;
  private isPolling: boolean = false;
  private b2bApiToken: string;
  private storeHash: string;

  private constructor() {
    this.storage = new DatabaseStorage();
    this.automationService = new B2BAutomationService();
    // Will be initialized from database in start(), fallback to 1 hour ago
    this.lastPollTime = new Date(Date.now() - 60 * 60 * 1000);
    this.b2bApiToken = process.env.BIGCOMMERCE_V3_B2B_ACCESS_TOKEN || process.env.BC_B2B_API_TOKEN || '';
    this.storeHash = process.env.BIGCOMMERCE_STORE_HASH || '';
  }

  /**
   * Initialize lastPollTime from database to prevent re-processing quotes after restart
   */
  private async initializeLastPollTime(): Promise<void> {
    try {
      // Get the most recent automation log to determine where to start polling from
      const recentLogs = await this.storage.getB2bAutomationLogs(1);
      
      if (recentLogs && recentLogs.length > 0 && recentLogs[0].processedAt) {
        // Start from the last processed time, subtract 5 minutes for safety margin
        const lastProcessedTime = new Date(recentLogs[0].processedAt);
        this.lastPollTime = new Date(lastProcessedTime.getTime() - 5 * 60 * 1000);
        console.log(`📅 B2B Quote Polling: Initialized from database - last processed: ${lastProcessedTime.toISOString()}`);
      } else {
        // No previous logs, only look back 1 hour to avoid processing too many old quotes
        this.lastPollTime = new Date(Date.now() - 60 * 60 * 1000);
        console.log(`📅 B2B Quote Polling: No previous logs found, starting from 1 hour ago`);
      }
    } catch (error) {
      console.error('⚠️ Failed to initialize lastPollTime from database, using default:', error);
      // Keep the default 1 hour lookback
    }
  }

  static getInstance(): B2BQuotePollingService {
    if (!B2BQuotePollingService.instance) {
      B2BQuotePollingService.instance = new B2BQuotePollingService();
    }
    return B2BQuotePollingService.instance;
  }

  /**
   * Start polling for new B2B quotes every 5 minutes
   */
  async start(): Promise<void> {
    if (this.pollingInterval) {
      console.log('⚠️ B2B quote polling already running');
      return;
    }

    if (!this.b2bApiToken) {
      console.error('❌ Cannot start B2B quote polling: BIGCOMMERCE_V3_B2B_ACCESS_TOKEN not configured');
      return;
    }

    console.log('🔄 Starting B2B quote polling service (5-minute interval)');
    
    // Initialize lastPollTime from database before first poll
    await this.initializeLastPollTime();
    
    // Delay first poll by 60s to avoid hitting external APIs before the server is settled
    this.initialDelayTimer = setTimeout(async () => {
      this.initialDelayTimer = null;
      if (this.pollingInterval !== null) {
        try {
          await this.pollForNewQuotes();
        } catch (error) {
          console.error('❌ Initial B2B quote poll failed:', error);
        }
      }
    }, 60 * 1000);

    // Set up 5-minute polling interval
    this.pollingInterval = setInterval(async () => {
      await this.pollForNewQuotes();
    }, 5 * 60 * 1000); // 5 minutes in milliseconds

    console.log('✅ B2B quote polling service started');
  }

  /**
   * Stop the polling service
   */
  stop(): void {
    if (this.initialDelayTimer) {
      clearTimeout(this.initialDelayTimer);
      this.initialDelayTimer = null;
    }
    if (this.pollingInterval) {
      clearInterval(this.pollingInterval);
      this.pollingInterval = null;
      console.log('🛑 B2B quote polling service stopped');
    }
  }

  /**
   * Poll BigCommerce B2B API for new quotes
   */
  private async pollForNewQuotes(): Promise<void> {
    if (this.isPolling) {
      console.log('⏳ Previous poll still running, skipping...');
      return;
    }

    this.isPolling = true;
    const pollStartTime = new Date();

    try {
      console.log(`🔍 Polling for new B2B quotes (last check: ${this.lastPollTime.toISOString()})`);

      // Fetch all quotes from BigCommerce B2B API
      const quotes = await this.fetchQuotesFromAPI();

      if (!quotes || quotes.length === 0) {
        console.log('📭 No quotes found in B2B API');
        // Only advance lastPollTime if fetch was successful (quotes is not null)
        if (quotes !== null) {
          this.lastPollTime = pollStartTime;
        }
        return;
      }

      console.log(`📦 Fetched ${quotes.length} total quotes from B2B API`);

      // Filter for quotes created since last poll
      const newQuotes = quotes.filter((quote: B2BQuote) => {
        const quoteCreatedAt = new Date(quote.createdAt * 1000); // Convert Unix timestamp to Date
        return quoteCreatedAt > this.lastPollTime;
      });

      if (newQuotes.length === 0) {
        console.log('✅ No new quotes since last poll');
        this.lastPollTime = pollStartTime;
        return;
      }

      console.log(`🆕 Found ${newQuotes.length} new quotes to process`);

      // Process each new quote
      for (const quote of newQuotes) {
        await this.processNewQuote(quote);
      }

      // Only advance lastPollTime after successful processing
      this.lastPollTime = pollStartTime;
      console.log(`✅ Quote polling completed. Next poll in 5 minutes.`);

    } catch (error) {
      console.error('❌ Error polling for B2B quotes:', error);
      // DO NOT advance lastPollTime on errors - retry same time window on next poll
    } finally {
      this.isPolling = false;
    }
  }

  /**
   * Fetch quotes from BigCommerce B2B API with pagination support
   * Returns null on error to distinguish from empty results
   */
  private async fetchQuotesFromAPI(): Promise<B2BQuote[] | null> {
    try {
      const allQuotes: B2BQuote[] = [];
      let page = 1;
      const limit = 250; // Maximum items per page
      const maxPages = 1; // Only fetch first page (250 most recent quotes)
      
      while (page <= maxPages) {
        // Create abort controller for timeout
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 30000); // 30 second timeout
        
        try {
          const response = await fetch(
            `https://api-b2b.bigcommerce.com/api/v3/io/rfq?page=${page}&limit=${limit}`,
            {
              headers: {
                'X-Auth-Token': this.b2bApiToken,
                'X-Store-Hash': this.storeHash,
                'Accept': 'application/json',
                'Content-Type': 'application/json'
              },
              signal: controller.signal
            }
          );
          
          clearTimeout(timeoutId);
        
          if (!response.ok) {
            const errorText = await response.text();
            console.error('❌ B2B API error:', response.status, errorText);
            // Return null to indicate error (don't advance lastPollTime)
            return null;
          }

          const data = await response.json();
          const quotes = data.data || [];

          if (quotes.length === 0) {
            // No more quotes, end pagination
            break;
          }

          allQuotes.push(...quotes);

          // If we got fewer quotes than the limit, this is the last page
          if (quotes.length < limit) {
            break;
          }

          page++;
        } catch (fetchError: any) {
          clearTimeout(timeoutId);
          if (fetchError.name === 'AbortError') {
            console.error('❌ B2B API request timeout after 30 seconds');
            return null;
          }
          throw fetchError;
        }
      }

      console.log(`📋 Fetched ${allQuotes.length} total quotes across ${page - 1} page(s)${page > maxPages ? ' (max pages reached)' : ''}`);
      return allQuotes;

    } catch (error) {
      console.error('❌ Error fetching quotes from B2B API:', error);
      // Return null to indicate error (don't advance lastPollTime)
      return null;
    }
  }

  /**
   * Process a newly detected quote
   */
  private async processNewQuote(quote: B2BQuote): Promise<void> {
    try {
      const quoteNumber = quote.quoteNumber;
      const quoteId = quote.quoteId;

      console.log(`🔔 New quote detected: ${quoteNumber} (ID: ${quoteId})`);

      // Check if quote already has shipping applied (skip if yes)
      if (quote.shippingMethod?.id && (quote.shippingTotal ?? 0) > 0) {
        console.log(`⏭️ Quote ${quoteNumber} already has shipping, skipping`);
        return;
      }

      // Check if we've already SUCCESSFULLY processed this quote
      const existingLogs = await this.storage.getB2bAutomationLogsByQuoteId(quoteId.toString());
      const hasSuccessfulLog = existingLogs?.some(log => log.status === 'success');
      
      if (hasSuccessfulLog) {
        console.log(`⏭️ Quote ${quoteNumber} already successfully processed, skipping`);
        return;
      }
      
      // If there are failed logs, we'll retry the automation
      if (existingLogs && existingLogs.length > 0) {
        console.log(`🔄 Quote ${quoteNumber} has failed attempts, retrying automation...`);
      }

      // Determine if quote was created by admin or customer
      const createdByAdmin = this.isCreatedByAdmin(quote);

      // Build quote payload for automation service
      const quotePayload = {
        id: quoteId.toString(),
        bcQuoteId: quoteNumber,
        customerEmail: quote.contactInfo?.email || '',
        customerName: quote.contactInfo?.name || '',
        totalAmount: quote.totalAmount || quote.grandTotal || 0,
        createdBy: quote.createdBy,
        createdByAdmin,
        status: this.getQuoteStatusName(quote.status),
      };

      console.log(`🚀 Triggering automation for quote ${quoteNumber}`);

      // Trigger the automation service with 60 second timeout
      const timeoutPromise = new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Automation timeout after 60s')), 60000)
      );
      
      await Promise.race([
        this.automationService.processQuoteCreated(quotePayload),
        timeoutPromise
      ]);

      console.log(`✅ Quote ${quoteNumber} processed successfully`);

    } catch (error) {
      console.error(`❌ Error processing quote ${quote.quoteNumber}:`, error);
    }
  }

  /**
   * Determine if quote was created by admin/sales rep
   */
  private isCreatedByAdmin(quote: B2BQuote): boolean {
    // If createdBy is the quotes email or admin-like, it's created by admin
    const adminEmails = [
      'quotes@superpharmacyplus.com.au',
      'admin@',
      'sales@',
    ];

    const createdBy = quote.createdBy?.toLowerCase() || '';
    return adminEmails.some(email => createdBy.includes(email));
  }

  /**
   * Convert quote status number to name
   */
  private getQuoteStatusName(status: number): string {
    const statusMap: Record<number, string> = {
      0: 'Pending',
      1: 'Approved',
      2: 'Declined',
      3: 'Expired',
      4: 'Ordered',
      5: 'Draft',
      6: 'Cancelled',
    };
    return statusMap[status] || 'Unknown';
  }
}
