import { describe, it, expect, vi } from 'vitest';
import type { EmailProviderAdapter } from './email.adapter.js';
import {
  EmailOutboxCoordinator,
  InMemoryEmailOutboxStore,
  computeEmailBackoffSeconds,
  sanitizeEmailError,
} from './email-outbox.js';

describe('EmailOutboxCoordinator — Idempotency, Retry Backoff & Dead-Lettering', () => {
  it('deduplicates enqueue requests by idempotencyKey', async () => {
    const adapter: EmailProviderAdapter = {
      providerName: 'LOCAL_MOCK',
      sendEmail: vi.fn().mockResolvedValue({
        provider: 'LOCAL_MOCK',
        messageId: 'msg-1',
        status: 'QUEUED_LOCAL',
      }),
    };
    const outbox = new EmailOutboxCoordinator(adapter);
    const first = await outbox.enqueue('consent-tok-1', {
      to: 'guardian@example.org',
      subject: 'Consent Request',
      html: '<p>Verify</p>',
    });
    const dup = await outbox.enqueue('consent-tok-1', {
      to: 'guardian@example.org',
      subject: 'Consent Request',
      html: '<p>Verify</p>',
    });

    expect(first.duplicate).toBe(false);
    expect(dup.duplicate).toBe(true);
    expect(dup.record.id).toBe(first.record.id);

    const run = await outbox.processReadyBatch();
    expect(run).toEqual({ processed: 1, sent: 1, retried: 0, deadLettered: 0 });
    expect(adapter.sendEmail).toHaveBeenCalledTimes(1);
  });

  it('retries with bounded exponential backoff and dead-letters after maxAttempts while redacting secrets', async () => {
    const adapter: EmailProviderAdapter = {
      providerName: 'RESEND',
      sendEmail: vi.fn().mockResolvedValue({
        provider: 'RESEND',
        messageId: '',
        status: 'RATE_LIMITED',
        error: 'HTTP 429 for guardian@family.org with key re_secret_abc123',
      }),
    };
    const store = new InMemoryEmailOutboxStore();
    const outbox = new EmailOutboxCoordinator(adapter, store, {
      maxAttempts: 2,
      baseBackoffSeconds: 30,
      maxBackoffSeconds: 3600,
    });

    const t0 = new Date('2026-12-15T12:00:00.000Z');
    await outbox.enqueue(
      'retry-key-1',
      { to: 'guardian@family.org', subject: 'Alert', html: '<p>Hi</p>' },
      t0
    );

    const run1 = await outbox.processReadyBatch({ now: t0 });
    expect(run1).toEqual({ processed: 1, sent: 0, retried: 1, deadLettered: 0 });

    const afterAttempt1 = await store.findByIdempotencyKey('retry-key-1');
    expect(afterAttempt1?.status).toBe('RETRY_PENDING');
    expect(afterAttempt1?.lastError).not.toContain('re_secret_abc123');
    expect(afterAttempt1?.lastError).not.toContain('guardian@family.org');
    expect(afterAttempt1?.lastError).toContain('[REDACTED]');

    // Before backoff window elapses -> nothing processed
    const runTooSoon = await outbox.processReadyBatch({
      now: new Date(t0.getTime() + 10_000),
    });
    expect(runTooSoon.processed).toBe(0);

    // After 30s backoff -> attempt 2 exhausts maxAttempts and dead-letters
    const run2 = await outbox.processReadyBatch({
      now: new Date(t0.getTime() + 31_000),
    });
    expect(run2).toEqual({ processed: 1, sent: 0, retried: 0, deadLettered: 1 });

    const finalRecord = await store.findByIdempotencyKey('retry-key-1');
    expect(finalRecord?.status).toBe('DEAD_LETTERED');
    expect(finalRecord?.attempts).toBe(2);
  });

  it('bounds exponential backoff and sanitizes error text', () => {
    expect(computeEmailBackoffSeconds(1, 30, 3600)).toBe(30);
    expect(computeEmailBackoffSeconds(2, 30, 3600)).toBe(60);
    expect(computeEmailBackoffSeconds(10, 30, 3600)).toBe(3600);
    expect(sanitizeEmailError('Bearer eyJhbGciOiJIUzI1NiJ9.abc user@domain.com')).toBe(
      '[REDACTED] [REDACTED_EMAIL]'
    );
  });
});
