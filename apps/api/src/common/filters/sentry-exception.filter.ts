import { ArgumentsHost, Catch, HttpException, type HttpServer } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { createTelemetryAdapter, type SentryTelemetryAdapter } from '../../adapters/telemetry.adapter.js';

/**
 * Global NestJS exception filter that forwards 5xx/unhandled runtime errors
 * through the PII- and secret-scrubbing SentryTelemetryAdapter (no-op if unconfigured).
 */
@Catch()
export class SentryExceptionFilter extends BaseExceptionFilter {
  private readonly telemetry: SentryTelemetryAdapter;

  constructor(telemetry?: SentryTelemetryAdapter, applicationRef?: HttpServer) {
    super(applicationRef);
    this.telemetry = telemetry ?? createTelemetryAdapter(process.env);
  }

  catch(exception: unknown, host: ArgumentsHost): void {
    const status = exception instanceof HttpException ? exception.getStatus() : 500;
    if (status >= 500 && this.telemetry.enabled) {
      const ctx = host.switchToHttp();
      const req = ctx.getRequest<{ method?: string; url?: string }>();
      const rawMessage =
        exception instanceof Error ? exception.message : 'Unhandled server exception';
      const message = rawMessage.replace(
        /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
        '[REDACTED_EMAIL]'
      );

      void this.telemetry
        .captureEvent({
          message,
          level: 'error',
          environment: process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || 'development',
          extra: {
            status,
            method: req?.method || 'UNKNOWN',
            path: req?.url ? req.url.split('?')[0] : 'UNKNOWN',
          },
        })
        .catch(() => undefined);
    }

    super.catch(exception, host);
  }
}
