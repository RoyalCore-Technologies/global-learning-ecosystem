import { describe, it, expect, beforeEach } from 'vitest';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { MediaService } from './media.service.js';
import type { DatabaseService } from '../database/database.service.js';
import { R2StorageAdapter } from '../adapters/storage.adapter.js';
import {
  createMalwareScannerProvider,
  type MalwareScannerProvider,
} from '../adapters/malware-scanner.js';
import {
  MediaRetryCoordinator,
  type MediaRetryJobRecord,
  type MediaRetryStore,
} from '../adapters/media-retry-queue.js';
import type { SupabaseMediaRetryStore } from '../adapters/supabase-media-retry.store.js';

class InMemoryMediaStore implements MediaRetryStore {
  public readonly jobs = new Map<string, MediaRetryJobRecord>();

  async findByIdempotencyKey(key: string): Promise<MediaRetryJobRecord | null> {
    return this.jobs.get(key) ?? null;
  }

  async save(record: MediaRetryJobRecord): Promise<void> {
    this.jobs.set(record.idempotencyKey, { ...record });
  }

  async claimReady(nowIso: string, limit: number): Promise<MediaRetryJobRecord[]> {
    return [...this.jobs.values()]
      .filter((j) => (j.status === 'PENDING' || j.status === 'RETRY_PENDING') && j.nextAttemptAt <= nowIso)
      .slice(0, limit);
  }
}

describe('MediaService & Secure Upload Pipeline', () => {
  let store: InMemoryMediaStore;
  let r2: R2StorageAdapter;
  let mockDb: DatabaseService;

  beforeEach(() => {
    store = new InMemoryMediaStore();
    r2 = new R2StorageAdapter(
      'https://r2-test.example.com',
      'AKIA_TEST_KEY',
      'SECRET_TEST_KEY',
      {
        avatars: 'learnova-avatars',
        courses: 'learnova-courses',
        submissions: 'learnova-submissions',
      }
    );
    mockDb = { getAdminClient: () => ({}) } as unknown as DatabaseService;
  });

  it('binds Content-Type and Content-Length in R2 presigned PUT URLs', async () => {
    const coordinator = new MediaRetryCoordinator(
      { engineName: 'LOCAL_MOCK', scanObject: async () => ({ status: 'CLEAN', engine: 'test', scannedAt: new Date().toISOString() }) },
      store
    );
    const service = new MediaService(
      mockDb,
      r2,
      undefined,
      coordinator,
      store as unknown as SupabaseMediaRetryStore
    );

    const res = await service.requestUploadUrl('user-1234', {
      bucket: 'avatars',
      filename: 'avatar.png',
      mimeType: 'image/png',
      sizeBytes: 2048,
    });

    expect(res.provider).toBe('CLOUDFLARE_R2');
    expect(res.scanStatus).toBe('PENDING_SCAN');
    expect(res.requiredHeaders).toEqual({
      'Content-Type': 'image/png',
      'Content-Length': '2048',
    });
    const parsed = new URL(res.uploadUrl);
    expect(parsed.searchParams.get('X-Amz-SignedHeaders')).toBe('content-length;content-type;host');
  });

  it('rejects invalid metadata and unauthorized cross-user completion', async () => {
    const service = new MediaService(
      mockDb,
      r2,
      undefined,
      undefined,
      store as unknown as SupabaseMediaRetryStore
    );

    await expect(
      service.requestUploadUrl('user-1234', {
        bucket: 'avatars',
        filename: 'payload.exe',
        mimeType: 'application/x-msdownload',
        sizeBytes: 1024,
      })
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.completeUpload('user-1234', {
        bucket: 'submissions',
        objectKey: 'other-user-9999/secret.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 1024,
      })
    ).rejects.toThrow(ForbiddenException);
  });

  it('fails closed when MALWARE_SCANNER_REQUIRED=true and no HTTPS scanner is configured', () => {
    expect(() =>
      createMalwareScannerProvider({
        MALWARE_SCANNER_REQUIRED: 'true',
        MALWARE_SCANNER_URL: '',
      })
    ).toThrow(/MALWARE_SCANNER_REQUIRED=true/);

    expect(() =>
      createMalwareScannerProvider({
        MALWARE_SCANNER_REQUIRED: 'true',
        MALWARE_SCANNER_URL: 'http://insecure.internal',
      })
    ).toThrow(/MALWARE_SCANNER_REQUIRED=true/);
  });

  it('blocks downloads until scan transitions via retry to CLEAN, and permanently blocks INFECTED', async () => {
    let calls = 0;
    const flakyScanner: MalwareScannerProvider = {
      engineName: 'CLAMAV_HTTP',
      scanObject: async ({ objectKey }) => {
        calls += 1;
        if (objectKey.includes('malware')) {
          return {
            status: 'INFECTED',
            engine: 'ClamAV',
            scannedAt: new Date().toISOString(),
            threatSignature: 'Eicar-Signature',
          };
        }
        if (calls === 1) {
          return {
            status: 'SCAN_ERROR',
            engine: 'ClamAV',
            scannedAt: new Date().toISOString(),
            errorReason: 'Scanner temporarily unavailable',
          };
        }
        return {
          status: 'CLEAN',
          engine: 'ClamAV',
          scannedAt: new Date().toISOString(),
        };
      },
    };

    const coordinator = new MediaRetryCoordinator(flakyScanner, store, {
      maxAttempts: 3,
      baseBackoffSeconds: 1,
      maxBackoffSeconds: 2,
    });
    const service = new MediaService(
      mockDb,
      r2,
      flakyScanner,
      coordinator,
      store as unknown as SupabaseMediaRetryStore
    );

    const upload = await service.requestUploadUrl('user-1234', {
      bucket: 'submissions',
      filename: 'homework.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 4096,
    });

    await service.completeUpload('user-1234', {
      bucket: 'submissions',
      objectKey: upload.objectKey,
      mimeType: 'application/pdf',
      sizeBytes: 4096,
    });

    // 1. Unscanned -> blocked
    await expect(
      service.requestDownloadUrl('user-1234', {
        bucket: 'submissions',
        objectKey: upload.objectKey,
      })
    ).rejects.toThrow(ForbiddenException);

    // 2. First scan -> SCAN_ERROR -> RETRY_PENDING (still blocked!)
    const t0 = new Date('2026-01-01T00:00:00.000Z');
    const firstBatch = await coordinator.processReadyBatch({ now: new Date(Date.now() + 1000) });
    expect(firstBatch.retried).toBe(1);
    await expect(
      service.requestDownloadUrl('user-1234', {
        bucket: 'submissions',
        objectKey: upload.objectKey,
      })
    ).rejects.toThrow(ForbiddenException);

    // 3. Second scan -> CLEAN -> download permitted!
    const secondBatch = await coordinator.processReadyBatch({
      now: new Date(Date.now() + 60_000),
    });
    expect(secondBatch.clean).toBe(1);
    const download = await service.requestDownloadUrl('user-1234', {
      bucket: 'submissions',
      objectKey: upload.objectKey,
    });
    expect(download.provider).toBe('CLOUDFLARE_R2');
    expect(download.downloadUrl).toContain(upload.objectKey);

    // 4. Infected file -> QUARANTINED -> permanently blocked
    const badUpload = await service.requestUploadUrl('user-1234', {
      bucket: 'submissions',
      filename: 'malware.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 512,
    });
    await service.completeUpload('user-1234', {
      bucket: 'submissions',
      objectKey: badUpload.objectKey,
      mimeType: 'application/pdf',
      sizeBytes: 512,
    });
    const thirdBatch = await coordinator.processReadyBatch({
      now: new Date(Date.now() + 60_000),
    });
    expect(thirdBatch.quarantined).toBe(1);
    await expect(
      service.requestDownloadUrl('user-1234', {
        bucket: 'submissions',
        objectKey: badUpload.objectKey,
      })
    ).rejects.toThrow(ForbiddenException);
  });
});
