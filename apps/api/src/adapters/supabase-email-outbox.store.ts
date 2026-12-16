import type { DatabaseService } from '../database/database.service.js';
import type { EmailPayload } from './email.adapter.js';
import type { EmailOutboxRecord, EmailOutboxStatus, EmailOutboxStore } from './email-outbox.js';

interface DbEmailOutboxRow {
  id: string;
  idempotency_key: string;
  payload: EmailPayload;
  status: EmailOutboxStatus;
  attempts: number;
  max_attempts: number;
  next_attempt_at: string;
  last_error?: string | null;
  provider_message_id?: string | null;
  created_at: string;
  updated_at: string;
}

function mapRow(row: DbEmailOutboxRow): EmailOutboxRecord {
  return {
    id: row.id,
    idempotencyKey: row.idempotency_key,
    payload: row.payload,
    status: row.status,
    attempts: row.attempts,
    maxAttempts: row.max_attempts,
    nextAttemptAt: row.next_attempt_at,
    lastError: row.last_error ?? undefined,
    providerMessageId: row.provider_message_id ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * PostgreSQL / Supabase-backed EmailOutboxStore targeting migration 019
 * (`public.email_outbox_jobs` + `claim_email_outbox_jobs` SKIP LOCKED RPC).
 *
 * Enforces lease-owner fencing (`locked_by = workerId`) when updating claimed jobs
 * so a stale worker whose lease expired cannot overwrite a reclaiming worker's state.
 */
export class SupabaseEmailOutboxStore implements EmailOutboxStore {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly workerId = `email_worker_${process.pid}`,
    private readonly leaseSeconds = 60
  ) {}

  async findByIdempotencyKey(key: string): Promise<EmailOutboxRecord | null> {
    const db = this.databaseService.getAdminClient();
    const { data, error } = await db
      .from('email_outbox_jobs')
      .select('*')
      .eq('idempotency_key', key)
      .maybeSingle();

    if (error || !data) {
      return null;
    }
    return mapRow(data as DbEmailOutboxRow);
  }

  async save(record: EmailOutboxRecord): Promise<void> {
    const db = this.databaseService.getAdminClient();
    const isInitialEnqueue = record.status === 'PENDING' && record.attempts === 0;

    if (isInitialEnqueue) {
      const { error } = await db.from('email_outbox_jobs').insert({
        idempotency_key: record.idempotencyKey,
        payload: record.payload,
        status: 'PENDING',
        attempts: 0,
        max_attempts: record.maxAttempts,
        next_attempt_at: record.nextAttemptAt,
        created_at: record.createdAt,
        updated_at: record.updatedAt,
      });

      if (error && !/duplicate|unique|23505/i.test(error.message)) {
        throw new Error(`Failed to enqueue email outbox job: ${error.message}`);
      }
      return;
    }

    // Fence completion/retry/DLQ writes to the active lease owner.
    const { error } = await db
      .from('email_outbox_jobs')
      .update({
        status: record.status,
        attempts: record.attempts,
        next_attempt_at: record.nextAttemptAt,
        last_error: record.lastError ? record.lastError.slice(0, 300) : null,
        provider_message_id: record.providerMessageId ?? null,
        locked_by: null,
        locked_at: null,
        lease_expires_at: null,
        completed_at:
          record.status === 'SENT' || record.status === 'DEAD_LETTERED'
            ? record.updatedAt
            : null,
        updated_at: record.updatedAt,
      })
      .eq('id', record.id)
      .eq('locked_by', this.workerId);

    if (error) {
      throw new Error(`Failed to update claimed email outbox job: ${error.message}`);
    }
  }

  async listReady(nowIso: string, limit: number): Promise<EmailOutboxRecord[]> {
    const db = this.databaseService.getAdminClient();
    const { data, error } = await db.rpc('claim_email_outbox_jobs', {
      p_worker_id: this.workerId,
      p_batch_size: Math.max(1, Math.min(limit, 100)),
      p_lease_seconds: Math.max(5, Math.min(this.leaseSeconds, 3600)),
      p_now: nowIso,
    });

    if (error) {
      throw new Error(`claim_email_outbox_jobs RPC failed: ${error.message}`);
    }

    return ((data ?? []) as Array<{
      id: string;
      idempotency_key: string;
      payload: EmailPayload;
      attempts: number;
      max_attempts: number;
    }>).map((r) => ({
      id: r.id,
      idempotencyKey: r.idempotency_key,
      payload: r.payload,
      status: 'PROCESSING' as EmailOutboxStatus,
      // RPC already incremented attempts during atomic claim; decrement by 1 because
      // EmailOutboxCoordinator increments attempts by 1 when recording the outcome.
      attempts: Math.max(0, (r.attempts ?? 1) - 1),
      maxAttempts: r.max_attempts ?? 5,
      nextAttemptAt: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
    }));
  }
}
