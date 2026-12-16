import type { DatabaseService } from '../database/database.service.js';
import type { StorageBucketCategory, MalwareScanStatus } from './storage.adapter.js';
import type { MediaRetryJobRecord, MediaRetryStatus, MediaRetryStore } from './media-retry-queue.js';

interface DbMediaRetryRow {
  id: string;
  idempotency_key: string;
  bucket: StorageBucketCategory;
  object_key: string;
  mime_type: string;
  size_bytes: number;
  scan_status: MalwareScanStatus;
  status: MediaRetryStatus;
  attempts: number;
  max_attempts: number;
  next_attempt_at: string;
  threat_signature?: string | null;
  last_error?: string | null;
  created_at: string;
  updated_at: string;
}

function mapMediaRow(row: DbMediaRetryRow): MediaRetryJobRecord {
  return {
    id: row.id,
    idempotencyKey: row.idempotency_key,
    bucket: row.bucket,
    objectKey: row.object_key,
    mimeType: row.mime_type,
    sizeBytes: Number(row.size_bytes),
    scanStatus: row.scan_status,
    status: row.status,
    attempts: row.attempts,
    maxAttempts: row.max_attempts,
    nextAttemptAt: row.next_attempt_at,
    threatSignature: row.threat_signature ?? undefined,
    lastError: row.last_error ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * PostgreSQL / Supabase-backed MediaRetryStore targeting migration 019
 * (`public.media_retry_jobs` + `claim_media_retry_jobs` SKIP LOCKED RPC).
 *
 * Enforces lease-owner fencing (`locked_by = workerId`) on state transitions so
 * stale workers cannot overwrite newer scan outcomes or bypass the CLEAN gate.
 */
export class SupabaseMediaRetryStore implements MediaRetryStore {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly workerId = `media_worker_${process.pid}`,
    private readonly leaseSeconds = 60
  ) {}

  async findByIdempotencyKey(key: string): Promise<MediaRetryJobRecord | null> {
    const db = this.databaseService.getAdminClient();
    const { data, error } = await db
      .from('media_retry_jobs')
      .select('*')
      .eq('idempotency_key', key)
      .maybeSingle();

    if (error || !data) {
      return null;
    }
    return mapMediaRow(data as DbMediaRetryRow);
  }

  async save(record: MediaRetryJobRecord): Promise<void> {
    const db = this.databaseService.getAdminClient();
    const isInitialEnqueue = record.status === 'PENDING' && record.attempts === 0;

    if (isInitialEnqueue) {
      const { error } = await db.from('media_retry_jobs').insert({
        idempotency_key: record.idempotencyKey,
        bucket: record.bucket,
        object_key: record.objectKey,
        mime_type: record.mimeType,
        size_bytes: record.sizeBytes,
        scan_status: 'PENDING_SCAN',
        status: 'PENDING',
        attempts: 0,
        max_attempts: record.maxAttempts,
        next_attempt_at: record.nextAttemptAt,
        created_at: record.createdAt,
        updated_at: record.updatedAt,
      });

      if (error && !/duplicate|unique|23505/i.test(error.message)) {
        throw new Error(`Failed to enqueue media retry job: ${error.message}`);
      }
      return;
    }

    // Fence completion/retry/quarantine/DLQ updates to active lease owner.
    const { error } = await db
      .from('media_retry_jobs')
      .update({
        scan_status: record.scanStatus,
        status: record.status,
        attempts: record.attempts,
        next_attempt_at: record.nextAttemptAt,
        threat_signature: record.threatSignature ? record.threatSignature.slice(0, 120) : null,
        last_error: record.lastError ? record.lastError.slice(0, 300) : null,
        locked_by: null,
        locked_at: null,
        lease_expires_at: null,
        completed_at:
          record.status === 'CLEAN' ||
          record.status === 'QUARANTINED' ||
          record.status === 'DEAD_LETTERED'
            ? record.updatedAt
            : null,
        updated_at: record.updatedAt,
      })
      .eq('id', record.id)
      .eq('locked_by', this.workerId);

    if (error) {
      throw new Error(`Failed to update claimed media retry job: ${error.message}`);
    }
  }

  async claimReady(nowIso: string, limit: number): Promise<MediaRetryJobRecord[]> {
    const db = this.databaseService.getAdminClient();
    const { data, error } = await db.rpc('claim_media_retry_jobs', {
      p_worker_id: this.workerId,
      p_batch_size: Math.max(1, Math.min(limit, 100)),
      p_lease_seconds: Math.max(5, Math.min(this.leaseSeconds, 3600)),
      p_now: nowIso,
    });

    if (error) {
      throw new Error(`claim_media_retry_jobs RPC failed: ${error.message}`);
    }

    return ((data ?? []) as Array<{
      id: string;
      idempotency_key: string;
      bucket: StorageBucketCategory;
      object_key: string;
      mime_type: string;
      size_bytes: number;
      attempts: number;
      max_attempts: number;
    }>).map((r) => ({
      id: r.id,
      idempotencyKey: r.idempotency_key,
      bucket: r.bucket,
      objectKey: r.object_key,
      mimeType: r.mime_type,
      sizeBytes: Number(r.size_bytes),
      scanStatus: 'PENDING_SCAN' as MalwareScanStatus,
      status: 'PROCESSING' as MediaRetryStatus,
      // RPC already incremented attempts during atomic claim.
      attempts: Math.max(0, (r.attempts ?? 1) - 1),
      maxAttempts: r.max_attempts ?? 5,
      nextAttemptAt: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
    }));
  }
}
