import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';
import { createEmailAdapter } from './email.adapter.js';
import { EmailOutboxCoordinator } from './email-outbox.js';
import { SupabaseEmailOutboxStore } from './supabase-email-outbox.store.js';
import { createMalwareScannerProvider } from './malware-scanner.js';
import { MediaRetryCoordinator } from './media-retry-queue.js';
import { SupabaseMediaRetryStore } from './supabase-media-retry.store.js';
import { PrivacyTombstoneSchedulerService } from '../safety/privacy-tombstone-scheduler.service.js';

/**
 * Isolated background polling worker for migration 019 durable queues:
 * - `email_outbox_jobs` (`claim_email_outbox_jobs` SKIP LOCKED RPC)
 * - `media_retry_jobs` (`claim_media_retry_jobs` SKIP LOCKED RPC)
 *
 * Activates ONLY when APP_MODE=worker AND ENABLE_BACKGROUND_QUEUES=true (never in test mode).
 */
@Injectable()
export class BackgroundQueueWorkerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(BackgroundQueueWorkerService.name);
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private isTickRunning = false;
  private isShuttingDown = false;
  private inFlight: Promise<unknown> | null = null;
  private readonly emailCoordinator: EmailOutboxCoordinator;
  private readonly mediaCoordinator: MediaRetryCoordinator;
  private readonly tombstoneScheduler: PrivacyTombstoneSchedulerService;

  constructor(private readonly databaseService: DatabaseService) {
    this.emailCoordinator = new EmailOutboxCoordinator(
      createEmailAdapter(process.env),
      new SupabaseEmailOutboxStore(this.databaseService)
    );
    this.mediaCoordinator = new MediaRetryCoordinator(
      createMalwareScannerProvider(process.env),
      new SupabaseMediaRetryStore(this.databaseService)
    );
    this.tombstoneScheduler = new PrivacyTombstoneSchedulerService(this.databaseService);
  }

  static shouldStart(env: Record<string, string | undefined> = process.env): boolean {
    return (
      env.APP_MODE === 'worker' &&
      env.ENABLE_BACKGROUND_QUEUES === 'true' &&
      env.NODE_ENV !== 'test'
    );
  }

  isPollingActive(): boolean {
    return this.pollTimer !== null;
  }

  async runSingleTick(): Promise<void> {
    await Promise.allSettled([
      this.emailCoordinator.processReadyBatch({ limit: 20 }),
      this.mediaCoordinator.processReadyBatch({ limit: 20 }),
      this.tombstoneScheduler.processDueTombstones({ limit: 10 }),
    ]);
  }

  onModuleInit(): void {
    if (!BackgroundQueueWorkerService.shouldStart(process.env)) {
      return;
    }

    const intervalMs = Math.max(
      2000,
      Number.parseInt(process.env.BACKGROUND_QUEUE_POLL_MS || '10000', 10) || 10000
    );
    this.isShuttingDown = false;
    this.pollTimer = setInterval(() => {
      if (this.isShuttingDown || this.isTickRunning) return;
      this.isTickRunning = true;
      const run = this.runSingleTick()
        .catch((err) => {
          this.logger.error(
            `Background queue tick failed: ${err instanceof Error ? err.message : 'unknown'}`
          );
        })
        .finally(() => {
          this.isTickRunning = false;
          this.inFlight = null;
        });
      this.inFlight = run;
    }, intervalMs);

    this.logger.log(`Background queue worker started (email + media, interval=${intervalMs}ms).`);
  }

  async onModuleDestroy(): Promise<void> {
    this.isShuttingDown = true;
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    if (this.inFlight) {
      const rawTimeout = Number.parseInt(process.env.WORKER_SHUTDOWN_TIMEOUT_MS || '10000', 10);
      const timeoutMs = Number.isFinite(rawTimeout) ? Math.min(30000, Math.max(100, rawTimeout)) : 10000;
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([
          this.inFlight,
          new Promise<void>((resolve) => {
            timer = setTimeout(resolve, timeoutMs);
          }),
        ]);
      } finally {
        if (timer) clearTimeout(timer);
      }
    }
  }
}
