import { Logger, ServiceUnavailableException } from '@nestjs/common';
import {
  ThrottlerStorageService,
  type ThrottlerStorage,
} from '@nestjs/throttler';
import type { ThrottlerStorageRecord } from '@nestjs/throttler/dist/throttler-storage-record.interface.js';

export interface DistributedThrottlerOptions {
  upstashRestUrl?: string;
  upstashRestToken?: string;
  nodeEnv?: string;
  failClosed?: boolean;
  redisRequired?: boolean;
  timeoutMs?: number;
  keyPrefix?: string;
}

const DEFAULT_TIMEOUT_MS = 1500;
const PLACEHOLDER_RE = /placeholder|sanitized|your[-_]|change[-_]?me/i;

function isUsableConfig(value: string | undefined): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  return trimmed.length >= 8 && !PLACEHOLDER_RE.test(trimmed);
}

/**
 * Distributed NestJS ThrottlerStorage backed by Upstash Redis REST API (/eval Lua script)
 * with explicit fail-closed semantics in production when Redis is configured or required.
 */
export class DistributedThrottlerStorage implements ThrottlerStorage {
  private readonly logger = new Logger(DistributedThrottlerStorage.name);
  private readonly memoryFallback = new ThrottlerStorageService();

  private readonly restUrl?: string;
  private readonly restToken?: string;
  private readonly isProduction: boolean;
  private readonly failClosed: boolean;
  private readonly redisRequired: boolean;
  private readonly timeoutMs: number;
  private readonly keyPrefix: string;

  constructor(options: DistributedThrottlerOptions = {}) {
    const env = process.env;
    const rawUrl = options.upstashRestUrl ?? env.UPSTASH_REDIS_REST_URL;
    const rawToken = options.upstashRestToken ?? env.UPSTASH_REDIS_REST_TOKEN;

    if (isUsableConfig(rawUrl) && isUsableConfig(rawToken)) {
      this.restUrl = rawUrl.trim().replace(/\/+$/, '');
      this.restToken = rawToken.trim();
    }

    const nodeEnv = options.nodeEnv ?? env.NODE_ENV ?? 'development';
    this.isProduction = nodeEnv === 'production';
    this.redisRequired = options.redisRequired ?? env.REDIS_REQUIRED === 'true';
    this.failClosed =
      options.failClosed ??
      (env.RATE_LIMIT_FAIL_CLOSED === 'true' ||
        (this.isProduction && env.RATE_LIMIT_FAIL_CLOSED !== 'false'));
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.keyPrefix = options.keyPrefix ?? 'learnova:api:throttle';
  }

  get mode(): 'upstash-rest' | 'memory' {
    return this.restUrl && this.restToken ? 'upstash-rest' : 'memory';
  }

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string
  ): Promise<ThrottlerStorageRecord> {
    if (!this.restUrl || !this.restToken) {
      if (this.redisRequired) {
        throw new ServiceUnavailableException(
          'Rate limiting store unavailable: Redis is required.'
        );
      }
      return this.memoryFallback.increment(key, ttl, limit, blockDuration, throttlerName);
    }

    try {
      return await this.incrementRedis(key, ttl, limit, blockDuration, throttlerName);
    } catch (err) {
      if (this.failClosed || this.isProduction || this.redisRequired) {
        this.logger.error(
          `Distributed rate limiter unavailable (fail-closed 503): ${
            err instanceof Error ? err.message : 'unknown error'
          }`
        );
        throw new ServiceUnavailableException('Rate limiting store temporarily unavailable.');
      }

      this.logger.warn('Distributed rate limiter unavailable; falling back to in-memory limiter (non-prod).');
      return this.memoryFallback.increment(key, ttl, limit, blockDuration, throttlerName);
    }
  }

  private async incrementRedis(
    key: string,
    ttlMs: number,
    limit: number,
    blockDurationMs: number,
    throttlerName: string
  ): Promise<ThrottlerStorageRecord> {
    const safeTtlMs = Math.max(1000, Math.round(ttlMs));
    const safeBlockMs = Math.max(0, Math.round(blockDurationMs));
    const hitKey = `${this.keyPrefix}:${throttlerName}:${key}`;
    const blockKey = `${this.keyPrefix}:block:${throttlerName}:${key}`;

    const luaScript = `
      local blockTtl = redis.call("PTTL", KEYS[2])
      if blockTtl > 0 then
        local hits = tonumber(redis.call("GET", KEYS[1]) or ARGV[2])
        return {hits, blockTtl, 1, blockTtl}
      end
      local current = redis.call("INCR", KEYS[1])
      local pttl = redis.call("PTTL", KEYS[1])
      if current == 1 or pttl < 0 then
        redis.call("PEXPIRE", KEYS[1], tonumber(ARGV[1]))
        pttl = tonumber(ARGV[1])
      end
      local isBlocked = 0
      local timeToBlock = 0
      if tonumber(ARGV[3]) > 0 and current > tonumber(ARGV[2]) then
        redis.call("SET", KEYS[2], "1", "PX", tonumber(ARGV[3]))
        isBlocked = 1
        timeToBlock = tonumber(ARGV[3])
      end
      return {current, pttl, isBlocked, timeToBlock}
    `;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await fetch(`${this.restUrl}/eval`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.restToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([
          luaScript,
          2,
          hitKey,
          blockKey,
          String(safeTtlMs),
          String(limit),
          String(safeBlockMs),
        ]),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`Redis REST status ${response.status}`);
      }

      const data = (await response.json()) as { result?: unknown; error?: string };
      if (data?.error || !Array.isArray(data?.result) || data.result.length < 4) {
        throw new Error('Malformed Redis REST response');
      }

      const totalHits = Number(data.result[0]);
      const pttlMs = Number(data.result[1]);
      const isBlocked = Number(data.result[2]) === 1;
      const blockTtlMs = Number(data.result[3]);

      if (!Number.isFinite(totalHits) || !Number.isFinite(pttlMs)) {
        throw new Error('Invalid Redis numeric values');
      }

      return {
        totalHits,
        timeToExpire: Math.max(1, Math.ceil(pttlMs / 1000)),
        isBlocked,
        timeToBlockExpire: isBlocked ? Math.max(1, Math.ceil(blockTtlMs / 1000)) : 0,
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
