import 'reflect-metadata';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { NestFactory } from '@nestjs/core';
import { WorkerModule } from '../worker.module.js';
import { bootstrapWorker } from '../worker.js';
import { WebhookInboxWorkerService } from './webhook-inbox-worker.service.js';
import { PaymentAdapterRegistry } from './adapters/payment-adapter.registry.js';
import type { DatabaseService } from '../database/database.service.js';
import type { MonetizationService } from './monetization.service.js';

describe('WebhookInboxWorkerService Lifecycle & Worker Isolation', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(async () => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it('prevents background polling in API mode even when ENABLE_WEBHOOK_WORKER=true', () => {
    expect(
      WebhookInboxWorkerService.shouldStartBackgroundPoller({
        APP_MODE: 'api',
        ENABLE_WEBHOOK_WORKER: 'true',
        NODE_ENV: 'production',
      })
    ).toBe(false);

    expect(
      WebhookInboxWorkerService.shouldStartBackgroundPoller({
        ENABLE_WEBHOOK_WORKER: 'true',
        NODE_ENV: 'development',
      })
    ).toBe(false);
  });

  it('keeps worker disabled by default when ENABLE_WEBHOOK_WORKER is unset', () => {
    expect(
      WebhookInboxWorkerService.shouldStartBackgroundPoller({
        APP_MODE: 'worker',
        NODE_ENV: 'production',
      })
    ).toBe(false);
  });

  it('prevents accidental activation in test environments', () => {
    expect(
      WebhookInboxWorkerService.shouldStartBackgroundPoller({
        APP_MODE: 'worker',
        ENABLE_WEBHOOK_WORKER: 'true',
        NODE_ENV: 'test',
      })
    ).toBe(false);
  });

  it('activates polling only with APP_MODE=worker and ENABLE_WEBHOOK_WORKER=true in non-test env', () => {
    expect(
      WebhookInboxWorkerService.shouldStartBackgroundPoller({
        APP_MODE: 'worker',
        ENABLE_WEBHOOK_WORKER: 'true',
        NODE_ENV: 'production',
      })
    ).toBe(true);
  });

  it('starts polling on explicit worker init and drains in-flight work on graceful shutdown', async () => {
    process.env.APP_MODE = 'worker';
    process.env.ENABLE_WEBHOOK_WORKER = 'true';
    process.env.NODE_ENV = 'production';
    process.env.WEBHOOK_WORKER_POLL_MS = '2000';
    process.env.WORKER_SHUTDOWN_TIMEOUT_MS = '500';

    const db = { getAdminClient: vi.fn() } as unknown as DatabaseService;
    const registry = {} as unknown as PaymentAdapterRegistry;
    const monetization = {} as unknown as MonetizationService;
    const worker = new WebhookInboxWorkerService(db, registry, monetization);

    let resolveBatch!: () => void;
    const batchSpy = vi.spyOn(worker, 'processPendingBatch').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveBatch = () =>
            resolve({
              workerId: 'w-graceful',
              recoveredStaleCount: 0,
              claimedCount: 1,
              succeededCount: 1,
              retriedCount: 0,
              deadLetteredCount: 0,
              skippedCount: 0,
            });
        })
    );

    vi.useFakeTimers();
    worker.onModuleInit();
    expect(worker.isPollingActive()).toBe(true);

    // Advance one interval to trigger an in-flight batch
    await vi.advanceTimersByTimeAsync(2000);
    expect(batchSpy).toHaveBeenCalledTimes(1);

    // Begin graceful shutdown while batch is still in flight
    const destroyPromise = worker.onModuleDestroy();
    expect(worker.isPollingActive()).toBe(false);

    // Resolve batch before timeout
    resolveBatch();
    await destroyPromise;
    vi.useRealTimers();
  });

  it('bootstrapWorker fails closed when APP_MODE or ENABLE_WEBHOOK_WORKER is missing, and boots ApplicationContext without HTTP server when enabled', async () => {
    process.env.APP_MODE = 'api';
    process.env.ENABLE_WEBHOOK_WORKER = 'true';
    await expect(bootstrapWorker()).rejects.toThrow(/APP_MODE=worker/);

    process.env.APP_MODE = 'worker';
    process.env.ENABLE_WEBHOOK_WORKER = 'false';
    await expect(bootstrapWorker()).rejects.toThrow(/ENABLE_WEBHOOK_WORKER=true/);

    process.env.APP_MODE = 'worker';
    process.env.ENABLE_WEBHOOK_WORKER = 'true';
    process.env.NODE_ENV = 'development';

    const enableShutdownHooks = vi.fn();
    const close = vi.fn().mockResolvedValue(undefined);
    const createCtxSpy = vi
      .spyOn(NestFactory, 'createApplicationContext')
      .mockResolvedValue({
        enableShutdownHooks,
        close,
      } as unknown as Awaited<ReturnType<typeof NestFactory.createApplicationContext>>);

    const ctx = await bootstrapWorker();
    expect(createCtxSpy).toHaveBeenCalledWith(WorkerModule, {
      logger: ['log', 'warn', 'error'],
    });
    expect(enableShutdownHooks).toHaveBeenCalledTimes(1);
    expect(ctx).toBeDefined();
  });
});
