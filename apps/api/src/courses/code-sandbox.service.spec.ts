import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  CodeSandboxService,
  createCodeSandboxProvider,
  HttpCodeSandboxAdapter,
  UnavailableCodeSandboxAdapter,
} from './code-sandbox.service.js';

describe('CodeSandboxService Isolation & Fail-Closed Boundary', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('defaults to fail-closed UnavailableCodeSandboxAdapter when CODE_SANDBOX_URL is unset or insecure', async () => {
    const provider1 = createCodeSandboxProvider({});
    expect(provider1).toBeInstanceOf(UnavailableCodeSandboxAdapter);

    const provider2 = createCodeSandboxProvider({ CODE_SANDBOX_URL: 'http://insecure.local' });
    expect(provider2).toBeInstanceOf(UnavailableCodeSandboxAdapter);

    const service = new CodeSandboxService(provider1);
    const res = await service.evaluate({
      lessonId: 'lesson-1',
      userId: 'user-1',
      language: 'javascript',
      code: 'process.exit(1)',
    });

    expect(res.status).toBe('SANDBOX_UNAVAILABLE');
    expect(res.passed).toBe(false);
    expect(res.isolatedRunner).toBe(false);
    expect(res.stderr).toMatch(/not provisioned/i);
  });

  it('reports healthCheck status and fails closed when CODE_SANDBOX_REQUIRED=true', () => {
    const service = new CodeSandboxService(new UnavailableCodeSandboxAdapter());
    expect(service.healthCheck()).toEqual({
      configured: false,
      provider: 'UNAVAILABLE_FAIL_CLOSED',
    });

    expect(() =>
      createCodeSandboxProvider({ CODE_SANDBOX_REQUIRED: 'true', CODE_SANDBOX_URL: '' })
    ).toThrow(/CODE_SANDBOX_REQUIRED=true/);
  });

  it('enforces limits, bearer token, and output truncation in HttpCodeSandboxAdapter', async () => {
    const hugeStdout = 'x'.repeat(20000);
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        status: 'PASSED',
        passed: true,
        stdout: hugeStdout,
        stderr: '',
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const provider = createCodeSandboxProvider({
      CODE_SANDBOX_URL: 'https://sandbox.learnova.internal/',
      CODE_SANDBOX_TOKEN: 'sandbox-token-123',
    });
    expect(provider).toBeInstanceOf(HttpCodeSandboxAdapter);

    const service = new CodeSandboxService(provider);
    expect(service.healthCheck()).toEqual({
      configured: true,
      provider: 'HTTP_ISOLATED_SANDBOX',
    });

    const result = await service.evaluate({
      lessonId: 'lesson-42',
      userId: 'user-7',
      language: 'python',
      code: 'print("ok")',
      timeoutMs: 99999,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(calledUrl).toBe('https://sandbox.learnova.internal/execute');
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer sandbox-token-123');
    const body = JSON.parse(String(init.body));
    expect(body.limits).toEqual({
      timeoutMs: 5000,
      maxMemoryMb: 128,
      maxOutputBytes: 16384,
    });

    expect(result.status).toBe('PASSED');
    expect(result.passed).toBe(true);
    expect(result.isolatedRunner).toBe(true);
    expect(result.stdout).toContain('...[truncated]');
    expect(result.stdout.length).toBeLessThan(hugeStdout.length);
  });

  it('returns SANDBOX_UNAVAILABLE on non-2xx HTTP and TIMEOUT on AbortError', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, status: 503 })
    );
    const adapter = new HttpCodeSandboxAdapter('https://sandbox.learnova.internal');
    const unavailable = await adapter.execute({
      lessonId: 'lesson-1',
      userId: 'user-1',
      language: 'javascript',
      code: '1+1',
    });
    expect(unavailable.status).toBe('SANDBOX_UNAVAILABLE');
    expect(unavailable.passed).toBe(false);
    expect(unavailable.stderr).toContain('HTTP 503');

    const abortErr = new Error('aborted');
    abortErr.name = 'AbortError';
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(abortErr));
    const timedOut = await adapter.execute({
      lessonId: 'lesson-1',
      userId: 'user-1',
      language: 'javascript',
      code: 'while(true){}',
    });
    expect(timedOut.status).toBe('TIMEOUT');
    expect(timedOut.passed).toBe(false);
  });
});
