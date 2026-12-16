import type { EmailPayload, EmailProviderAdapter } from './email.adapter.js';

export type EmailOutboxStatus = 'PENDING' | 'RETRY_PENDING' | 'SENT' | 'DEAD_LETTERED';

export interface EmailOutboxRecord {
  id: string;
  idempotencyKey: string;
  payload: EmailPayload;
  status: EmailOutboxStatus;
  attempts: number;
  maxAttempts: number;
  nextAttemptAt: string;
  lastError?: string;
  providerMessageId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface EmailOutboxStore {
  findByIdempotencyKey(key: string): Promise<EmailOutboxRecord | null>;
  save(record: EmailOutboxRecord): Promise<void>;
  listReady(nowIso: string, limit: number): Promise<EmailOutboxRecord[]>;
}

export class InMemoryEmailOutboxStore implements EmailOutboxStore {
  private readonly records = new Map<string, EmailOutboxRecord>();
  private readonly byKey = new Map<string, string>();

  async findByIdempotencyKey(key: string): Promise<EmailOutboxRecord | null> {
    const id = this.byKey.get(key);
    return id ? { ...(this.records.get(id)!) } : null;
  }

  async save(record: EmailOutboxRecord): Promise<void> {
    this.records.set(record.id, { ...record });
    this.byKey.set(record.idempotencyKey, record.id);
  }

  async listReady(nowIso: string, limit: number): Promise<EmailOutboxRecord[]> {
    const nowMs = Date.parse(nowIso);
    return [...this.records.values()]
      .filter(
        (r) =>
          (r.status === 'PENDING' || r.status === 'RETRY_PENDING') &&
          Date.parse(r.nextAttemptAt) <= nowMs
      )
      .slice(0, limit)
      .map((r) => ({ ...r }));
  }
}

export function computeEmailBackoffSeconds(
  attempt: number,
  baseSeconds = 30,
  maxSeconds = 3600
): number {
  const exp = Math.pow(2, Math.max(0, attempt - 1));
  return Math.min(maxSeconds, Math.max(1, Math.round(baseSeconds * exp)));
}

export function sanitizeEmailError(rawError: unknown): string {
  const text = rawError instanceof Error ? rawError.message : String(rawError || 'Email dispatch failed');
  return text
    .replace(/(Bearer\s+|re_|sk_live_|sk_test_|eyJ)[A-Za-z0-9._-]+/gi, '[REDACTED]')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[REDACTED_EMAIL]')
    .slice(0, 240);
}

export interface EmailOutboxRunResult {
  processed: number;
  sent: number;
  retried: number;
  deadLettered: number;
}

/**
 * Provider-independent email outbox coordinator with idempotency, bounded
 * exponential retries, dead-lettering, and PII/token redaction.
 * Ready to back onto a PostgreSQL `email_outbox` table during staging rollout.
 */
export class EmailOutboxCoordinator {
  constructor(
    private readonly adapter: EmailProviderAdapter,
    private readonly store: EmailOutboxStore = new InMemoryEmailOutboxStore(),
    private readonly defaults: { maxAttempts?: number; baseBackoffSeconds?: number; maxBackoffSeconds?: number } = {}
  ) {}

  async enqueue(
    idempotencyKey: string,
    payload: EmailPayload,
    now = new Date()
  ): Promise<{ record: EmailOutboxRecord; duplicate: boolean }> {
    const trimmedKey = idempotencyKey.trim();
    if (!trimmedKey) {
      throw new Error('idempotencyKey is required for email outbox jobs.');
    }

    const existing = await this.store.findByIdempotencyKey(trimmedKey);
    if (existing) {
      return { record: existing, duplicate: true };
    }

    const nowIso = now.toISOString();
    const record: EmailOutboxRecord = {
      id: `email_job_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      idempotencyKey: trimmedKey,
      payload,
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

  async processReadyBatch(options?: { limit?: number; now?: Date }): Promise<EmailOutboxRunResult> {
    const now = options?.now ?? new Date();
    const nowIso = now.toISOString();
    const limit = Math.max(1, Math.min(options?.limit ?? 20, 100));
    const ready = await this.store.listReady(nowIso, limit);

    const summary: EmailOutboxRunResult = {
      processed: 0,
      sent: 0,
      retried: 0,
      deadLettered: 0,
    };

    for (const job of ready) {
      summary.processed += 1;
      const nextAttempt = job.attempts + 1;
      let result: Awaited<ReturnType<EmailProviderAdapter['sendEmail']>>;
      try {
        result = await this.adapter.sendEmail(job.payload);
      } catch (err) {
        result = {
          provider: this.adapter.providerName,
          messageId: '',
          status: 'FAILED',
          error: err instanceof Error ? err.message : 'Unexpected email adapter exception',
        };
      }

      if (result.status === 'SENT' || result.status === 'QUEUED_LOCAL') {
        await this.store.save({
          ...job,
          status: 'SENT',
          attempts: nextAttempt,
          providerMessageId: result.messageId,
          lastError: undefined,
          updatedAt: nowIso,
        });
        summary.sent += 1;
        continue;
      }

      const sanitizedError = sanitizeEmailError(result.error || result.status);
      if (nextAttempt >= job.maxAttempts) {
        await this.store.save({
          ...job,
          status: 'DEAD_LETTERED',
          attempts: nextAttempt,
          lastError: sanitizedError,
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
          attempts: nextAttempt,
          nextAttemptAt: new Date(now.getTime() + delaySec * 1000).toISOString(),
          lastError: sanitizedError,
          updatedAt: nowIso,
        });
        summary.retried += 1;
      }
    }

    return summary;
  }
}
