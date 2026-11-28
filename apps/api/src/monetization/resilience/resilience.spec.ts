import { describe, it, expect, vi } from 'vitest';
import {
  PaymentGatewayException,
  PaymentAuthenticationException,
  PaymentValidationException,
  PaymentRateLimitException,
  PaymentTimeoutException,
  PaymentNetworkException,
  PaymentProviderUnavailableException,
  PaymentCardDeclinedException,
  PaymentWebhookSignatureException,
  sanitizeSensitiveData,
} from './payment-exceptions.js';
import {
  DEFAULT_TIMEOUT_POLICY,
  validateTimeoutConfig,
  withTimeout,
} from './timeout.util.js';
import {
  DEFAULT_RETRY_CONFIG,
  parseRetryAfter,
  isTransientError,
  calculateJitteredBackoff,
  withRetry,
} from './retry-policy.util.js';
import {
  generateIdempotencyKey,
  isValidIdempotencyKey,
  generateCorrelationTraceId,
} from './idempotency.util.js';

describe('Monetization Provider-Neutral Resilience Foundation (Stage 3.1)', () => {
  describe('Normalized Exception Hierarchy & Classification', () => {
    it('instantiates base PaymentGatewayException with standard defaults', () => {
      const err = new PaymentGatewayException('General gateway error', {
        provider: 'STRIPE',
        operation: 'create_checkout',
      });

      expect(err.name).toBe('PaymentGatewayException');
      expect(err.code).toBe('GATEWAY_ERROR');
      expect(err.status).toBe(500);
      expect(err.isRetryable).toBe(false);
      expect(err.provider).toBe('STRIPE');
      expect(err.operation).toBe('create_checkout');
      expect(err instanceof Error).toBe(true);
    });

    it('classifies PaymentAuthenticationException as permanent (non-retryable, 401)', () => {
      const err = new PaymentAuthenticationException('Invalid API key provided');
      expect(err.code).toBe('AUTHENTICATION_FAILED');
      expect(err.status).toBe(401);
      expect(err.isRetryable).toBe(false);
    });

    it('classifies PaymentValidationException as permanent (non-retryable, 400)', () => {
      const err = new PaymentValidationException('Unsupported currency code');
      expect(err.code).toBe('VALIDATION_ERROR');
      expect(err.status).toBe(400);
      expect(err.isRetryable).toBe(false);
    });

    it('classifies PaymentRateLimitException as transient (retryable, 429)', () => {
      const err = new PaymentRateLimitException('Rate limit exceeded', {
        retryAfterMs: 2500,
      });
      expect(err.code).toBe('RATE_LIMIT_EXCEEDED');
      expect(err.status).toBe(429);
      expect(err.isRetryable).toBe(true);
      expect(err.retryAfterMs).toBe(2500);
    });

    it('classifies PaymentTimeoutException as transient (retryable, 504)', () => {
      const err = new PaymentTimeoutException('Connection timed out', {
        timeoutPhase: 'connect',
        timeoutMs: 3000,
      });
      expect(err.code).toBe('NETWORK_TIMEOUT');
      expect(err.status).toBe(504);
      expect(err.isRetryable).toBe(true);
      expect(err.timeoutPhase).toBe('connect');
      expect(err.timeoutMs).toBe(3000);
    });

    it('classifies PaymentNetworkException as transient (retryable, 502)', () => {
      const err = new PaymentNetworkException('Socket hang up');
      expect(err.code).toBe('NETWORK_ERROR');
      expect(err.status).toBe(502);
      expect(err.isRetryable).toBe(true);
    });

    it('classifies PaymentProviderUnavailableException as transient (retryable, 503)', () => {
      const err = new PaymentProviderUnavailableException('Service temporarily down');
      expect(err.code).toBe('PROVIDER_UNAVAILABLE');
      expect(err.status).toBe(503);
      expect(err.isRetryable).toBe(true);
    });

    it('classifies PaymentCardDeclinedException as permanent (non-retryable, 402)', () => {
      const err = new PaymentCardDeclinedException('Card declined by issuer', {
        declineCode: 'insufficient_funds',
      });
      expect(err.code).toBe('CARD_DECLINED');
      expect(err.status).toBe(402);
      expect(err.isRetryable).toBe(false);
      expect(err.declineCode).toBe('insufficient_funds');
    });

    it('classifies PaymentWebhookSignatureException as permanent (non-retryable, 401)', () => {
      const err = new PaymentWebhookSignatureException('HMAC mismatch');
      expect(err.code).toBe('INVALID_WEBHOOK_SIGNATURE');
      expect(err.status).toBe(401);
      expect(err.isRetryable).toBe(false);
    });
  });

  describe('Sensitive Data Redaction & Sanitization', () => {
    it('redacts sensitive credentials and secrets in error details and messages', () => {
      const sensitiveDetails = {
        apiKey: 'sk_test_super_secret_unmasked_value_123',
        stripe_secret: 'whsec_secret_signing_key_456',
        authHeader: 'Bearer token_789',
        normalField: 'course_123',
        amount: 2900,
      };

      const err = new PaymentGatewayException('Operation failed with sensitive details', {
        details: sensitiveDetails,
      });

      expect(err.details?.apiKey).toBe('[REDACTED]');
      expect(err.details?.stripe_secret).toBe('[REDACTED]');
      expect(err.details?.authHeader).toBe('[REDACTED]');
      expect(err.details?.normalField).toBe('course_123');
      expect(err.details?.amount).toBe(2900);
    });

    it('redacts credit card numbers matching PAN regex pattern', () => {
      const messageWithCard = 'Payment failed for card 4242 4242 4242 4242 at gateway';
      const sanitized = sanitizeSensitiveData(messageWithCard);
      expect(sanitized).toBe('Payment failed for card [REDACTED_CARD_NUMBER] at gateway');
      expect(sanitized).not.toContain('4242');
    });

    it('recursively sanitizes nested objects and arrays', () => {
      const complex = {
        meta: {
          client_secret: 'pi_secret_9999',
          user_id: 'usr-123',
        },
        items: [{ token: 'tok_abc' }, { id: 'item_1' }],
      };

      const cleaned = sanitizeSensitiveData(complex);
      expect(cleaned.meta.client_secret).toBe('[REDACTED]');
      expect(cleaned.meta.user_id).toBe('usr-123');
      expect(cleaned.items[0].token).toBe('[REDACTED]');
      expect(cleaned.items[1].id).toBe('item_1');
    });
  });

  describe('Configurable Timeout Utilities', () => {
    it('validates timeout configuration and enforces defaults', () => {
      expect(DEFAULT_TIMEOUT_POLICY.connectTimeoutMs).toBe(3000);
      expect(DEFAULT_TIMEOUT_POLICY.responseTimeoutMs).toBe(5000);
      expect(DEFAULT_TIMEOUT_POLICY.totalTimeoutMs).toBe(8000);

      const validated = validateTimeoutConfig({
        connectTimeoutMs: 1500,
        responseTimeoutMs: 4000,
      });
      expect(validated.connectTimeoutMs).toBe(1500);
      expect(validated.responseTimeoutMs).toBe(4000);
      expect(validated.totalTimeoutMs).toBe(DEFAULT_TIMEOUT_POLICY.totalTimeoutMs);
    });

    it('rejects invalid, negative, or non-finite timeout values', () => {
      expect(() => validateTimeoutConfig({ connectTimeoutMs: -100 })).toThrow(/positive finite number/);
      expect(() => validateTimeoutConfig({ responseTimeoutMs: 0 })).toThrow(/positive finite number/);
      expect(() => validateTimeoutConfig({ totalTimeoutMs: NaN })).toThrow(/positive finite number/);
    });

    it('resolves successfully when operation completes within timeout', async () => {
      const result = await withTimeout(
        async () => {
          return 'success_payload';
        },
        { responseTimeoutMs: 500 }
      );

      expect(result).toBe('success_payload');
    });

    it('aborts and rejects with PaymentTimeoutException when operation exceeds timeout', async () => {
      let signalAborted = false;

      await expect(
        withTimeout(
          async (signal) => {
            signal.addEventListener('abort', () => {
              signalAborted = true;
            });
            await new Promise((resolve) => setTimeout(resolve, 200));
            return 'should_not_reach';
          },
          { responseTimeoutMs: 50, operation: 'checkout_create' }
        )
      ).rejects.toThrow(PaymentTimeoutException);

      expect(signalAborted).toBe(true);
    });
  });

  describe('Bounded Retry Utilities & Backoff with Jitter', () => {
    it('identifies transient errors correctly', () => {
      expect(isTransientError(new PaymentRateLimitException('Rate limit'))).toBe(true);
      expect(isTransientError(new PaymentTimeoutException('Timeout', { timeoutMs: 3000 }))).toBe(true);
      expect(isTransientError(new PaymentNetworkException('Network error'))).toBe(true);
      expect(isTransientError(new PaymentProviderUnavailableException('Unavailable'))).toBe(true);
      expect(isTransientError({ status: 503 })).toBe(true);
      expect(isTransientError({ status: 429 })).toBe(true);
      expect(isTransientError({ code: 'ECONNRESET' })).toBe(true);

      // Permanent failures
      expect(isTransientError(new PaymentAuthenticationException('Auth error'))).toBe(false);
      expect(isTransientError(new PaymentValidationException('Validation error'))).toBe(false);
      expect(isTransientError(new PaymentCardDeclinedException('Declined'))).toBe(false);
      expect(isTransientError({ status: 400 })).toBe(false);
      expect(isTransientError({ status: 401 })).toBe(false);
      expect(isTransientError({ status: 422 })).toBe(false);
    });

    it('parses Retry-After header for integer seconds and HTTP-date formats', () => {
      expect(parseRetryAfter('12', 60000)).toBe(12000);
      expect(parseRetryAfter(5, 60000)).toBe(5000);
      expect(parseRetryAfter('invalid_format', 60000)).toBeUndefined();
      expect(parseRetryAfter(undefined, 60000)).toBeUndefined();

      // Future HTTP-date string
      const futureDate = new Date(Date.now() + 15000).toUTCString();
      const parsedMs = parseRetryAfter(futureDate, 60000);
      expect(parsedMs).toBeDefined();
      expect(parsedMs!).toBeGreaterThan(10000);
      expect(parsedMs!).toBeLessThanOrEqual(16000);

      // Bounded by maxDelayMs
      expect(parseRetryAfter('120', 10000)).toBe(10000);
    });

    it('calculates jittered exponential backoff within bounds', () => {
      for (let i = 0; i < 20; i++) {
        const delay = calculateJitteredBackoff(1, 500, 5000, 2);
        expect(delay).toBeGreaterThanOrEqual(0);
        expect(delay).toBeLessThanOrEqual(500);
      }

      for (let i = 0; i < 20; i++) {
        const delayAttempt3 = calculateJitteredBackoff(3, 500, 5000, 2); // 500 * 2^2 = 2000
        expect(delayAttempt3).toBeGreaterThanOrEqual(0);
        expect(delayAttempt3).toBeLessThanOrEqual(2000);
      }

      // Explicit Retry-After overrides exponential calculation
      const retryAfterDelay = calculateJitteredBackoff(1, 500, 5000, 2, 3500);
      expect(retryAfterDelay).toBe(3500);
    });

    it('succeeds on first attempt without retrying when operation succeeds', async () => {
      const mockOp = vi.fn().mockResolvedValue('ok');
      const mockSleep = vi.fn();

      const result = await withRetry(mockOp, {
        maxAttempts: 3,
        sleeper: mockSleep,
      });

      expect(result).toBe('ok');
      expect(mockOp).toHaveBeenCalledTimes(1);
      expect(mockSleep).not.toHaveBeenCalled();
    });

    it('retries transient failures up to maxAttempts and succeeds', async () => {
      const mockOp = vi
        .fn()
        .mockRejectedValueOnce(new PaymentNetworkException('Network flicker'))
        .mockRejectedValueOnce(new PaymentRateLimitException('Rate limit'))
        .mockResolvedValueOnce('eventual_success');

      const mockSleep = vi.fn().mockResolvedValue(undefined);
      const onRetry = vi.fn();

      const result = await withRetry(mockOp, {
        maxAttempts: 3,
        baseDelayMs: 100,
        sleeper: mockSleep,
        onRetry,
      });

      expect(result).toBe('eventual_success');
      expect(mockOp).toHaveBeenCalledTimes(3);
      expect(mockSleep).toHaveBeenCalledTimes(2);
      expect(onRetry).toHaveBeenCalledTimes(2);
    });

    it('fails immediately without retrying on permanent failures', async () => {
      const mockOp = vi.fn().mockRejectedValue(new PaymentAuthenticationException('Bad API key'));
      const mockSleep = vi.fn();

      await expect(
        withRetry(mockOp, {
          maxAttempts: 3,
          sleeper: mockSleep,
        })
      ).rejects.toThrow(PaymentAuthenticationException);

      expect(mockOp).toHaveBeenCalledTimes(1);
      expect(mockSleep).not.toHaveBeenCalled();
    });

    it('throws the last transient error when maxAttempts is exhausted', async () => {
      const mockOp = vi.fn().mockRejectedValue(new PaymentProviderUnavailableException('Service down'));
      const mockSleep = vi.fn().mockResolvedValue(undefined);

      await expect(
        withRetry(mockOp, {
          maxAttempts: 3,
          sleeper: mockSleep,
        })
      ).rejects.toThrow(PaymentProviderUnavailableException);

      expect(mockOp).toHaveBeenCalledTimes(3);
      expect(mockSleep).toHaveBeenCalledTimes(2);
    });
  });

  describe('Stable Idempotency Key Generation', () => {
    it('produces deterministic and stable keys for identical operation parameters', () => {
      const params = {
        operation: 'checkout',
        userId: '00000000-0000-0000-0000-000000000001',
        entityId: 'course_123',
        amountMinorUnits: 2900,
        currency: 'USD',
      };

      const key1 = generateIdempotencyKey(params);
      const key2 = generateIdempotencyKey(params);

      expect(key1).toBe(key2);
      expect(key1.startsWith('idem_checkout_')).toBe(true);
      expect(isValidIdempotencyKey(key1)).toBe(true);
    });

    it('produces distinct keys when operation parameters change', () => {
      const base = {
        operation: 'checkout',
        userId: '00000000-0000-0000-0000-000000000001',
        entityId: 'course_123',
        amountMinorUnits: 2900,
        currency: 'USD',
      };

      const key1 = generateIdempotencyKey(base);
      const keyDiffOp = generateIdempotencyKey({ ...base, operation: 'refund' });
      const keyDiffUser = generateIdempotencyKey({ ...base, userId: '00000000-0000-0000-0000-000000000002' });
      const keyDiffAmount = generateIdempotencyKey({ ...base, amountMinorUnits: 4900 });
      const keyDiffEntity = generateIdempotencyKey({ ...base, entityId: 'course_456' });
      const keyWithNonce = generateIdempotencyKey({ ...base, nonce: 'attempt_2' });

      expect(key1).not.toBe(keyDiffOp);
      expect(key1).not.toBe(keyDiffUser);
      expect(key1).not.toBe(keyDiffAmount);
      expect(key1).not.toBe(keyDiffEntity);
      expect(key1).not.toBe(keyWithNonce);
    });

    it('guarantees zero sensitive data or credentials are embedded in the key', () => {
      const params = {
        operation: 'checkout',
        userId: 'usr-sensitive-1234567890',
        entityId: 'tier_pro',
        amountMinorUnits: 7900,
        currency: 'EUR',
      };

      const key = generateIdempotencyKey(params);
      expect(key).not.toContain('usr-sensitive');
      expect(key).not.toContain('tier_pro');
      expect(key).not.toContain('7900');
      expect(isValidIdempotencyKey(key)).toBe(true);
    });

    it('validates idempotency key format correctly', () => {
      expect(isValidIdempotencyKey('idem_checkout_a1b2c3d4e5f607182930415263748596')).toBe(true);
      expect(isValidIdempotencyKey('idem_refund_1234567890abcdef1234567890abcdef')).toBe(true);
      expect(isValidIdempotencyKey('invalid_prefix_12345')).toBe(false);
      expect(isValidIdempotencyKey('idem_checkout_short')).toBe(false);
      expect(isValidIdempotencyKey(null)).toBe(false);
      expect(isValidIdempotencyKey(undefined)).toBe(false);
      expect(isValidIdempotencyKey(12345)).toBe(false);
    });

    it('generates unique correlation trace IDs', () => {
      const trace1 = generateCorrelationTraceId();
      const trace2 = generateCorrelationTraceId();
      expect(trace1).not.toBe(trace2);
      expect(trace1.startsWith('req_')).toBe(true);
    });
  });
});
