import { PaymentTimeoutException, TimeoutPhase } from './payment-exceptions.js';
import { PaymentProvider } from '@platform/types';

export interface TimeoutPolicyConfig {
  connectTimeoutMs?: number;
  responseTimeoutMs?: number;
  totalTimeoutMs?: number;
  provider?: PaymentProvider;
  operation?: string;
}

export const DEFAULT_TIMEOUT_POLICY: Required<Omit<TimeoutPolicyConfig, 'provider' | 'operation'>> = {
  connectTimeoutMs: 3000,
  responseTimeoutMs: 5000,
  totalTimeoutMs: 8000,
};

/**
 * Validates and normalizes timeout policy configuration.
 */
export function validateTimeoutConfig(config?: TimeoutPolicyConfig): Required<Omit<TimeoutPolicyConfig, 'provider' | 'operation'>> {
  const connect = config?.connectTimeoutMs ?? DEFAULT_TIMEOUT_POLICY.connectTimeoutMs;
  const response = config?.responseTimeoutMs ?? DEFAULT_TIMEOUT_POLICY.responseTimeoutMs;
  const total = config?.totalTimeoutMs ?? Math.max(DEFAULT_TIMEOUT_POLICY.totalTimeoutMs, connect + response);

  if (connect <= 0 || !Number.isFinite(connect)) {
    throw new Error(`Invalid connectTimeoutMs: Must be a positive finite number, received ${connect}`);
  }
  if (response <= 0 || !Number.isFinite(response)) {
    throw new Error(`Invalid responseTimeoutMs: Must be a positive finite number, received ${response}`);
  }
  if (total <= 0 || !Number.isFinite(total)) {
    throw new Error(`Invalid totalTimeoutMs: Must be a positive finite number, received ${total}`);
  }

  return {
    connectTimeoutMs: Math.round(connect),
    responseTimeoutMs: Math.round(response),
    totalTimeoutMs: Math.round(total),
  };
}

/**
 * Wraps an asynchronous operation with an AbortSignal and strict deadline timeout.
 * Rejects with a PaymentTimeoutException if the deadline expires before completion.
 */
export async function withTimeout<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  config?: TimeoutPolicyConfig & { phase?: TimeoutPhase }
): Promise<T> {
  const normalized = validateTimeoutConfig(config);
  const phase: TimeoutPhase = config?.phase || 'response';
  const timeoutMs =
    phase === 'connect'
      ? normalized.connectTimeoutMs
      : phase === 'total'
      ? normalized.totalTimeoutMs
      : normalized.responseTimeoutMs;

  const controller = new AbortController();
  let timerId: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timerId = setTimeout(() => {
      controller.abort();
      reject(
        new PaymentTimeoutException(
          `Payment operation '${config?.operation || 'unspecified'}' timed out after ${timeoutMs}ms (${phase} phase).`,
          {
            provider: config?.provider,
            operation: config?.operation,
            timeoutPhase: phase,
            timeoutMs,
          }
        )
      );
    }, timeoutMs);
  });

  try {
    return await Promise.race([operation(controller.signal), timeoutPromise]);
  } finally {
    if (timerId !== undefined) {
      clearTimeout(timerId);
    }
  }
}
