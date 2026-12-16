import { describe, it, expect, vi } from 'vitest';
import { InternalServerErrorException } from '@nestjs/common';
import { SafetyService } from './safety.service.js';
import type { DatabaseService } from '../database/database.service.js';
import {
  EmailOutboxCoordinator,
  type EmailOutboxRecord,
  type EmailOutboxStore,
} from '../adapters/email-outbox.js';
import type { EmailPayload, EmailProviderAdapter } from '../adapters/email.adapter.js';

class InMemoryOutboxStore implements EmailOutboxStore {
  public readonly records = new Map<string, EmailOutboxRecord>();

  async findByIdempotencyKey(key: string): Promise<EmailOutboxRecord | null> {
    return this.records.get(key) ?? null;
  }

  async save(record: EmailOutboxRecord): Promise<void> {
    this.records.set(record.idempotencyKey, { ...record });
  }

  async listReady(nowIso: string, limit: number): Promise<EmailOutboxRecord[]> {
    return [...this.records.values()]
      .filter((r) => (r.status === 'PENDING' || r.status === 'RETRY_PENDING') && r.nextAttemptAt <= nowIso)
      .slice(0, limit);
  }
}

function makeMockDb(consentId = 'consent-outbox-1'): DatabaseService {
  const adminClient = {
    from: vi.fn().mockImplementation((table: string) => {
      if (table === 'profiles') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: { age_bracket: 'CHILD' },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === 'guardian_consents') {
        return {
          insert: vi.fn().mockReturnValue({
            select: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: { id: consentId, expires_at: '2026-12-20T00:00:00.000Z' },
                error: null,
              }),
            }),
          }),
        };
      }
      return {
        insert: vi.fn().mockResolvedValue({ error: null }),
      };
    }),
  };
  return {
    getAdminClient: () => adminClient,
    getClient: () => adminClient,
  } as unknown as DatabaseService;
}

describe('SafetyService Guardian Consent Durable Email Outbox Integration', () => {
  it('enqueues guardian consent email into durable outbox and deduplicates retries', async () => {
    const store = new InMemoryOutboxStore();
    const sendCalls: EmailPayload[] = [];
    const adapter: EmailProviderAdapter = {
      providerName: 'LOCAL_MOCK',
      sendEmail: async (payload) => {
        sendCalls.push(payload);
        return { provider: 'LOCAL_MOCK', messageId: 'msg-1', status: 'QUEUED_LOCAL' };
      },
    };
    const coordinator = new EmailOutboxCoordinator(adapter, store);
    const safety = new SafetyService(makeMockDb('consent-100'), adapter, coordinator);

    const res = await safety.requestGuardianConsent('child-1', {
      guardian_email: 'Parent@Example.ORG',
    });

    expect(res.consent_id).toBe('consent-100');
    // Email is queued durably rather than sent synchronously in request path
    expect(sendCalls).toHaveLength(0);
    expect(store.records.size).toBe(1);
    const job = store.records.get('guardian_consent:consent-100');
    expect(job).toBeDefined();
    expect(job?.status).toBe('PENDING');
    expect(job?.payload.to).toBe('parent@example.org');

    // Duplicate enqueue with same idempotency key does not create a second job
    await coordinator.enqueue(
      'guardian_consent:consent-100',
      job!.payload
    );
    expect(store.records.size).toBe(1);
  });

  it('retries transient provider failure and dead-letters permanent exhaustion', async () => {
    const store = new InMemoryOutboxStore();
    let attempt = 0;
    const flakyAdapter: EmailProviderAdapter = {
      providerName: 'RESEND',
      sendEmail: async () => {
        attempt += 1;
        if (attempt === 1) {
          return { provider: 'RESEND', messageId: '', status: 'FAILED', error: '503 upstream timeout' };
        }
        return { provider: 'RESEND', messageId: 're_ok_1', status: 'SENT' };
      },
    };
    const coordinator = new EmailOutboxCoordinator(flakyAdapter, store, {
      maxAttempts: 2,
      baseBackoffSeconds: 1,
      maxBackoffSeconds: 2,
    });
    const safety = new SafetyService(makeMockDb('consent-200'), flakyAdapter, coordinator);

    await safety.requestGuardianConsent('child-2', { guardian_email: 'g@example.org' });

    const r1 = await coordinator.processReadyBatch({ now: new Date(Date.now() + 1000) });
    expect(r1).toEqual({ processed: 1, sent: 0, retried: 1, deadLettered: 0 });
    expect(store.records.get('guardian_consent:consent-200')?.status).toBe('RETRY_PENDING');

    const r2 = await coordinator.processReadyBatch({ now: new Date(Date.now() + 10_000) });
    expect(r2).toEqual({ processed: 1, sent: 1, retried: 0, deadLettered: 0 });
    expect(store.records.get('guardian_consent:consent-200')?.status).toBe('SENT');

    // Permanent failure -> DEAD_LETTERED after maxAttempts=2
    const alwaysFailAdapter: EmailProviderAdapter = {
      providerName: 'RESEND',
      sendEmail: async () => ({
        provider: 'RESEND',
        messageId: '',
        status: 'FAILED',
        error: '550 permanent bounce',
      }),
    };
    const store2 = new InMemoryOutboxStore();
    const permCoord = new EmailOutboxCoordinator(alwaysFailAdapter, store2, {
      maxAttempts: 2,
      baseBackoffSeconds: 1,
      maxBackoffSeconds: 1,
    });
    const safety2 = new SafetyService(makeMockDb('consent-300'), alwaysFailAdapter, permCoord);
    await safety2.requestGuardianConsent('child-3', { guardian_email: 'bad@example.org' });

    await permCoord.processReadyBatch({ now: new Date(Date.now() + 1000) });
    const finalBatch = await permCoord.processReadyBatch({ now: new Date(Date.now() + 10_000) });
    expect(finalBatch.deadLettered).toBe(1);
    expect(store2.records.get('guardian_consent:consent-300')?.status).toBe('DEAD_LETTERED');
  });

  it('reports failure honestly when outbox persistence fails', async () => {
    const failingStore: EmailOutboxStore = {
      findByIdempotencyKey: async () => null,
      save: async () => {
        throw new Error('DB connection refused');
      },
      listReady: async () => [],
    };
    const adapter: EmailProviderAdapter = {
      providerName: 'LOCAL_MOCK',
      sendEmail: async () => ({ provider: 'LOCAL_MOCK', messageId: 'm', status: 'QUEUED_LOCAL' }),
    };
    const coordinator = new EmailOutboxCoordinator(adapter, failingStore);
    const safety = new SafetyService(makeMockDb('consent-err'), adapter, coordinator);

    await expect(
      safety.requestGuardianConsent('child-err', { guardian_email: 'p@example.org' })
    ).rejects.toThrow(InternalServerErrorException);
  });
});
