import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import {
  type PaymentProvider,
  type PaymentWebhookPayload,
  type WebhookWorkerRunResult,
} from '@platform/types';
import { DatabaseService } from '../database/database.service.js';
import { PaymentAdapterRegistry } from './adapters/payment-adapter.registry.js';
import { CreatorEligibilityService } from '../creator-eligibility/creator-eligibility.service.js';
import { isTransientError } from './resilience/retry-policy.util.js';
import { MonetizationService } from './monetization.service.js';

export interface ProcessBatchOptions {
  workerId?: string;
  batchSize?: number;
  leaseSeconds?: number;
  maxAttempts?: number;
  baseBackoffSeconds?: number;
  maxBackoffSeconds?: number;
  now?: Date;
}

interface InboxEventRow {
  id: string;
  provider: PaymentProvider;
  provider_event_id: string;
  event_type: string;
  payload: unknown;
  retry_count: number;
  ordering_key?: string | null;
  created_at: string;
  recovered_stale_count?: number;
}

const DEFAULT_BATCH_SIZE = 20;
const DEFAULT_LEASE_SECONDS = 60;
const DEFAULT_MAX_ATTEMPTS = 5;
const DEFAULT_BASE_BACKOFF_SECONDS = 30;
const DEFAULT_MAX_BACKOFF_SECONDS = 3600;

@Injectable()
export class WebhookInboxWorkerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WebhookInboxWorkerService.name);
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private isTickRunning = false;
  private isShuttingDown = false;
  private inFlightBatch: Promise<unknown> | null = null;

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly adapterRegistry: PaymentAdapterRegistry,
    private readonly monetizationService: MonetizationService,
    @Optional() private readonly creatorEligibilityService?: CreatorEligibilityService
  ) {}

  static shouldStartBackgroundPoller(
    env: Record<string, string | undefined> = process.env
  ): boolean {
    return (
      env.APP_MODE === 'worker' &&
      env.ENABLE_WEBHOOK_WORKER === 'true' &&
      env.NODE_ENV !== 'test'
    );
  }

  isPollingActive(): boolean {
    return this.pollTimer !== null;
  }

  onModuleInit(): void {
    if (WebhookInboxWorkerService.shouldStartBackgroundPoller(process.env)) {
      const intervalMs = Math.max(
        2000,
        Number.parseInt(process.env.WEBHOOK_WORKER_POLL_MS || '10000', 10) || 10000
      );
      this.isShuttingDown = false;
      this.pollTimer = setInterval(() => {
        if (this.isShuttingDown || this.isTickRunning) return;
        this.isTickRunning = true;
        const batchPromise = this.processPendingBatch()
          .catch((err) => {
            this.logger.error(`Webhook worker tick error: ${this.sanitizeErrorMessage(err)}`);
          })
          .finally(() => {
            this.isTickRunning = false;
            this.inFlightBatch = null;
          });
        this.inFlightBatch = batchPromise;
      }, intervalMs);
      this.logger.log(`Webhook background worker poller started (interval=${intervalMs}ms).`);
    }
  }

  async onModuleDestroy(): Promise<void> {
    this.isShuttingDown = true;
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }

    if (this.inFlightBatch) {
      const rawTimeout = Number.parseInt(process.env.WORKER_SHUTDOWN_TIMEOUT_MS || '10000', 10);
      const shutdownTimeoutMs = Number.isFinite(rawTimeout)
        ? Math.min(30000, Math.max(100, rawTimeout))
        : 10000;
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([
          this.inFlightBatch,
          new Promise<void>((resolve) => {
            timer = setTimeout(resolve, shutdownTimeoutMs);
          }),
        ]);
      } finally {
        if (timer) {
          clearTimeout(timer);
        }
      }
    }
  }

  computeBackoffSeconds(
    attempt: number,
    baseSeconds = DEFAULT_BASE_BACKOFF_SECONDS,
    maxSeconds = DEFAULT_MAX_BACKOFF_SECONDS
  ): number {
    const exp = Math.pow(2, Math.max(0, attempt - 1));
    return Math.min(maxSeconds, Math.max(1, Math.round(baseSeconds * exp)));
  }

  sanitizeErrorMessage(err: unknown): string {
    const raw = err instanceof Error ? err.message : String(err || 'Unknown processing failure');
    return raw
      .replace(/(Bearer\s+|whsec_|sk_live_|sk_test_|rk_live_|rzp_live_|rzp_test_|eyJ)[A-Za-z0-9._-]+/gi, '[REDACTED]')
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[REDACTED_EMAIL]')
      .slice(0, 300);
  }

  /**
   * Executes one bounded claim-and-process cycle across persisted webhook events.
   * Recovers abandoned PROCESSING leases, enforces per-ordering-key FIFO semantics,
   * applies bounded exponential retry backoff, and dead-letters exhausted failures.
   */
  async processPendingBatch(options?: ProcessBatchOptions): Promise<WebhookWorkerRunResult> {
    const now = options?.now ?? new Date();
    const nowIso = now.toISOString();
    const workerId =
      options?.workerId || `worker_${process.pid}_${Math.random().toString(36).slice(2, 8)}`;
    const batchSize = Math.max(1, Math.min(options?.batchSize ?? DEFAULT_BATCH_SIZE, 100));
    const leaseSeconds = Math.max(5, options?.leaseSeconds ?? DEFAULT_LEASE_SECONDS);
    const maxAttempts = Math.max(1, options?.maxAttempts ?? DEFAULT_MAX_ATTEMPTS);
    const baseBackoffSeconds = options?.baseBackoffSeconds ?? DEFAULT_BASE_BACKOFF_SECONDS;
    const maxBackoffSeconds = options?.maxBackoffSeconds ?? DEFAULT_MAX_BACKOFF_SECONDS;

    const { claimed, recoveredStaleCount } = await this.claimEvents(
      workerId,
      batchSize,
      leaseSeconds,
      nowIso
    );

    const summary: WebhookWorkerRunResult = {
      workerId,
      recoveredStaleCount,
      claimedCount: claimed.length,
      succeededCount: 0,
      retriedCount: 0,
      deadLetteredCount: 0,
      skippedCount: 0,
    };

    if (recoveredStaleCount > 0) {
      this.logger.warn(
        JSON.stringify({
          event: 'webhook_worker_recovered_stale_leases',
          workerId,
          recoveredStaleCount,
        })
      );
    }

    const db = this.databaseService.getAdminClient();

    for (const row of claimed) {
      try {
        const adapter = this.adapterRegistry.getAdapter(row.provider);
        if (!adapter) {
          throw new BadRequestException(`Unsupported payment provider: ${row.provider}`);
        }

        const normalized: PaymentWebhookPayload = adapter.normalizeWebhookEvent(row.payload);

        await this.monetizationService.processNormalizedEvent(normalized, {
          inboxEventId: row.id,
          providerEventId: row.provider_event_id,
        });

        await db
          .from('payment_webhook_events')
          .update({
            status: 'SUCCESS',
            processed_at: nowIso,
            error_message: null,
            locked_by: null,
            locked_at: null,
          })
          .eq('id', row.id)
          .eq('locked_by', workerId);

        this.logger.log(
          JSON.stringify({
            event: 'webhook_event_processed',
            workerId,
            inboxId: row.id,
            provider: row.provider,
            providerEventId: row.provider_event_id,
            normalizedEvent: normalized.event,
            attempt: (row.retry_count || 0) + 1,
          })
        );

        summary.succeededCount += 1;
      } catch (err) {
        const sanitizedErr = this.sanitizeErrorMessage(err);
        const nextAttempt = (row.retry_count || 0) + 1;
        const permanentNonRetryable = err instanceof BadRequestException && !isTransientError(err);
        const shouldDeadLetter = permanentNonRetryable || nextAttempt >= maxAttempts;

        if (shouldDeadLetter) {
          await db
            .from('payment_webhook_events')
            .update({
              status: 'DEAD_LETTER',
              retry_count: nextAttempt,
              dead_lettered_at: nowIso,
              error_message: sanitizedErr,
              locked_by: null,
              locked_at: null,
            })
            .eq('id', row.id)
            .eq('locked_by', workerId);

          await db.from('system_audit_logs').insert({
            actor_id: null,
            action: 'WEBHOOK_DEAD_LETTERED',
            entity_type: 'MONETIZATION',
            entity_id: row.id,
            metadata: {
              provider: row.provider,
              provider_event_id: row.provider_event_id,
              attempts: nextAttempt,
              error: sanitizedErr,
            },
          });

          this.logger.error(
            JSON.stringify({
              event: 'webhook_event_dead_lettered',
              workerId,
              inboxId: row.id,
              provider: row.provider,
              providerEventId: row.provider_event_id,
              attempts: nextAttempt,
              reason: sanitizedErr,
            })
          );

          summary.deadLetteredCount += 1;
        } else {
          const delaySeconds = this.computeBackoffSeconds(
            nextAttempt,
            baseBackoffSeconds,
            maxBackoffSeconds
          );
          const nextRetryAt = new Date(now.getTime() + delaySeconds * 1000).toISOString();

          await db
            .from('payment_webhook_events')
            .update({
              status: 'RETRY_PENDING',
              retry_count: nextAttempt,
              next_retry_at: nextRetryAt,
              error_message: sanitizedErr,
              locked_by: null,
              locked_at: null,
            })
            .eq('id', row.id)
            .eq('locked_by', workerId);

          this.logger.warn(
            JSON.stringify({
              event: 'webhook_event_scheduled_retry',
              workerId,
              inboxId: row.id,
              provider: row.provider,
              providerEventId: row.provider_event_id,
              attempt: nextAttempt,
              nextRetryAt,
              reason: sanitizedErr,
            })
          );

          summary.retriedCount += 1;
        }
      }
    }

    return summary;
  }

  /**
   * Admin-only controlled replay of a DEAD_LETTER webhook event back into RETRY_PENDING.
   */
  async requeueDeadLetterEvent(adminUserId: string, inboxEventId: string): Promise<{
    inboxId: string;
    status: 'RETRY_PENDING';
  }> {
    if (!this.creatorEligibilityService) {
      throw new InternalServerErrorException('Admin verification service unavailable.');
    }
    await this.creatorEligibilityService.assertIsActiveAdmin(adminUserId);

    const db = this.databaseService.getAdminClient();
    const { data: existing, error: fetchErr } = await db
      .from('payment_webhook_events')
      .select('id, status, provider, provider_event_id')
      .eq('id', inboxEventId)
      .maybeSingle();

    if (fetchErr || !existing) {
      throw new BadRequestException(`Webhook inbox event not found: ${inboxEventId}`);
    }

    if (existing.status !== 'DEAD_LETTER' && existing.status !== 'FAILED') {
      throw new BadRequestException(
        `Only DEAD_LETTER or FAILED events can be requeued (current: ${existing.status}).`
      );
    }

    const nowIso = new Date().toISOString();
    await db
      .from('payment_webhook_events')
      .update({
        status: 'RETRY_PENDING',
        retry_count: 0,
        next_retry_at: nowIso,
        dead_lettered_at: null,
        locked_by: null,
        locked_at: null,
        error_message: null,
      })
      .eq('id', inboxEventId);

    await db.from('system_audit_logs').insert({
      actor_id: adminUserId,
      action: 'WEBHOOK_DEAD_LETTER_REQUEUED',
      entity_type: 'MONETIZATION',
      entity_id: inboxEventId,
      metadata: {
        provider: existing.provider,
        provider_event_id: existing.provider_event_id,
      },
    });

    return { inboxId: inboxEventId, status: 'RETRY_PENDING' };
  }

  private async claimEvents(
    workerId: string,
    batchSize: number,
    leaseSeconds: number,
    nowIso: string
  ): Promise<{ claimed: InboxEventRow[]; recoveredStaleCount: number }> {
    const db = this.databaseService.getAdminClient() as any;

    if (typeof db.rpc === 'function') {
      const { data, error } = await db.rpc('claim_pending_webhook_events', {
        p_worker_id: workerId,
        p_batch_size: batchSize,
        p_lease_seconds: leaseSeconds,
        p_now: nowIso,
      });

      if (!error && Array.isArray(data)) {
        const recovered = data.length > 0 ? Number(data[0].recovered_stale_count || 0) : 0;
        return { claimed: data as InboxEventRow[], recoveredStaleCount: recovered };
      }

      if (error && error.code !== '42883') {
        this.logger.warn(`claim_pending_webhook_events RPC fallback: ${error.message}`);
      }
    }

    // Safe JS table fallback (for unit mocks & local tests without custom SQL RPC stub)
    const nowMs = Date.parse(nowIso);
    const staleCutoffMs = nowMs - leaseSeconds * 1000;

    const { data: allRows, error: selectErr } = await db
      .from('payment_webhook_events')
      .select('*')
      .order('created_at', { ascending: true });

    if (selectErr) {
      throw new InternalServerErrorException(`Failed to poll webhook inbox: ${selectErr.message}`);
    }

    const rows = (allRows || []) as Array<
      InboxEventRow & {
        status: string;
        next_retry_at?: string | null;
        locked_by?: string | null;
        locked_at?: string | null;
        error_message?: string | null;
      }
    >;

    let recoveredStaleCount = 0;
    for (const row of rows) {
      const lockedMs = row.locked_at ? Date.parse(row.locked_at) : NaN;
      if (row.status === 'PROCESSING' && (Number.isNaN(lockedMs) || lockedMs < staleCutoffMs)) {
        const { error: recErr } = await db
          .from('payment_webhook_events')
          .update({
            status: 'RETRY_PENDING',
            retry_count: (row.retry_count || 0) + 1,
            next_retry_at: nowIso,
            locked_by: null,
            locked_at: null,
            error_message:
              row.error_message || 'Recovered abandoned worker lease after worker timeout/crash',
          })
          .eq('id', row.id)
          .eq('status', 'PROCESSING');

        if (!recErr) {
          row.status = 'RETRY_PENDING';
          row.retry_count = (row.retry_count || 0) + 1;
          row.next_retry_at = nowIso;
          row.locked_by = null;
          row.locked_at = null;
          recoveredStaleCount += 1;
        }
      }
    }

    const activeOrderingKeysWithEarlierRow = (target: typeof rows[number]) => {
      if (!target.ordering_key) return false;
      const targetCreated = Date.parse(target.created_at);
      return rows.some(
        (other) =>
          other.id !== target.id &&
          other.ordering_key === target.ordering_key &&
          ['RECEIVED', 'PROCESSING', 'RETRY_PENDING'].includes(other.status) &&
          (Date.parse(other.created_at) < targetCreated ||
            (Date.parse(other.created_at) === targetCreated && other.id < target.id))
      );
    };

    const claimed: InboxEventRow[] = [];
    for (const row of rows) {
      if (claimed.length >= batchSize) break;
      if (!['RECEIVED', 'RETRY_PENDING'].includes(row.status)) continue;
      if (row.next_retry_at && Date.parse(row.next_retry_at) > nowMs) continue;
      if (activeOrderingKeysWithEarlierRow(row)) continue;

      const { data: claimedRow, error: claimErr } = await db
        .from('payment_webhook_events')
        .update({
          status: 'PROCESSING',
          locked_by: workerId,
          locked_at: nowIso,
          last_attempted_at: nowIso,
        })
        .eq('id', row.id)
        .eq('status', row.status)
        .select('*')
        .maybeSingle();

      if (!claimErr && claimedRow) {
        row.status = 'PROCESSING';
        claimed.push(claimedRow as InboxEventRow);
      }
    }

    return { claimed, recoveredStaleCount };
  }
}
