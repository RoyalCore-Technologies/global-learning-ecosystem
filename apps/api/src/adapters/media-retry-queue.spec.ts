import { describe, it, expect, vi } from 'vitest';
import type { MalwareScannerProvider } from './malware-scanner.js';
import { InMemoryMediaRetryStore, MediaRetryCoordinator } from './media-retry-queue.js';
import { BackgroundQueueWorkerService } from './background-queue-worker.service.js';

describe('MediaRetryCoordinator & BackgroundQueueWorkerService Isolation', () => {
  it('rejects traversal object keys and deduplicates by idempotencyKey', async () => {
    const scanner: MalwareScannerProvider = {
      engineName: 'TEST_SCANNER',
      scanObject: vi.fn().mockResolvedValue({
        status: 'CLEAN',
        engine: 'TEST_SCANNER',
        scannedAt: new Date().toISOString(),
      }),
    };
    const queue = new MediaRetryCoordinator(scanner);

    await expect(
      queue.enqueue({
        idempotencyKey: 'media-bad',
        bucket: 'submissions',
        objectKey: 'user-1/../../secret.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 1024,
      })
    ).rejects.toThrow(/Invalid objectKey/);

    const first = await queue.enqueue({
      idempotencyKey: 'media-ok-1',
      bucket: 'submissions',
      objectKey: 'user-1/paper.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1024,
    });
    const dup = await queue.enqueue({
      idempotencyKey: 'media-ok-1',
      bucket: 'submissions',
      objectKey: 'user-1/paper.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1024,
    });
    expect(first.duplicate).toBe(false);
    expect(dup.duplicate).toBe(true);

    const run = await queue.processReadyBatch();
    expect(run).toEqual({ processed: 1, clean: 1, quarantined: 0, retried: 0, deadLettered: 0 });
  });

  it('quarantines INFECTED media immediately without retrying', async () => {
    const scanner: MalwareScannerProvider = {
      engineName: 'TEST_SCANNER',
      scanObject: vi.fn().mockResolvedValue({
        status: 'INFECTED',
        engine: 'TEST_SCANNER',
        scannedAt: new Date().toISOString(),
        threatSignature: 'EICAR-Test-Signature',
      }),
    };
    const store = new InMemoryMediaRetryStore();
    const queue = new MediaRetryCoordinator(scanner, store, { maxAttempts: 3 });

    await queue.enqueue({
      idempotencyKey: 'media-inf-1',
      bucket: 'submissions',
      objectKey: 'user-1/bad.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 512,
    });

    const run = await queue.processReadyBatch();
    expect(run).toEqual({ processed: 1, clean: 0, quarantined: 1, retried: 0, deadLettered: 0 });

    const rec = await store.findByIdempotencyKey('media-inf-1');
    expect(rec?.status).toBe('QUARANTINED');
    expect(rec?.scanStatus).toBe('INFECTED');
  });

  it('retries SCAN_ERROR with bounded backoff and never promotes to CLEAN on exhaustion', async () => {
    const scanner: MalwareScannerProvider = {
      engineName: 'TEST_SCANNER',
      scanObject: vi.fn().mockResolvedValue({
        status: 'SCAN_ERROR',
        engine: 'TEST_SCANNER',
        scannedAt: new Date().toISOString(),
        errorReason: 'Scanner timeout with Bearer eyJhbGciOiJIUzI1NiJ9.secret',
      }),
    };
    const store = new InMemoryMediaRetryStore();
    const queue = new MediaRetryCoordinator(scanner, store, {
      maxAttempts: 2,
      baseBackoffSeconds: 30,
      maxBackoffSeconds: 3600,
    });

    const t0 = new Date('2026-12-15T12:00:00.000Z');
    await queue.enqueue(
      {
        idempotencyKey: 'media-err-1',
        bucket: 'submissions',
        objectKey: 'user-1/scan-fail.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 2048,
      },
      t0
    );

    const r1 = await queue.processReadyBatch({ now: t0 });
    expect(r1.retried).toBe(1);
    const after1 = await store.findByIdempotencyKey('media-err-1');
    expect(after1?.status).toBe('RETRY_PENDING');
    expect(after1?.scanStatus).toBe('SCAN_ERROR');
    expect(after1?.lastError).not.toContain('eyJhbGciOiJIUzI1NiJ9');

    const r2 = await queue.processReadyBatch({ now: new Date(t0.getTime() + 31_000) });
    expect(r2.deadLettered).toBe(1);
    const after2 = await store.findByIdempotencyKey('media-err-1');
    expect(after2?.status).toBe('DEAD_LETTERED');
    expect(after2?.scanStatus).toBe('SCAN_ERROR');
  });

  it('isolates BackgroundQueueWorkerService to APP_MODE=worker and ENABLE_BACKGROUND_QUEUES=true', () => {
    expect(
      BackgroundQueueWorkerService.shouldStart({
        APP_MODE: 'api',
        ENABLE_BACKGROUND_QUEUES: 'true',
        NODE_ENV: 'production',
      })
    ).toBe(false);
    expect(
      BackgroundQueueWorkerService.shouldStart({
        APP_MODE: 'worker',
        ENABLE_BACKGROUND_QUEUES: 'false',
        NODE_ENV: 'production',
      })
    ).toBe(false);
    expect(
      BackgroundQueueWorkerService.shouldStart({
        APP_MODE: 'worker',
        ENABLE_BACKGROUND_QUEUES: 'true',
        NODE_ENV: 'test',
      })
    ).toBe(false);
    expect(
      BackgroundQueueWorkerService.shouldStart({
        APP_MODE: 'worker',
        ENABLE_BACKGROUND_QUEUES: 'true',
        NODE_ENV: 'production',
      })
    ).toBe(true);
  });
});
