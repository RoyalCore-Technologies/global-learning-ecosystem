import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ServiceUnavailableException } from '@nestjs/common';
import { DistributedThrottlerStorage } from './distributed-throttler.storage.js';
import { validateRedisEnvironment } from '../../config/env-validation.js';

describe('DistributedThrottlerStorage & Redis Validation', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('uses in-memory mode locally when Redis is not configured and not required', async () => {
    const storage = new DistributedThrottlerStorage({
      nodeEnv: 'development',
      redisRequired: false,
    });

    expect(storage.mode).toBe('memory');
    const rec1 = await storage.increment('ip:1.2.3.4', 60000, 2, 0, 'default');
    const rec2 = await storage.increment('ip:1.2.3.4', 60000, 2, 0, 'default');

    expect(rec1.totalHits).toBe(1);
    expect(rec2.totalHits).toBe(2);
    expect(rec2.isBlocked).toBe(false);
  });

  it('fails closed when REDIS_REQUIRED=true and Redis is unconfigured', async () => {
    const storage = new DistributedThrottlerStorage({
      nodeEnv: 'production',
      redisRequired: true,
    });

    await expect(
      storage.increment('ip:1.2.3.4', 60000, 10, 0, 'default')
    ).rejects.toThrow(ServiceUnavailableException);
  });

  it('shares counters across two independent API replica storage instances via Upstash REST', async () => {
    const sharedCounts = new Map<string, number>();

    globalThis.fetch = vi.fn().mockImplementation(async (_url, init) => {
      const payload = JSON.parse(String(init?.body)) as unknown[];
      const hitKey = String(payload[2]);
      const next = (sharedCounts.get(hitKey) ?? 0) + 1;
      sharedCounts.set(hitKey, next);
      return {
        ok: true,
        status: 200,
        json: async () => ({ result: [next, 59000, 0, 0] }),
      };
    }) as unknown as typeof fetch;

    const replicaA = new DistributedThrottlerStorage({
      upstashRestUrl: 'https://shared-redis.upstash.io',
      upstashRestToken: 'valid-upstash-token-123',
      nodeEnv: 'production',
    });
    const replicaB = new DistributedThrottlerStorage({
      upstashRestUrl: 'https://shared-redis.upstash.io',
      upstashRestToken: 'valid-upstash-token-123',
      nodeEnv: 'production',
    });

    expect(replicaA.mode).toBe('upstash-rest');
    expect(replicaB.mode).toBe('upstash-rest');

    const hit1 = await replicaA.increment('user:u1', 60000, 2, 0, 'default');
    const hit2 = await replicaB.increment('user:u1', 60000, 2, 0, 'default');
    const hit3 = await replicaA.increment('user:u1', 60000, 2, 0, 'default');

    expect(hit1.totalHits).toBe(1);
    expect(hit2.totalHits).toBe(2);
    expect(hit3.totalHits).toBe(3);
  });

  it('fails closed (503) in production during Redis outage instead of falling back to unrestricted memory', async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('ETIMEDOUT')) as unknown as typeof fetch;

    const storage = new DistributedThrottlerStorage({
      upstashRestUrl: 'https://shared-redis.upstash.io',
      upstashRestToken: 'valid-upstash-token-123',
      nodeEnv: 'production',
      failClosed: true,
    });

    await expect(
      storage.increment('ip:9.9.9.9', 60000, 10, 0, 'default')
    ).rejects.toThrow(ServiceUnavailableException);
  });

  it('falls back to in-memory limiter in non-prod when failClosed is false', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
    }) as unknown as typeof fetch;

    const storage = new DistributedThrottlerStorage({
      upstashRestUrl: 'https://shared-redis.upstash.io',
      upstashRestToken: 'valid-upstash-token-123',
      nodeEnv: 'development',
      failClosed: false,
    });

    const rec = await storage.increment('ip:local', 60000, 5, 0, 'default');
    expect(rec.totalHits).toBe(1);
  });

  it('validates Redis environment pairing, HTTPS, and placeholder rejection', () => {
    expect(() =>
      validateRedisEnvironment({
        NODE_ENV: 'production',
        UPSTASH_REDIS_REST_URL: 'https://redis.upstash.io',
      })
    ).toThrow(/paired/i);

    expect(() =>
      validateRedisEnvironment({
        NODE_ENV: 'production',
        UPSTASH_REDIS_REST_URL: 'http://redis.upstash.io',
        UPSTASH_REDIS_REST_TOKEN: 'real-looking-token-1234',
      })
    ).toThrow(/HTTPS/i);

    expect(() =>
      validateRedisEnvironment({
        NODE_ENV: 'production',
        REDIS_REQUIRED: 'true',
      })
    ).toThrow(/REDIS_REQUIRED=true/i);

    const ok = validateRedisEnvironment(
      {
        NODE_ENV: 'production',
        UPSTASH_REDIS_REST_URL: 'https://redis.upstash.io',
        UPSTASH_REDIS_REST_TOKEN: 'real-looking-token-1234',
        REDIS_REQUIRED: 'true',
      },
      { throwOnError: true }
    );
    expect(ok.isValid).toBe(true);
    expect(ok.mode).toBe('upstash-rest');
  });

  it('sets isBlocked when blockDuration > 0 and fails closed on malformed Redis REST payload', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ result: [3, 60000, 1, 30000] }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ result: 'unexpected-non-array' }),
      });
    vi.stubGlobal('fetch', fetchMock);

    const storage = new DistributedThrottlerStorage({
      upstashRestUrl: 'https://redis.upstash.io',
      upstashRestToken: 'real-looking-token-1234',
      failClosed: true,
    });

    const blocked = await storage.increment('key-block', 60000, 2, 30000, 'default');
    expect(blocked.totalHits).toBe(3);
    expect(blocked.isBlocked).toBe(true);
    expect(blocked.timeToBlockExpire).toBe(30);

    await expect(storage.increment('key-malformed', 60000, 2, 0, 'default')).rejects.toThrow(
      /rate limit/i
    );
  });
});
