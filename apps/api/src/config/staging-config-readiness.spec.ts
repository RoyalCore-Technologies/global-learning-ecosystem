import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  validatePaymentEnvironment,
  validateProductionEnvironment,
  validateRedisEnvironment,
} from './env-validation.js';
import { createCodeSandboxProvider } from '../courses/code-sandbox.service.js';

describe('Phase 8 Staging Configuration Readiness & Fail-Closed Guards', () => {
  const templatePath = resolve(process.cwd(), '../../.env.staging.template');
  const templateRaw = readFileSync(templatePath, 'utf8');
  const templateEntries = Object.fromEntries(
    templateRaw
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('#') && line.includes('='))
      .map((line) => {
        const idx = line.indexOf('=');
        return [line.slice(0, idx).trim(), line.slice(idx + 1).trim()];
      })
  );

  it('includes all required staging keys in .env.staging.template without exposing server-only secrets via NEXT_PUBLIC_*', () => {
    const requiredKeys = [
      'SUPABASE_URL',
      'NEXT_PUBLIC_SUPABASE_URL',
      'NEXT_PUBLIC_SUPABASE_ANON_KEY',
      'SUPABASE_SERVICE_ROLE_KEY',
      'SUPABASE_JWT_SECRET',
      'NEXT_PUBLIC_ENABLE_DEMO_MODE',
      'CSP_MODE',
      'CODE_SANDBOX_URL',
      'CODE_SANDBOX_TOKEN',
      'CODE_SANDBOX_REQUIRED',
      'UPSTASH_REDIS_REST_URL',
      'UPSTASH_REDIS_REST_TOKEN',
      'REDIS_REQUIRED',
      'RATE_LIMIT_FAIL_CLOSED',
      'ENABLE_WEBHOOK_WORKER',
      'ENABLE_BACKGROUND_QUEUES',
      'PAYMENT_MODE',
    ];

    for (const key of requiredKeys) {
      expect(templateEntries).toHaveProperty(key);
    }

    expect(templateEntries.NEXT_PUBLIC_ENABLE_DEMO_MODE).toBe('false');
    expect(templateEntries.CSP_MODE).toBe('report-only');
    expect(templateEntries.PAYMENT_MODE).toBe('sandbox');

    const publicKeys = Object.keys(templateEntries).filter((k) => k.startsWith('NEXT_PUBLIC_'));
    for (const pubKey of publicKeys) {
      expect(pubKey).not.toMatch(/SERVICE_ROLE|JWT_SECRET|WEBHOOK_SECRET|SECRET_KEY|RESEND_API_KEY|SANDBOX_TOKEN|SCANNER_TOKEN/i);
    }
  });

  it('fails closed on missing or non-HTTPS SUPABASE_URL in production', () => {
    const origNodeEnv = process.env.NODE_ENV;
    const origUrl = process.env.SUPABASE_URL;
    const origPubUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

    try {
      process.env.NODE_ENV = 'production';
      delete process.env.SUPABASE_URL;
      delete process.env.NEXT_PUBLIC_SUPABASE_URL;
      expect(() => validateProductionEnvironment()).toThrow(/SUPABASE_URL/i);

      process.env.SUPABASE_URL = 'http://staging-project-id.supabase.co';
      expect(() => validateProductionEnvironment()).toThrow(/HTTPS/i);

      process.env.SUPABASE_URL = 'https://staging-project-id.supabase.co';
      expect(() => validateProductionEnvironment()).not.toThrow();
    } finally {
      process.env.NODE_ENV = origNodeEnv;
      if (origUrl === undefined) delete process.env.SUPABASE_URL;
      else process.env.SUPABASE_URL = origUrl;
      if (origPubUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
      else process.env.NEXT_PUBLIC_SUPABASE_URL = origPubUrl;
    }
  });

  it('rejects PAYMENT_MODE=mock in production and enforces HTTPS Code Lab & Redis configs when required', () => {
    expect(() =>
      validatePaymentEnvironment({
        NODE_ENV: 'production',
        PAYMENT_MODE: 'mock',
        ACTIVE_PAYMENT_PROVIDERS: 'STRIPE',
      })
    ).toThrow(/PAYMENT_MODE=mock/i);

    expect(() =>
      createCodeSandboxProvider({
        CODE_SANDBOX_REQUIRED: 'true',
        CODE_SANDBOX_URL: 'http://sandbox-staging.learnova.internal',
      })
    ).toThrow(/CODE_SANDBOX_REQUIRED=true/i);

    expect(() =>
      validateRedisEnvironment({
        NODE_ENV: 'production',
        REDIS_REQUIRED: 'true',
        UPSTASH_REDIS_REST_URL: 'http://staging-redis.upstash.io',
        UPSTASH_REDIS_REST_TOKEN: 'valid-looking-token-1234',
      })
    ).toThrow(/HTTPS/i);
  });
});
