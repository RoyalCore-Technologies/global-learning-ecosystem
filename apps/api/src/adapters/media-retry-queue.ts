import type { MalwareScanResult, MalwareScannerProvider } from './malware-scanner.js';
import type { StorageBucketCategory } from './storage.adapter.js';
import { validateObjectKey } from './storage.adapter.js';
import { computeEmailBackoffSeconds, sanitizeEmailError } from './email-outbox.js';

export type MediaRetryStatus =
  | 'PENDING'
  | 'PROCESSING'
  | 'RETRY_PENDING'
  | 'CLEAN'
  | 'QUARANTINED'
  | 'DEAD_LETTERED';

export interface MediaRetryJobRecord {
  id: string;
  idempotencyKey: string;
  bucket: StorageBucketCategory;
  objectKey: string;
  mimeType: string;
  sizeBytes: number;
  scanStatus: MalwareScanResult['status'];
  status: MediaRetryStatus;
  attempts: number;
  maxAttempts: number;
  nextAttemptAt: string;
  threatSignature?: string;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MediaRetryStore {
  findByIdempotencyKey(key: string): Promise<MediaRetryJobRecord | null>;
  save(record: MediaRetryJobRecord): Promise<void>;
  claimReady(nowIso: string, limit: number): Promise<MediaRetryJobRecord[]>;
}

export class InMemoryMediaRetryStore implements MediaRetryStore {
  private readonly records = new Map<string, MediaRetryJobRecord>();
  private readonly byKey = new Map<string, string>();

  async findByIdempotencyKey(key: string): Promise<MediaRetryJobRecord | null> {
    const id = this.byKey.get(key);
    return id ? { ...(this.records.get(id)!) } : null;
  }

  async save(record: MediaRetryJobRecord): Promise<void> {
    this.records.set(record.id, { ...record });
    this.byKey.set(record.idempotencyKey, record.id);
  }

  async claimReady(nowIso: string, limit: number): Promise<MediaRetryJobRecord[]> {
    const nowMs = Date.parse(nowIso);
    const ready = [...this.records.values()]
      .filter(
        (r) =>
          (r.status === 'PENDING' || r.status === 'RETRY_PENDING') &&
          Date.parse(r.nextAttemptAt) <= nowMs
      )
      .slice(0, limit);

    const claimed: MediaRetryJobRecord[] = [];
    for (const r of ready) {
      const updated = { ...r, status: 'PROCESSING' as MediaRetryStatus, updatedAt: nowIso };
      this.records.set(r.id, updated);
      claimed.push({ ...updated });
    }
    return claimed;
  }
}

export interface MediaRetryRunResult {
  processed: number;
  clean: number;
  quarantined: number;
  retried: number;
  deadLettered: number;
}

/**
 * Durable media malware-scan retry coordinator.
 * Enforces fail-closed CLEAN-only semantics: INFECTED objects are QUARANTINED
 * immediately and never retried; SCAN_ERROR retries with bounded exponential backoff
 * until DEAD_LETTERED (never promoted to CLEAN on retry failure).
 */
export class MediaRetryCoordinator {
  constructor(
    private readonly scanner: MalwareScannerProvider,
    private readonly store: MediaRetryStore = new InMemoryMediaRetryStore(),
    private readonly defaults: { maxAttempts?: number; baseBackoffSeconds?: number; maxBackoffSeconds?: number } = {}
  ) {}

  async enqueue(
    input: {
      idempotencyKey: string;
      bucket: StorageBucketCategory;
      objectKey: string;
      mimeType: string;
      sizeBytes: number;
    },
    now = new Date()
  ): Promise<{ record: MediaRetryJobRecord; duplicate: boolean }> {
    const key = input.idempotencyKey.trim();
    if (key.length < 3) {
      throw new Error('idempotencyKey (min 3 chars) is required for media retry jobs.');
    }
    if (!validateObjectKey(input.objectKey)) {
      throw new Error('Invalid objectKey rejected by media retry queue.');
    }
    if (!Number.isFinite(input.sizeBytes) || input.sizeBytes <= 0) {
      throw new Error('sizeBytes must be greater than zero.');
    }

    const existing = await this.store.findByIdempotencyKey(key);
    if (existing) {
      return { record: existing, duplicate: true };
    }

    const nowIso = now.toISOString();
    const record: MediaRetryJobRecord = {
      id: `media_job_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      idempotencyKey: key,
      bucket: input.bucket,
      objectKey: input.objectKey,
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
      scanStatus: 'PENDING_SCAN',
      status: 'PENDING',
      attempts: 0,
      maxAttempts: Math.max(1, this.defaults.maxAttempts ?? 5),
      nextAttemptAt: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    await this.store.save(record);
    return { record, duplicate: false };
  }

  async processReadyBatch(options?: { limit?: number; now?: Date }): Promise<MediaRetryRunResult> {
    const now = options?.now ?? new Date();
    const nowIso = now.toISOString();
    const limit = Math.max(1, Math.min(options?.limit ?? 20, 100));
    const jobs = await this.store.claimReady(nowIso, limit);

    const summary: MediaRetryRunResult = {
      processed: 0,
      clean: 0,
      quarantined: 0,
      retried: 0,
      deadLettered: 0,
    };

    for (const job of jobs) {
      summary.processed += 1;
      const nextAttempt = job.attempts + 1;
      let scan: Awaited<ReturnType<MalwareScannerProvider['scanObject']>>;
      try {
        scan = await this.scanner.scanObject({
          bucketName: job.bucket,
          objectKey: job.objectKey,
          mimeType: job.mimeType,
          sizeBytes: job.sizeBytes,
        });
      } catch (err) {
        scan = {
          status: 'SCAN_ERROR',
          engine: 'MEDIA_RETRY_GUARD',
          scannedAt: nowIso,
          errorReason: err instanceof Error ? err.message : 'Unexpected malware scanner exception',
        };
      }

      if (scan.status === 'CLEAN') {
        await this.store.save({
          ...job,
          status: 'CLEAN',
          scanStatus: 'CLEAN',
          attempts: nextAttempt,
          lastError: undefined,
          updatedAt: nowIso,
        });
        summary.clean += 1;
        continue;
      }

      if (scan.status === 'INFECTED') {
        await this.store.save({
          ...job,
          status: 'QUARANTINED',
          scanStatus: 'INFECTED',
          attempts: nextAttempt,
          threatSignature: scan.threatSignature?.slice(0, 120) ?? 'UNKNOWN_THREAT',
          lastError: 'Malware detected; object quarantined.',
          updatedAt: nowIso,
        });
        summary.quarantined += 1;
        continue;
      }

      const sanitized = sanitizeEmailError(scan.errorReason || 'SCAN_ERROR');
      if (nextAttempt >= job.maxAttempts) {
        await this.store.save({
          ...job,
          status: 'DEAD_LETTERED',
          scanStatus: 'SCAN_ERROR',
          attempts: nextAttempt,
          lastError: sanitized,
          updatedAt: nowIso,
        });
        summary.deadLettered += 1;
      } else {
        const delaySec = computeEmailBackoffSeconds(
          nextAttempt,
          this.defaults.baseBackoffSeconds,
          this.defaults.maxBackoffSeconds
        );
        await this.store.save({
          ...job,
          status: 'RETRY_PENDING',
          scanStatus: 'SCAN_ERROR',
          attempts: nextAttempt,
          nextAttemptAt: new Date(now.getTime() + delaySec * 1000).toISOString(),
          lastError: sanitized,
          updatedAt: nowIso,
        });
        summary.retried += 1;
      }
    }

    return summary;
  }
}
