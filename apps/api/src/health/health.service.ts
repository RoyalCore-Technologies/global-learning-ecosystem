import { Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ServiceHealth } from '@platform/types';
import { DatabaseService } from '../database/database.service.js';

export type DependencyCheckStatus =
  | 'ok'
  | 'degraded'
  | 'down'
  | 'timeout'
  | 'skipped_unconfigured';

export interface DependencyCheckResult {
  status: DependencyCheckStatus;
  required: boolean;
  latencyMs?: number;
}

export interface ReadinessHealthResponse {
  status: 'ok' | 'degraded' | 'down';
  ready: boolean;
  service: string;
  version: string;
  timestamp: string;
  environment: string;
  checks: {
    database: DependencyCheckResult;
    redis: DependencyCheckResult;
  };
}

const DEFAULT_DB_TIMEOUT_MS = 2500;
const DEFAULT_REDIS_TIMEOUT_MS = 1500;

@Injectable()
export class HealthService {
  private readonly startTime = Date.now();
  private inFlightReadiness: Promise<{ httpStatus: number; body: ReadinessHealthResponse }> | null = null;

  constructor(
    private readonly configService: ConfigService,
    @Optional() private readonly databaseService?: DatabaseService
  ) {}

  /**
   * Liveness probe: verifies only that the Node/NestJS process is responsive.
   * Deliberately decoupled from external database/Redis dependencies so container
   * orchestrators do not restart healthy instances during transient outages.
   */
  getHealth(): ServiceHealth {
    const uptimeSeconds = Math.floor((Date.now() - this.startTime) / 1000);
    const nodeEnv = this.configService.get<string>('NODE_ENV', 'development') || 'development';

    return {
      status: 'ok',
      service: 'platform-api',
      version: '0.1.0',
      timestamp: new Date().toISOString(),
      uptimeSeconds,
      environment: nodeEnv,
      details: {
        memoryUsage: process.memoryUsage(),
        nodeVersion: process.version,
        platform: process.platform,
      },
    };
  }

  /**
   * Readiness probe: verifies whether this instance can safely serve traffic.
   * Coalesces concurrent checks so probe bursts cannot pile up against dependencies.
   */
  async getReadiness(): Promise<{ httpStatus: number; body: ReadinessHealthResponse }> {
    if (this.inFlightReadiness) {
      return this.inFlightReadiness;
    }

    this.inFlightReadiness = this.evaluateReadiness().finally(() => {
      this.inFlightReadiness = null;
    });

    return this.inFlightReadiness;
  }

  private async evaluateReadiness(): Promise<{ httpStatus: number; body: ReadinessHealthResponse }> {
    const nodeEnv =
      this.configService.get<string>('NODE_ENV', process.env.NODE_ENV || 'development') ||
      'development';
    const isProduction = nodeEnv === 'production';

    const [databaseCheck, redisCheck] = await Promise.all([
      this.checkDatabase(isProduction),
      this.checkRedis(isProduction),
    ]);

    const dbBlocking =
      databaseCheck.required &&
      databaseCheck.status !== 'ok' &&
      databaseCheck.status !== 'skipped_unconfigured';

    const redisBlocking =
      redisCheck.required &&
      redisCheck.status !== 'ok' &&
      redisCheck.status !== 'skipped_unconfigured';

    const ready = !dbBlocking && !redisBlocking;
    const status: ReadinessHealthResponse['status'] = !ready
      ? 'down'
      : redisCheck.status === 'degraded'
        ? 'degraded'
        : 'ok';

    return {
      httpStatus: ready ? 200 : 503,
      body: {
        status,
        ready,
        service: 'platform-api',
        version: '0.1.0',
        timestamp: new Date().toISOString(),
        environment: nodeEnv,
        checks: {
          database: databaseCheck,
          redis: redisCheck,
        },
      },
    };
  }

  private async checkDatabase(isProduction: boolean): Promise<DependencyCheckResult> {
    const rawSupabaseUrl =
      this.configService.get<string>('SUPABASE_URL', '') ||
      this.configService.get<string>('NEXT_PUBLIC_SUPABASE_URL', '') ||
      process.env.SUPABASE_URL ||
      process.env.NEXT_PUBLIC_SUPABASE_URL ||
      '';

    const isConfigured =
      Boolean(rawSupabaseUrl.trim()) && !rawSupabaseUrl.includes('placeholder');

    if (!isConfigured) {
      if (!isProduction) {
        return { status: 'skipped_unconfigured', required: false };
      }
      return { status: 'down', required: true };
    }

    if (!this.databaseService) {
      return { status: 'down', required: true };
    }

    const timeoutMs = this.parseTimeoutMs('HEALTH_DB_TIMEOUT_MS', DEFAULT_DB_TIMEOUT_MS);
    const startedAt = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;

    try {
      const client = this.databaseService.getAdminClient();
      const queryPromise = Promise.resolve(
        client
          .from('profiles')
          .select('id', { count: 'exact', head: true })
          .limit(1)
      );

      const timeoutPromise = new Promise<{ error: { message: string }; __timedOut: true }>(
        (resolve) => {
          timer = setTimeout(() => {
            resolve({ error: { message: 'timeout' }, __timedOut: true });
          }, timeoutMs);
        }
      );

      const result = (await Promise.race([queryPromise, timeoutPromise])) as {
        error?: unknown;
        __timedOut?: boolean;
      };

      const latencyMs = Date.now() - startedAt;

      if (result?.__timedOut) {
        return { status: 'timeout', required: true, latencyMs };
      }

      if (result?.error) {
        return { status: 'down', required: true, latencyMs };
      }

      return { status: 'ok', required: true, latencyMs };
    } catch {
      return {
        status: 'down',
        required: true,
        latencyMs: Date.now() - startedAt,
      };
    } finally {
      if (timer) {
        clearTimeout(timer);
      }
    }
  }

  private async checkRedis(isProduction: boolean): Promise<DependencyCheckResult> {
    const restUrl = (
      this.configService.get<string>('UPSTASH_REDIS_REST_URL', '') ||
      process.env.UPSTASH_REDIS_REST_URL ||
      ''
    ).trim();
    const restToken = (
      this.configService.get<string>('UPSTASH_REDIS_REST_TOKEN', '') ||
      process.env.UPSTASH_REDIS_REST_TOKEN ||
      ''
    ).trim();

    const redisRequiredFlag =
      (this.configService.get<string>('REDIS_REQUIRED', '') || process.env.REDIS_REQUIRED || '') ===
      'true';
    const failClosedFlag =
      (this.configService.get<string>('RATE_LIMIT_FAIL_CLOSED', '') ||
        process.env.RATE_LIMIT_FAIL_CLOSED ||
        '') === 'true';

    const hasPartialConfig = Boolean(restUrl) !== Boolean(restToken);
    if (hasPartialConfig) {
      return { status: 'down', required: redisRequiredFlag || isProduction };
    }

    if (!restUrl || !restToken) {
      if (redisRequiredFlag) {
        return { status: 'down', required: true };
      }
      return { status: 'skipped_unconfigured', required: false };
    }

    const required = redisRequiredFlag || failClosedFlag || isProduction;
    const timeoutMs = this.parseTimeoutMs('HEALTH_REDIS_TIMEOUT_MS', DEFAULT_REDIS_TIMEOUT_MS);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const startedAt = Date.now();

    try {
      const response = await fetch(`${restUrl.replace(/\/+$/, '')}/ping`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${restToken}`,
        },
        signal: controller.signal,
      });

      const latencyMs = Date.now() - startedAt;
      if (!response.ok) {
        return {
          status: required ? 'down' : 'degraded',
          required,
          latencyMs,
        };
      }

      return {
        status: 'ok',
        required,
        latencyMs,
      };
    } catch (err: unknown) {
      const latencyMs = Date.now() - startedAt;
      const isTimeout = err instanceof Error && err.name === 'AbortError';
      return {
        status: isTimeout ? 'timeout' : required ? 'down' : 'degraded',
        required,
        latencyMs,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  private parseTimeoutMs(key: string, fallback: number): number {
    const raw = this.configService.get<string>(key, '') || process.env[key] || '';
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed) || parsed < 100 || parsed > 15000) {
      return fallback;
    }
    return parsed;
  }
}
