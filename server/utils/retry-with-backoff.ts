interface RetryOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  retryableStatuses?: number[];
  onRetry?: (attempt: number, error: Error, delayMs: number) => void;
}

const DEFAULT_OPTIONS: Required<Omit<RetryOptions, 'onRetry'>> = {
  maxRetries: 3,
  baseDelayMs: 1000,
  maxDelayMs: 30000,
  retryableStatuses: [408, 429, 500, 502, 503, 504],
};

export class RetryableError extends Error {
  public readonly statusCode?: number;
  public readonly retryAfterMs?: number;

  constructor(message: string, statusCode?: number, retryAfterMs?: number) {
    super(message);
    this.name = 'RetryableError';
    this.statusCode = statusCode;
    this.retryAfterMs = retryAfterMs;
  }
}

export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  options?: RetryOptions
): Promise<T> {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= opts.maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error: any) {
      lastError = error instanceof Error ? error : new Error(String(error));

      if (attempt >= opts.maxRetries) break;

      const isRetryable =
        error instanceof RetryableError ||
        (error?.statusCode && opts.retryableStatuses.includes(error.statusCode)) ||
        error?.message?.includes('fetch') ||
        error?.message?.includes('ECONNRESET') ||
        error?.message?.includes('ETIMEDOUT') ||
        error?.message?.includes('rate limit');

      if (!isRetryable) throw lastError;

      let delayMs: number;
      if (error instanceof RetryableError && error.retryAfterMs) {
        delayMs = Math.min(error.retryAfterMs, opts.maxDelayMs);
      } else {
        delayMs = Math.min(
          opts.baseDelayMs * Math.pow(2, attempt) + Math.random() * 500,
          opts.maxDelayMs
        );
      }

      opts.onRetry?.(attempt + 1, lastError, delayMs);

      await new Promise(resolve => setTimeout(resolve, delayMs));
    }
  }

  throw lastError || new Error('Retry failed');
}
