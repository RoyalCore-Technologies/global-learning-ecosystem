import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { WorkerModule } from './worker.module.js';
import {
  validateProductionEnvironment,
  validatePaymentEnvironment,
  validateRedisEnvironment,
} from './config/env-validation.js';
import { SentryTelemetryAdapter } from './adapters/telemetry.adapter.js';

export function validateWorkerEnvironment(
  env: Record<string, string | undefined> = process.env,
  logger: Pick<Logger, 'warn'> = new Logger('WorkerBootstrap')
): void {
  if (env.APP_MODE !== 'worker') {
    throw new Error(
      'CONFIGURATION ERROR: Dedicated worker entrypoint requires APP_MODE=worker.'
    );
  }
  if (env.ENABLE_WEBHOOK_WORKER !== 'true') {
    throw new Error(
      'CONFIGURATION ERROR: Dedicated worker entrypoint requires ENABLE_WEBHOOK_WORKER=true.'
    );
  }
  if (env.BACKGROUND_QUEUES_REQUIRED === 'true' && env.ENABLE_BACKGROUND_QUEUES !== 'true') {
    throw new Error(
      'CONFIGURATION ERROR: BACKGROUND_QUEUES_REQUIRED=true requires ENABLE_BACKGROUND_QUEUES=true.'
    );
  }
  if (env.ENABLE_BACKGROUND_QUEUES !== 'true') {
    logger.warn(
      'Worker started with ENABLE_BACKGROUND_QUEUES!=true; durable email_outbox_jobs and media_retry_jobs polling is disabled.'
    );
  }
}

export async function bootstrapWorker() {
  const logger = new Logger('WorkerBootstrap');

  validateWorkerEnvironment(process.env, logger);

  validateProductionEnvironment();
  validatePaymentEnvironment();
  validateRedisEnvironment();

  // ApplicationContext boots DI services and lifecycle hooks without opening an HTTP port.
  const appContext = await NestFactory.createApplicationContext(WorkerModule, {
    logger: ['log', 'warn', 'error'],
  });

  appContext.enableShutdownHooks();

  let shuttingDown = false;
  const handleSignal = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.log(`Received ${signal}; draining background worker and shutting down...`);
    try {
      await appContext.close();
      process.exit(0);
    } catch (err) {
      logger.error(
        `Worker shutdown error: ${err instanceof Error ? err.message : 'unknown error'}`
      );
      process.exit(1);
    }
  };

  process.on('SIGTERM', () => void handleSignal('SIGTERM'));
  process.on('SIGINT', () => void handleSignal('SIGINT'));

  logger.log('Learnova background worker context initialized (no public HTTP port bound).');
  return appContext;
}

if (process.env.NODE_ENV !== 'test') {
  void bootstrapWorker().catch(async (err) => {
    const message = err instanceof Error ? err.message : 'unknown worker startup error';
    try {
      const telemetry = new SentryTelemetryAdapter(
        process.env.SENTRY_DSN,
        process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || 'development'
      );
      await telemetry.captureEvent({
        message: `Worker fatal startup failure: ${message}`,
        level: 'fatal',
        environment: process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || 'development',
        tags: { service: 'platform-worker', phase: 'bootstrap' },
      });
    } catch {
      // Non-blocking telemetry fallback
    }
    // eslint-disable-next-line no-console
    console.error('[Platform Worker] Fatal startup failure:', message);
    process.exit(1);
  });
}
