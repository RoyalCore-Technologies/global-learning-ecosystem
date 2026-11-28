export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetTime: number;
  isBackendFailure?: boolean;
  status?: number;
  failureReason?: string;
  backend?: 'upstash-rest' | 'memory';
}

/**
 * Rate Limiter Architecture:
 * - Distributed Mode: When UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are
 *   configured, executes atomic INCR + EXPIRE against Upstash Redis REST API.
 * - Default Local Mode: In-memory rolling-window tracker (5 requests per 1 hour per user/IP).
 * - Security Fail-Closed Policy (Phase H.0 / H.2):
 *   When the distributed Redis backend encounters a network partition, timeout, or HTTP 5xx,
 *   sensitive academic data exports fail closed (HTTP 503 Service Unavailable) in production
 *   or when RATE_LIMIT_FAIL_CLOSED=true, preventing unconstrained data scraping.
 *   In non-production environments when RATE_LIMIT_FAIL_CLOSED is not 'true', falls back
 *   to the local in-memory limiter.
 */
interface RateLimitEntry {
  timestamps: number[];
}

const exportRateLimitStore = new Map<string, RateLimitEntry>();
export const EXPORT_MAX_REQUESTS = 5;
export const EXPORT_WINDOW_MS = 60 * 60 * 1000; // 1 hour
export const EXPORT_WINDOW_SEC = 60 * 60;

let simulatedBackendFailure: {
  active: boolean;
  policy: 'fail-closed' | 'fail-open';
} = {
  active: false,
  policy: 'fail-closed',
};

export function _resetExportRateLimits() {
  exportRateLimitStore.clear();
  simulatedBackendFailure = { active: false, policy: 'fail-closed' };
}

export function _simulateRateLimiterFailure(
  shouldFail: boolean,
  policy: 'fail-closed' | 'fail-open' = 'fail-closed'
) {
  simulatedBackendFailure = { active: shouldFail, policy };
}

async function checkUpstashRestRateLimit(
  key: string,
  restUrl: string,
  restToken: string
): Promise<RateLimitResult> {
  const redisKey = `learnova:ratelimit:export:${key}`;
  const baseUrl = restUrl.replace(/\/+$/, '');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3000);

  // Atomic Lua script: increments counter and ensures TTL is always set (even on missing TTL=-1)
  const luaScript = `
    local current = redis.call("INCR", KEYS[1])
    local ttl = redis.call("TTL", KEYS[1])
    if current == 1 or ttl < 0 then
      redis.call("EXPIRE", KEYS[1], tonumber(ARGV[1]))
      ttl = tonumber(ARGV[1])
    end
    return {current, ttl}
  `;

  try {
    const res = await fetch(`${baseUrl}/eval`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${restToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([luaScript, 1, redisKey, String(EXPORT_WINDOW_SEC)]),
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error(`Upstash REST returned HTTP ${res.status}`);
    }

    const data = (await res.json()) as { result?: unknown; error?: string };
    if (data?.error || !Array.isArray(data?.result) || data.result.length < 2) {
      throw new Error('Malformed Upstash REST response');
    }

    const count = Number(data.result[0]);
    const ttl = Number(data.result[1]);
    if (!Number.isFinite(count) || !Number.isFinite(ttl) || count < 1) {
      throw new Error('Invalid numeric values in Upstash REST response');
    }

    if (count > EXPORT_MAX_REQUESTS) {
      return {
        allowed: false,
        remaining: 0,
        resetTime: Math.max(ttl, 1),
        status: 429,
        backend: 'upstash-rest',
      };
    }

    return {
      allowed: true,
      remaining: Math.max(EXPORT_MAX_REQUESTS - count, 0),
      resetTime: Math.max(ttl, 1),
      status: 200,
      backend: 'upstash-rest',
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function checkRateLimit(key: string): Promise<RateLimitResult> {
  const isProd = process.env.NODE_ENV === 'production';
  const failClosedConfigured =
    process.env.RATE_LIMIT_FAIL_CLOSED === 'true' ||
    (isProd && process.env.RATE_LIMIT_FAIL_CLOSED !== 'false');

  // 1. Simulated backend failure hook (for deterministic test verification)
  if (simulatedBackendFailure.active) {
    if (simulatedBackendFailure.policy === 'fail-closed' || failClosedConfigured) {
      return {
        allowed: false,
        remaining: 0,
        resetTime: 60,
        isBackendFailure: true,
        status: 503,
        failureReason: 'RATE_LIMITER_UNAVAILABLE',
      };
    }
    // Fail-open fallback: proceeds to evaluate local in-memory sliding window
  }

  // 2. Real Upstash Redis REST adapter when configured
  const upstashUrl = process.env.UPSTASH_REDIS_REST_URL;
  const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (upstashUrl && upstashToken) {
    try {
      return await checkUpstashRestRateLimit(key, upstashUrl, upstashToken);
    } catch {
      if (failClosedConfigured) {
        return {
          allowed: false,
          remaining: 0,
          resetTime: 60,
          isBackendFailure: true,
          status: 503,
          failureReason: 'RATE_LIMITER_UNAVAILABLE',
        };
      }
      // Non-prod fail-open fallback to in-memory limiter
    }
  }

  // 3. Sliding Window In-Memory Evaluation
  const now = Date.now();
  let entry = exportRateLimitStore.get(key);
  if (!entry) {
    entry = { timestamps: [] };
    exportRateLimitStore.set(key, entry);
  }

  entry.timestamps = entry.timestamps.filter((ts) => now - ts < EXPORT_WINDOW_MS);

  if (entry.timestamps.length >= EXPORT_MAX_REQUESTS) {
    const oldest = entry.timestamps[0];
    const resetTime = Math.ceil((oldest + EXPORT_WINDOW_MS - now) / 1000);
    return {
      allowed: false,
      remaining: 0,
      resetTime: Math.max(resetTime, 1),
      status: 429,
      backend: 'memory',
    };
  }

  entry.timestamps.push(now);
  return {
    allowed: true,
    remaining: EXPORT_MAX_REQUESTS - entry.timestamps.length,
    resetTime: Math.ceil(EXPORT_WINDOW_MS / 1000),
    status: 200,
    backend: 'memory',
  };
}
