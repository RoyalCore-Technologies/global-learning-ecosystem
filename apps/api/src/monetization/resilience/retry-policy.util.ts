import { PaymentGatewayException } from './payment-exceptions.js';
import { PaymentProvider } from '@platform/types';

export interface RetryPolicyConfig {
  maxAttempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  backoffFactor?: number;
  provider?: PaymentProvider;
  operation?: string;
  sleeper?: (ms: number) => Promise<void>;
  onRetry?: (attempt: number, error: unknown, delayMs: number) => void;
  shouldRetry?: (error: unknown, attempt: number) => boolean;
}

export const DEFAULT_RETRY_CONFIG: Required<Omit<RetryPolicyConfig, 'provider' | 'operation' | 'sleeper' | 'onRetry' | 'shouldRetry'>> = {
  maxAttempts: 3,
  baseDelayMs: 500,
  maxDelayMs: 5000,
  backoffFactor: 2,
};

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Parses a standard HTTP Retry-After header or millisecond property.
 * Handles integer seconds (e.g. "30") and HTTP-date strings (e.g. "Wed, 21 Oct 2026 07:28:00 GMT").
 * Bounded by maxDelayMs to prevent unbounded sleep intervals.
 */
export function parseRetryAfter(
  retryAfter: string | number | undefined,
  maxDelayMs: number = DEFAULT_RETRY_CONFIG.maxDelayMs
): number | undefined {
  if (retryAfter === undefined || retryAfter === null || retryAfter === '') {
    return undefined;
  }

  let delayMs: number | undefined;

  if (typeof retryAfter === 'number') {
    // If <= 1000, treat as seconds, otherwise as milliseconds
    delayMs = retryAfter < 1000 ? retryAfter * 1000 : retryAfter;
  } else if (typeof retryAfter === 'string') {
    const trimmed = retryAfter.trim();
    const parsedSeconds = parseInt(trimmed, 10);
    if (!isNaN(parsedSeconds) && String(parsedSeconds) === trimmed) {
      delayMs = parsedSeconds * 1000;
    } else {
      const parsedDate = Date.parse(trimmed);
      if (!isNaN(parsedDate)) {
        delayMs = Math.max(0, parsedDate - Date.now());
      }
    }
  }

  if (delayMs !== undefined && Number.isFinite(delayMs) && delayMs >= 0) {
    return Math.min(delayMs, maxDelayMs);
  }

  return undefined;
}

/**
 * Determines whether an error is transient and safe to retry.
 * Permanent failures (validation, authentication, card declines) strictly return false.
 */
export function isTransientError(error: unknown): boolean {
  if (error instanceof PaymentGatewayException) {
    return error.isRetryable;
  }

  if (error && typeof error === 'object') {
    const err = error as Record<string, any>;
    if (typeof err.isRetryable === 'boolean') {
      return err.isRetryable;
    }

    const status = err.status || err.statusCode || err.response?.status;
    if (typeof status === 'number') {
      if ([429, 502, 503, 504].includes(status)) {
        return true;
      }
      if ([400, 401, 402, 403, 404, 422].includes(status)) {
        return false;
      }
    }

    const code = err.code;
    if (typeof code === 'string') {
      if (['ETIMEDOUT', 'ECONNRESET', 'ECONNREFUSED', 'EAI_AGAIN', 'ENOTFOUND'].includes(code)) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Calculates exponential backoff with full jitter to prevent thundering herd.
 * Formula: randomBetween(0, min(maxDelay, baseDelay * factor^(attempt - 1)))
 */
export function calculateJitteredBackoff(
  attempt: number,
  baseDelayMs: number = DEFAULT_RETRY_CONFIG.baseDelayMs,
  maxDelayMs: number = DEFAULT_RETRY_CONFIG.maxDelayMs,
  factor: number = DEFAULT_RETRY_CONFIG.backoffFactor,
  retryAfterMs?: number
): number {
  if (retryAfterMs !== undefined && retryAfterMs > 0) {
    return Math.min(retryAfterMs, maxDelayMs);
  }

  const exponentialDelay = Math.min(maxDelayMs, baseDelayMs * Math.pow(factor, Math.max(0, attempt - 1)));
  // Full jitter: uniformly distributed between 0 and exponentialDelay
  return Math.floor(Math.random() * (exponentialDelay + 1));
}

/**
 * Executes an operation with bounded retries and exponential jittered backoff.
 */
export async function withRetry<T>(
  operation: (attempt: number) => Promise<T>,
  config?: RetryPolicyConfig
): Promise<T> {
  const maxAttempts = Math.max(1, config?.maxAttempts ?? DEFAULT_RETRY_CONFIG.maxAttempts);
  const baseDelayMs = Math.max(50, config?.baseDelayMs ?? DEFAULT_RETRY_CONFIG.baseDelayMs);
  const maxDelayMs = Math.max(baseDelayMs, config?.maxDelayMs ?? DEFAULT_RETRY_CONFIG.maxDelayMs);
  const backoffFactor = Math.max(1, config?.backoffFactor ?? DEFAULT_RETRY_CONFIG.backoffFactor);
  const sleep = config?.sleeper || defaultSleep;

  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await operation(attempt);
    } catch (err) {
      lastError = err;

      if (attempt >= maxAttempts) {
        break;
      }

      // Check if error is retryable
      const canRetry = config?.shouldRetry
        ? config.shouldRetry(err, attempt)
        : isTransientError(err);

      if (!canRetry) {
        throw err;
      }

      // Extract Retry-After if present on the error
      let explicitRetryAfter: number | undefined;
      if (err instanceof PaymentGatewayException && err.retryAfterMs !== undefined) {
        explicitRetryAfter = Math.min(err.retryAfterMs, maxDelayMs);
      } else if (err && typeof err === 'object') {
        const header = (err as Record<string, any>).headers?.['retry-after'] ||
          (err as Record<string, any>).retryAfter;
        explicitRetryAfter = parseRetryAfter(header, maxDelayMs);
      }

      const delayMs = calculateJitteredBackoff(
        attempt,
        baseDelayMs,
        maxDelayMs,
        backoffFactor,
        explicitRetryAfter
      );

      if (config?.onRetry) {
        config.onRetry(attempt, err, delayMs);
      }

      await sleep(delayMs);
    }
  }

  throw lastError;
}
