import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET, POST } from './route';
import { _resetExportRateLimits, _simulateRateLimiterFailure } from './rate-limiter';

const mockGetSupabaseServerClient = vi.fn();
vi.mock('../../../../lib/supabase/server', () => ({
  getSupabaseServerClient: () => mockGetSupabaseServerClient(),
}));

describe('Workstream E: Academic Data Portability (/api/user/export)', () => {
  beforeEach(() => {
    _resetExportRateLimits();
  });

  it('rejects unauthenticated requests with HTTP 401 and error message', async () => {
    const req = new NextRequest('http://localhost:3000/api/user/export', {
      method: 'GET',
    });
    delete process.env.NEXT_PUBLIC_DEMO_MODE;
    delete process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE;
    const res = await GET(req);
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe('UNAUTHORIZED');
  });

  it('H3 Isolation: blocks ?demo=true bypass when NEXT_PUBLIC_ENABLE_DEMO_MODE is false (staging/prod)', async () => {
    const prev = process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE;
    process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE = 'false';
    try {
      const req = new NextRequest('http://localhost:3000/api/user/export?demo=true', {
        method: 'GET',
      });
      const res = await GET(req);
      expect(res.status).toBe(401);
      const body = await res.json();
      expect(body.error).toBe('UNAUTHORIZED');
    } finally {
      if (prev === undefined) {
        delete process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE;
      } else {
        process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE = prev;
      }
    }
  });

  it('generates compliant data export payload in demo/authenticated mode with rate limit headers', async () => {
    const req = new NextRequest('http://localhost:3000/api/user/export?demo=true', {
      method: 'GET',
    });
    const res = await GET(req);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('application/json');
    expect(res.headers.get('content-disposition')).toContain('attachment; filename="learnova-academic-export-');
    expect(res.headers.get('x-ratelimit-limit')).toBe('5');
    expect(Number(res.headers.get('x-ratelimit-remaining'))).toBeLessThanOrEqual(4);

    const data = await res.json();
    // 1. Check metadata
    expect(data.export_metadata).toBeDefined();
    expect(data.export_metadata.format_version).toBe('1.0.0');
    expect(data.export_metadata.checksum_sha256).toBeDefined();
    expect(data.export_metadata.legal_basis).toContain('DPDP Act');

    // 2. Check profile
    expect(data.profile).toBeDefined();
    expect(data.profile.username).toBe('aarav_sharma');
    expect(data.profile.role).toBe('STUDENT');

    // 3. Check learning records
    expect(data.learning_records).toBeDefined();
    expect(data.learning_records.enrollments.length).toBeGreaterThan(0);
    expect(data.learning_records.adaptive_mastery_concepts.length).toBeGreaterThan(0);

    // 4. Check social contributions
    expect(data.social_contributions).toBeDefined();
    expect(Array.isArray(data.social_contributions.community_memberships)).toBe(true);

    // 5. Check security boundaries & strict exclusions
    expect(data.security_and_privacy_boundaries).toBeDefined();
    const exclusions = data.security_and_privacy_boundaries.excluded_sensitive_categories;
    expect(exclusions).toContain('passwords_and_cryptographic_hashes');
    expect(exclusions).toContain('session_refresh_tokens_and_jwt_signatures');
    expect(exclusions).toContain('parental_guardian_consent_secret_tokens');

    // Verify zero secret fields leaked
    expect(data.profile.password).toBeUndefined();
    expect(data.profile.password_hash).toBeUndefined();
    expect(data.profile.token).toBeUndefined();
  });

  it('supports POST requests identically to GET for form downloads', async () => {
    const req = new NextRequest('http://localhost:3000/api/user/export?demo=true', {
      method: 'POST',
    });
    const res = await POST(req);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.export_metadata.user_id).toBe('demo-student-aarav-sharma');
  });

  it('enforces rate limiting when request limit is exceeded', async () => {
    // Make 5 successful requests
    for (let i = 0; i < 5; i++) {
      const req = new NextRequest('http://localhost:3000/api/user/export?demo=true', {
        method: 'GET',
      });
      const res = await GET(req);
      expect(res.status).toBe(200);
    }

    // The 6th request must trigger HTTP 429
    const req6 = new NextRequest('http://localhost:3000/api/user/export?demo=true', {
      method: 'GET',
    });
    const res6 = await GET(req6);
    expect(res6.status).toBe(429);
    expect(res6.headers.get('retry-after')).toBeDefined();
    const body6 = await res6.json();
    expect(body6.error).toBe('TOO_MANY_REQUESTS');
    expect(body6.message).toContain('Too many data export requests');
  });

  describe('Distributed Rate Limiter Resilience & Fail-Closed Security Policy (Phase H.0)', () => {
    it('implements strict fail-closed behavior (HTTP 503) when distributed rate limiter is unavailable', async () => {
      // Simulate distributed backend failure under fail-closed policy
      _simulateRateLimiterFailure(true, 'fail-closed');

      const req = new NextRequest('http://localhost:3000/api/user/export?demo=true', {
        method: 'GET',
      });
      const res = await GET(req);

      expect(res.status).toBe(503);
      expect(res.headers.get('retry-after')).toBe('60');
      expect(res.headers.get('x-ratelimit-remaining')).toBe('0');

      const body = await res.json();
      expect(body.error).toBe('RATE_LIMITER_UNAVAILABLE');
      expect(body.message).toContain('fail-closed security policy');
    });

    it('recovers immediately once rate limiter backend connectivity is restored', async () => {
      // 1. Simulate failure
      _simulateRateLimiterFailure(true, 'fail-closed');
      const reqFailed = new NextRequest('http://localhost:3000/api/user/export?demo=true', {
        method: 'GET',
      });
      const resFailed = await GET(reqFailed);
      expect(resFailed.status).toBe(503);

      // 2. Restore backend connectivity
      _simulateRateLimiterFailure(false);
      const reqRestored = new NextRequest('http://localhost:3000/api/user/export?demo=true', {
        method: 'GET',
      });
      const resRestored = await GET(reqRestored);
      expect(resRestored.status).toBe(200);
      const data = await resRestored.json();
      expect(data.export_metadata.format_version).toBe('1.0.0');
    });

    it('handles concurrent bursts within quota safely without race condition failures', async () => {
      const requests = Array.from({ length: 5 }, () =>
        GET(new NextRequest('http://localhost:3000/api/user/export?demo=true', { method: 'GET' }))
      );

      const responses = await Promise.all(requests);
      for (const res of responses) {
        expect(res.status).toBe(200);
      }

      // Next call after burst must be throttled with HTTP 429
      const overflow = await GET(
        new NextRequest('http://localhost:3000/api/user/export?demo=true', { method: 'GET' })
      );
      expect(overflow.status).toBe(429);
    });

    it('allows cache reset via _resetExportRateLimits()', async () => {
      // Exhaust quota
      for (let i = 0; i < 5; i++) {
        await GET(new NextRequest('http://localhost:3000/api/user/export?demo=true', { method: 'GET' }));
      }
      const throttled = await GET(
        new NextRequest('http://localhost:3000/api/user/export?demo=true', { method: 'GET' })
      );
      expect(throttled.status).toBe(429);

      // Reset
      _resetExportRateLimits();

      // Should now succeed
      const afterReset = await GET(
        new NextRequest('http://localhost:3000/api/user/export?demo=true', { method: 'GET' })
      );
      expect(afterReset.status).toBe(200);
    });

    it('uses atomic Upstash Redis REST /eval script when configured and enforces distributed 429', async () => {
      process.env.UPSTASH_REDIS_REST_URL = 'https://mock-redis.upstash.io';
      process.env.UPSTASH_REDIS_REST_TOKEN = 'mock-token';
      let callCount = 0;
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
        if (String(url).includes('/eval')) {
          callCount += 1;
          return new Response(JSON.stringify({ result: [callCount <= 1 ? 2 : 6, 3500] }), {
            status: 200,
          });
        }
        return new Response(JSON.stringify({ error: 'unexpected endpoint' }), { status: 404 });
      });

      try {
        const okRes = await GET(
          new NextRequest('http://localhost:3000/api/user/export?demo=true', { method: 'GET' })
        );
        expect(okRes.status).toBe(200);
        expect(okRes.headers.get('x-ratelimit-remaining')).toBe('3');

        const blockedRes = await GET(
          new NextRequest('http://localhost:3000/api/user/export?demo=true', { method: 'GET' })
        );
        expect(blockedRes.status).toBe(429);
        expect(fetchSpy).toHaveBeenCalledTimes(2);
      } finally {
        delete process.env.UPSTASH_REDIS_REST_URL;
        delete process.env.UPSTASH_REDIS_REST_TOKEN;
        fetchSpy.mockRestore();
      }
    });

    it('fails closed (HTTP 503) on malformed Upstash response or timeout under RATE_LIMIT_FAIL_CLOSED=true', async () => {
      process.env.UPSTASH_REDIS_REST_URL = 'https://mock-redis.upstash.io';
      process.env.UPSTASH_REDIS_REST_TOKEN = 'mock-token';
      process.env.RATE_LIMIT_FAIL_CLOSED = 'true';
      const fetchSpy = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(new Response(JSON.stringify({ result: 'malformed' }), { status: 200 }))
        .mockRejectedValueOnce(Object.assign(new Error('Aborted'), { name: 'AbortError' }));

      try {
        const malformedRes = await GET(
          new NextRequest('http://localhost:3000/api/user/export?demo=true', { method: 'GET' })
        );
        expect(malformedRes.status).toBe(503);

        const timeoutRes = await GET(
          new NextRequest('http://localhost:3000/api/user/export?demo=true', { method: 'GET' })
        );
        expect(timeoutRes.status).toBe(503);
      } finally {
        delete process.env.UPSTASH_REDIS_REST_URL;
        delete process.env.UPSTASH_REDIS_REST_TOKEN;
        delete process.env.RATE_LIMIT_FAIL_CLOSED;
        fetchSpy.mockRestore();
      }
    });

    it('fails closed (HTTP 503) when Upstash Redis REST errors under RATE_LIMIT_FAIL_CLOSED=true', async () => {
      process.env.UPSTASH_REDIS_REST_URL = 'https://mock-redis.upstash.io';
      process.env.UPSTASH_REDIS_REST_TOKEN = 'mock-token';
      process.env.RATE_LIMIT_FAIL_CLOSED = 'true';
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('ECONNREFUSED'));

      try {
        const res = await GET(
          new NextRequest('http://localhost:3000/api/user/export?demo=true', { method: 'GET' })
        );
        expect(res.status).toBe(503);
        const body = await res.json();
        expect(body.error).toBe('RATE_LIMITER_UNAVAILABLE');
      } finally {
        delete process.env.UPSTASH_REDIS_REST_URL;
        delete process.env.UPSTASH_REDIS_REST_TOKEN;
        delete process.env.RATE_LIMIT_FAIL_CLOSED;
        fetchSpy.mockRestore();
      }
    });

    it('falls back to in-memory limiter when Upstash Redis REST errors and RATE_LIMIT_FAIL_CLOSED=false', async () => {
      process.env.UPSTASH_REDIS_REST_URL = 'https://mock-redis.upstash.io';
      process.env.UPSTASH_REDIS_REST_TOKEN = 'mock-token';
      process.env.RATE_LIMIT_FAIL_CLOSED = 'false';
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('Err', { status: 500 }));

      try {
        const res = await GET(
          new NextRequest('http://localhost:3000/api/user/export?demo=true', { method: 'GET' })
        );
        expect(res.status).toBe(200);
        expect(res.headers.get('x-ratelimit-remaining')).toBe('4');
      } finally {
        delete process.env.UPSTASH_REDIS_REST_URL;
        delete process.env.UPSTASH_REDIS_REST_TOKEN;
        delete process.env.RATE_LIMIT_FAIL_CLOSED;
        fetchSpy.mockRestore();
      }
    });
  });

  describe('BLK-04: Authenticated Non-Demo User Export & Cross-User Isolation', () => {
    const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const prevKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const prevDemoDisable = process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE;

    beforeEach(() => {
      process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://staging-project.supabase.co';
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'valid-staging-anon-key-12345';
      process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE = 'false';
      mockGetSupabaseServerClient.mockReset();
    });

    afterEach(() => {
      if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
      else process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
      if (prevKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = prevKey;
      if (prevDemoDisable === undefined) delete process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE;
      else process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE = prevDemoDisable;
    });

    it('returns HTTP 503 AUTH_UNCONFIGURED when Supabase is missing in non-demo mode', async () => {
      delete process.env.NEXT_PUBLIC_SUPABASE_URL;
      const req = new NextRequest('http://localhost:3000/api/user/export', {
        method: 'GET',
        headers: { authorization: 'Bearer valid-jwt-token' },
      });
      const res = await GET(req);
      expect(res.status).toBe(503);
      const body = await res.json();
      expect(body.error).toBe('AUTH_UNCONFIGURED');
    });

    it('rejects invalid Bearer JWT via Supabase getUser() with HTTP 401', async () => {
      mockGetSupabaseServerClient.mockResolvedValue({
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: { user: null },
            error: { message: 'Invalid JWT' },
          }),
        },
      });

      const req = new NextRequest('http://localhost:3000/api/user/export', {
        method: 'GET',
        headers: { authorization: 'Bearer forged-jwt-token' },
      });
      const res = await GET(req);
      expect(res.status).toBe(401);
      const body = await res.json();
      expect(body.error).toBe('UNAUTHORIZED');
    });

    it('exports authoritative user-scoped records and enforces cross-user isolation', async () => {
      const eqCalls: Array<[string, string, string]> = [];
      mockGetSupabaseServerClient.mockResolvedValue({
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: { user: { id: 'user-auth-111', email: 'real@learnova.edu' } },
            error: null,
          }),
        },
        from: vi.fn().mockImplementation((table: string) => ({
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockImplementation((col: string, val: string) => {
              eqCalls.push([table, col, val]);
              if (table === 'profiles') {
                return {
                  maybeSingle: vi.fn().mockResolvedValue({
                    data: {
                      id: 'user-auth-111',
                      username: 'real_scholar',
                      display_name: 'Real Scholar',
                      role: 'STUDENT',
                      skills: ['TypeScript'],
                      preferred_language: 'en',
                      created_at: '2026-06-01T00:00:00Z',
                    },
                    error: null,
                  }),
                };
              }
              if (table === 'course_enrollments') {
                return Promise.resolve({
                  data: [{ course_id: 'course-real-1', enrolled_at: '2026-06-02T00:00:00Z', progress_percentage: 100 }],
                  error: null,
                });
              }
              return Promise.resolve({ data: [], error: null });
            }),
          }),
        })),
      });

      const req = new NextRequest('http://localhost:3000/api/user/export', {
        method: 'GET',
        headers: { authorization: 'Bearer real-jwt-token' },
      });
      const res = await GET(req);
      expect(res.status).toBe(200);
      const data = await res.json();

      expect(data.export_metadata.user_id).toBe('user-auth-111');
      expect(data.profile.username).toBe('real_scholar');
      expect(data.profile.email).toBe('real@learnova.edu');
      expect(data.learning_records.enrollments).toHaveLength(1);
      expect(data.learning_records.enrollments[0].course_id).toBe('course-real-1');
      expect(data.social_contributions.authored_posts).toEqual([]);
      expect(data.social_contributions.community_memberships).toEqual([]);

      // Verify strict cross-user isolation on every query
      expect(eqCalls).toEqual([
        ['profiles', 'id', 'user-auth-111'],
        ['course_enrollments', 'user_id', 'user-auth-111'],
        ['posts', 'author_id', 'user-auth-111'],
        ['community_members', 'user_id', 'user-auth-111'],
      ]);
    });

    it('returns HTTP 500 EXPORT_QUERY_FAILED on database error rather than fabricated export', async () => {
      mockGetSupabaseServerClient.mockResolvedValue({
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: { user: { id: 'user-auth-222', email: 'err@learnova.edu' } },
            error: null,
          }),
        },
        from: vi.fn().mockImplementation((table: string) => ({
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockImplementation(() => {
              if (table === 'profiles') {
                return {
                  maybeSingle: vi.fn().mockResolvedValue({ data: null, error: { message: 'DB timeout' } }),
                };
              }
              return Promise.resolve({ data: [], error: null });
            }),
          }),
        })),
      });

      const req = new NextRequest('http://localhost:3000/api/user/export', {
        method: 'GET',
        headers: { authorization: 'Bearer real-jwt-token' },
      });
      const res = await GET(req);
      expect(res.status).toBe(500);
      const body = await res.json();
      expect(body.error).toBe('EXPORT_QUERY_FAILED');
    });

    it('rejects x-bypass-export-ratelimit header outside test mode (NODE_ENV=production)', async () => {
      const prevNodeEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';
      process.env.RATE_LIMIT_FAIL_CLOSED = 'false';
      mockGetSupabaseServerClient.mockResolvedValue({
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: { user: { id: 'user-bypass-test', email: 'b@learnova.edu' } },
            error: null,
          }),
        },
        from: vi.fn().mockImplementation((table: string) => ({
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockImplementation(() =>
              table === 'profiles'
                ? { maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }) }
                : Promise.resolve({ data: [], error: null })
            ),
          }),
        })),
      });

      try {
        for (let i = 0; i < 5; i++) {
          const ok = await GET(
            new NextRequest('http://localhost:3000/api/user/export', {
              method: 'GET',
              headers: {
                authorization: 'Bearer real-jwt-token',
                'x-bypass-export-ratelimit': 'true',
              },
            })
          );
          expect(ok.status).toBe(200);
        }

        const blocked = await GET(
          new NextRequest('http://localhost:3000/api/user/export', {
            method: 'GET',
            headers: {
              authorization: 'Bearer real-jwt-token',
              'x-bypass-export-ratelimit': 'true',
            },
          })
        );
        expect(blocked.status).toBe(429);
      } finally {
        process.env.NODE_ENV = prevNodeEnv;
        delete process.env.RATE_LIMIT_FAIL_CLOSED;
      }
    });
  });
});
