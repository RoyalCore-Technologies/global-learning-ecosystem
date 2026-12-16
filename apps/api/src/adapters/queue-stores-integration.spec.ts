import { describe, it, expect, vi } from 'vitest';
import { SupabaseEmailOutboxStore } from './supabase-email-outbox.store.js';
import { SupabaseMediaRetryStore } from './supabase-media-retry.store.js';
import { BackgroundQueueWorkerService } from './background-queue-worker.service.js';
import type { DatabaseService } from '../database/database.service.js';

function createStoreDbMock(rpcRows: Record<string, unknown[]> = {}) {
  const calls: Array<{ op: string; table?: string; rpc?: string; eqs?: Array<[string, unknown]>; payload?: unknown }> = [];

  const db = {
    from: (table: string) => ({
      insert: vi.fn().mockImplementation(async (payload: unknown) => {
        calls.push({ op: 'insert', table, payload });
        return { error: null };
      }),
      update: (payload: unknown) => {
        const eqs: Array<[string, unknown]> = [];
        const chain = {
          eq: (col: string, val: unknown) => {
            eqs.push([col, val]);
            if (eqs.length === 2) {
              calls.push({ op: 'update', table, eqs, payload });
              return Promise.resolve({ error: null });
            }
            return chain;
          },
        };
        return chain;
      },
      select: () => ({
        eq: () => ({
          maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
        }),
      }),
    }),
    rpc: vi.fn().mockImplementation(async (name: string) => {
      calls.push({ op: 'rpc', rpc: name });
      return { data: rpcRows[name] ?? [], error: null };
    }),
  };

  return {
    databaseService: { getAdminClient: () => db } as unknown as DatabaseService,
    calls,
  };
}

describe('Milestone 019 — Supabase Stores Lease Fencing & Dual-Queue Worker Integration', () => {
  it('SupabaseEmailOutboxStore claims via RPC, adjusts attempt count, and fences updates by locked_by', async () => {
    const { databaseService, calls } = createStoreDbMock({
      claim_email_outbox_jobs: [
        {
          id: 'email-1',
          idempotency_key: 'consent-1',
          payload: { to: 'g@example.org', subject: 'Verify', html: '<p>Hi</p>' },
          attempts: 2,
          max_attempts: 5,
        },
      ],
    });

    const store = new SupabaseEmailOutboxStore(databaseService, 'worker-email-a', 60);
    const claimed = await store.listReady('2026-12-15T14:00:00.000Z', 10);

    expect(claimed).toHaveLength(1);
    expect(claimed[0].attempts).toBe(1); // decremented by 1 for coordinator +1 increment

    await store.save({
      ...claimed[0],
      status: 'SENT',
      attempts: 2,
      providerMessageId: 're_123',
      updatedAt: '2026-12-15T14:00:01.000Z',
    });

    const updateCall = calls.find((c) => c.op === 'update');
    expect(updateCall?.table).toBe('email_outbox_jobs');
    expect(updateCall?.eqs).toEqual([
      ['id', 'email-1'],
      ['locked_by', 'worker-email-a'],
    ]);
  });

  it('SupabaseMediaRetryStore claims via RPC and fences updates by locked_by', async () => {
    const { databaseService, calls } = createStoreDbMock({
      claim_media_retry_jobs: [
        {
          id: 'media-1',
          idempotency_key: 'scan-1',
          bucket: 'submissions',
          object_key: 'u1/report.pdf',
          mime_type: 'application/pdf',
          size_bytes: 2048,
          attempts: 1,
          max_attempts: 5,
        },
      ],
    });

    const store = new SupabaseMediaRetryStore(databaseService, 'worker-media-b', 60);
    const claimed = await store.claimReady('2026-12-15T14:00:00.000Z', 5);

    expect(claimed).toHaveLength(1);
    expect(claimed[0].attempts).toBe(0);

    await store.save({
      ...claimed[0],
      status: 'QUARANTINED',
      scanStatus: 'INFECTED',
      attempts: 1,
      threatSignature: 'EICAR',
      updatedAt: '2026-12-15T14:00:02.000Z',
    });

    const updateCall = calls.find((c) => c.op === 'update');
    expect(updateCall?.table).toBe('media_retry_jobs');
    expect(updateCall?.eqs).toEqual([
      ['id', 'media-1'],
      ['locked_by', 'worker-media-b'],
    ]);
  });

  it('BackgroundQueueWorkerService executes both email outbox and media retry claim RPCs per tick', async () => {
    const { databaseService, calls } = createStoreDbMock();
    const worker = new BackgroundQueueWorkerService(databaseService);

    await worker.runSingleTick();

    const rpcs = calls.filter((c) => c.op === 'rpc').map((c) => c.rpc);
    expect(rpcs).toContain('claim_email_outbox_jobs');
    expect(rpcs).toContain('claim_media_retry_jobs');
  });
});
