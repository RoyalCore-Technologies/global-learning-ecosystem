import 'reflect-metadata';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ConfigService } from '@nestjs/config';
import type { Response } from 'express';
import { HealthController } from './health.controller.js';
import { HealthService } from './health.service.js';
import type { DatabaseService } from '../database/database.service.js';

function createConfig(values: Record<string, string>): ConfigService {
  return {
    get: (key: string, defaultVal?: string) => values[key] ?? defaultVal,
  } as unknown as ConfigService;
}

function createMockDb(behavior: 'ok' | 'error' | 'delay', delayMs = 200) {
  const limitFn = vi.fn().mockImplementation(async () => {
    if (behavior === 'delay') {
      await new Promise((r) => setTimeout(r, delayMs));
      return { error: null };
    }
    if (behavior === 'error') {
      return { error: { message: 'postgres://secret-user:secret-pass@internal-db:5432/prod' } };
    }
    return { error: null };
  });

  const selectFn = vi.fn().mockReturnValue({ limit: limitFn });
  const fromFn = vi.fn().mockReturnValue({ select: selectFn });
  const getAdminClient = vi.fn().mockReturnValue({ from: fromFn });

  return {
    db: { getAdminClient } as unknown as DatabaseService,
    fromFn,
  };
}

describe('HealthController & HealthService', () => {
  const originalEnv = { ...process.env };
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    delete process.env.REDIS_REQUIRED;
    delete process.env.RATE_LIMIT_FAIL_CLOSED;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('exposes liveness on /health and /health/live without querying DB', () => {
    const { db, fromFn } = createMockDb('error');
    const service = new HealthService(createConfig({ NODE_ENV: 'production' }), db);
    const controller = new HealthController(service);

    const live = controller.check();
    const alias = controller.checkLive();

    expect(live.status).toBe('ok');
    expect(live.service).toBe('platform-api');
    expect(live.uptimeSeconds).toBeGreaterThanOrEqual(0);
    expect(alias.status).toBe('ok');
    expect(fromFn).not.toHaveBeenCalled();
  });

  it('returns 200 readiness in unconfigured local development mode', async () => {
    const service = new HealthService(createConfig({ NODE_ENV: 'development' }));
    const controller = new HealthController(service);
    const res = { status: vi.fn() } as unknown as Response;

    const body = await controller.checkReady(res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(body.ready).toBe(true);
    expect(body.status).toBe('ok');
    expect(body.checks.database.status).toBe('skipped_unconfigured');
    expect(body.checks.redis.status).toBe('skipped_unconfigured');
  });

  it('returns 503 readiness in production when database is unconfigured', async () => {
    const service = new HealthService(createConfig({ NODE_ENV: 'production' }));
    const controller = new HealthController(service);
    const res = { status: vi.fn() } as unknown as Response;

    const body = await controller.checkReady(res);

    expect(res.status).toHaveBeenCalledWith(503);
    expect(body.ready).toBe(false);
    expect(body.status).toBe('down');
    expect(body.checks.database.status).toBe('down');
  });

  it('returns 200 readiness when DB and optional Redis are healthy', async () => {
    const { db } = createMockDb('ok');
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200 }) as unknown as typeof fetch;

    const service = new HealthService(
      createConfig({
        NODE_ENV: 'production',
        SUPABASE_URL: 'https://proj.supabase.co',
        UPSTASH_REDIS_REST_URL: 'https://redis.upstash.io',
        UPSTASH_REDIS_REST_TOKEN: 'secret-token-value',
      }),
      db
    );
    const controller = new HealthController(service);
    const res = { status: vi.fn() } as unknown as Response;

    const body = await controller.checkReady(res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(body.ready).toBe(true);
    expect(body.checks.database.status).toBe('ok');
    expect(body.checks.redis.status).toBe('ok');
  });

  it('returns 503 without leaking error strings or credentials when DB fails', async () => {
    const { db } = createMockDb('error');
    const service = new HealthService(
      createConfig({
        NODE_ENV: 'production',
        SUPABASE_URL: 'https://proj.supabase.co',
      }),
      db
    );
    const controller = new HealthController(service);
    const res = { status: vi.fn() } as unknown as Response;

    const body = await controller.checkReady(res);
    const serialized = JSON.stringify(body);

    expect(res.status).toHaveBeenCalledWith(503);
    expect(body.ready).toBe(false);
    expect(body.checks.database.status).toBe('down');
    expect(serialized).not.toContain('secret-pass');
    expect(serialized).not.toContain('supabase.co');
  });

  it('returns 503 with timeout status when DB check exceeds bounded timeout', async () => {
    const { db } = createMockDb('delay', 400);
    const service = new HealthService(
      createConfig({
        NODE_ENV: 'production',
        SUPABASE_URL: 'https://proj.supabase.co',
        HEALTH_DB_TIMEOUT_MS: '120',
      }),
      db
    );

    const result = await service.getReadiness();

    expect(result.httpStatus).toBe(503);
    expect(result.body.ready).toBe(false);
    expect(result.body.checks.database.status).toBe('timeout');
  });

  it('fails readiness when Redis is unreachable in fail-closed/production mode, but degrades cleanly in non-prod fail-open', async () => {
    const { db } = createMockDb('ok');
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('ECONNREFUSED')) as unknown as typeof fetch;

    const prodService = new HealthService(
      createConfig({
        NODE_ENV: 'production',
        SUPABASE_URL: 'https://proj.supabase.co',
        UPSTASH_REDIS_REST_URL: 'https://redis.upstash.io',
        UPSTASH_REDIS_REST_TOKEN: 'tok',
      }),
      db
    );
    const prodRes = await prodService.getReadiness();
    expect(prodRes.httpStatus).toBe(503);
    expect(prodRes.body.ready).toBe(false);
    expect(prodRes.body.checks.redis.status).toBe('down');

    const devService = new HealthService(
      createConfig({
        NODE_ENV: 'development',
        SUPABASE_URL: 'https://proj.supabase.co',
        UPSTASH_REDIS_REST_URL: 'https://redis.upstash.io',
        UPSTASH_REDIS_REST_TOKEN: 'tok',
      }),
      db
    );
    const devRes = await devService.getReadiness();
    expect(devRes.httpStatus).toBe(200);
    expect(devRes.body.ready).toBe(true);
    expect(devRes.body.status).toBe('degraded');
    expect(devRes.body.checks.redis.status).toBe('degraded');
  });

  it('coalesces concurrent readiness checks to avoid probe stampedes', async () => {
    const { db, fromFn } = createMockDb('delay', 80);
    const service = new HealthService(
      createConfig({
        NODE_ENV: 'production',
        SUPABASE_URL: 'https://proj.supabase.co',
      }),
      db
    );

    const [a, b, c] = await Promise.all([
      service.getReadiness(),
      service.getReadiness(),
      service.getReadiness(),
    ]);

    expect(fromFn).toHaveBeenCalledTimes(1);
    expect(a.httpStatus).toBe(200);
    expect(b.httpStatus).toBe(200);
    expect(c.httpStatus).toBe(200);
  });
});
