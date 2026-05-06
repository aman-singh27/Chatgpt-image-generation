import { setTimeout as delay } from "node:timers/promises";
import { logger } from "../logger/logger.js";

interface RetryOptions {
  attempts: number;
  baseDelayMs: number;
  maxDelayMs?: number;
  label: string;
  isRetryable?: (error: unknown) => boolean;
}

export async function withRetry<T>(operation: () => Promise<T>, options: RetryOptions): Promise<T> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= options.attempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      const retryable = options.isRetryable?.(error) ?? true;

      if (!retryable || attempt >= options.attempts) {
        throw error;
      }

      const backoff = Math.min(
        options.maxDelayMs ?? options.baseDelayMs * 8,
        options.baseDelayMs * 2 ** (attempt - 1)
      );

      logger.warn({ err: error, attempt, backoff, label: options.label }, "operation retrying");
      await delay(backoff);
    }
  }

  throw lastError;
}
