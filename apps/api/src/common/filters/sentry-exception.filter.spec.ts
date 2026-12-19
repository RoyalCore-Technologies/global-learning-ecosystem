import { ArgumentsHost, BadRequestException, InternalServerErrorException } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { SentryExceptionFilter } from './sentry-exception.filter.js';
import { SentryTelemetryAdapter } from '../../adapters/telemetry.adapter.js';

describe('SentryExceptionFilter', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function mockHost(): ArgumentsHost {
    return {
      switchToHttp: () => ({
        getRequest: () => ({ method: 'GET', url: '/api/v1/courses?token=secret_123' }),
        getResponse: () => ({ status: () => ({ json: vi.fn() }) }),
      }),
    } as unknown as ArgumentsHost;
  }

  it('captures scrubbed 5xx errors without query strings or secret values', async () => {
    vi.spyOn(BaseExceptionFilter.prototype, 'catch').mockImplementation(() => undefined);
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ id: 'evt-1' }), { status: 200 }));

    const adapter = new SentryTelemetryAdapter('https://abc123@o111.ingest.sentry.io/999', 'staging');
    const filter = new SentryExceptionFilter(adapter);

    filter.catch(
      new InternalServerErrorException('Database failed with sk_live_abc123 and user@example.com'),
      mockHost()
    );

    await new Promise((r) => setTimeout(r, 10));
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const body = String((fetchSpy.mock.calls[0][1] as RequestInit).body);
    expect(body).not.toContain('sk_live_abc123');
    expect(body).not.toContain('user@example.com');
    expect(body).not.toContain('secret_123');
    expect(body).toContain('/api/v1/courses');
  });

  it('does not dispatch 4xx client errors or fail when Sentry is unconfigured', async () => {
    vi.spyOn(BaseExceptionFilter.prototype, 'catch').mockImplementation(() => undefined);
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    const active = new SentryExceptionFilter(
      new SentryTelemetryAdapter('https://abc123@o111.ingest.sentry.io/999', 'staging')
    );
    active.catch(new BadRequestException('Invalid input'), mockHost());
    expect(fetchSpy).not.toHaveBeenCalled();

    const disabled = new SentryExceptionFilter(new SentryTelemetryAdapter('', 'development'));
    disabled.catch(new InternalServerErrorException('Local error'), mockHost());
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
