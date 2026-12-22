import { Inject, Injectable, Logger, Optional } from '@nestjs/common';

export interface CodeSandboxRequest {
  lessonId: string;
  userId: string;
  language: 'javascript' | 'typescript' | 'python';
  code: string;
  timeoutMs?: number;
}

export interface CodeSandboxResult {
  status: 'PASSED' | 'FAILED' | 'TIMEOUT' | 'SANDBOX_UNAVAILABLE';
  passed: boolean;
  stdout: string;
  stderr: string;
  durationMs: number;
  isolatedRunner: boolean;
}

export interface CodeExecutionSandboxProvider {
  readonly providerName: string;
  execute(request: CodeSandboxRequest): Promise<CodeSandboxResult>;
}

const MAX_TIMEOUT_MS = 5000;
const MAX_OUTPUT_BYTES = 16384;

function truncateOutput(raw: string): string {
  if (raw.length <= MAX_OUTPUT_BYTES) return raw;
  return `${raw.slice(0, MAX_OUTPUT_BYTES)}\n...[truncated]`;
}

/**
 * Isolated HTTP sandbox runner adapter. Never executes user code in-process.
 */
export class HttpCodeSandboxAdapter implements CodeExecutionSandboxProvider {
  readonly providerName = 'HTTP_ISOLATED_SANDBOX';
  private readonly logger = new Logger(HttpCodeSandboxAdapter.name);

  constructor(
    private readonly endpointUrl: string,
    private readonly bearerToken?: string
  ) {}

  async execute(request: CodeSandboxRequest): Promise<CodeSandboxResult> {
    const safeTimeout = Math.max(500, Math.min(request.timeoutMs ?? MAX_TIMEOUT_MS, MAX_TIMEOUT_MS));
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), safeTimeout);
    const started = Date.now();

    try {
      const res = await fetch(`${this.endpointUrl.replace(/\/+$/, '')}/execute`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(this.bearerToken ? { authorization: `Bearer ${this.bearerToken}` } : {}),
        },
        body: JSON.stringify({
          lessonId: request.lessonId,
          language: request.language,
          code: request.code,
          limits: {
            timeoutMs: safeTimeout,
            maxMemoryMb: 128,
            maxOutputBytes: MAX_OUTPUT_BYTES,
          },
        }),
        signal: controller.signal,
      });

      const durationMs = Date.now() - started;
      if (!res.ok) {
        return {
          status: 'SANDBOX_UNAVAILABLE',
          passed: false,
          stdout: '',
          stderr: `Isolated sandbox returned HTTP ${res.status}.`,
          durationMs,
          isolatedRunner: true,
        };
      }

      const data = (await res.json()) as Partial<CodeSandboxResult>;
      return {
        status: data.status === 'PASSED' || data.status === 'FAILED' || data.status === 'TIMEOUT'
          ? data.status
          : 'FAILED',
        passed: data.passed === true,
        stdout: truncateOutput(String(data.stdout ?? '')),
        stderr: truncateOutput(String(data.stderr ?? '')),
        durationMs: Number.isFinite(data.durationMs) ? Number(data.durationMs) : durationMs,
        isolatedRunner: true,
      };
    } catch (err: any) {
      const durationMs = Date.now() - started;
      const isAbort = err?.name === 'AbortError';
      this.logger.warn(`Code sandbox call failed (${isAbort ? 'timeout' : 'network'}): ${err?.message || 'unknown'}`);
      return {
        status: isAbort ? 'TIMEOUT' : 'SANDBOX_UNAVAILABLE',
        passed: false,
        stdout: '',
        stderr: isAbort
          ? `Execution timed out after ${safeTimeout}ms.`
          : 'Isolated code execution sandbox is currently unreachable.',
        durationMs,
        isolatedRunner: true,
      };
    } finally {
      clearTimeout(timer);
    }
  }
}

/**
 * Fail-closed adapter used when no isolated sandbox runner is provisioned.
 * Strictly refuses to execute untrusted code inside the NestJS API process.
 */
export class UnavailableCodeSandboxAdapter implements CodeExecutionSandboxProvider {
  readonly providerName = 'UNAVAILABLE_FAIL_CLOSED';

  async execute(): Promise<CodeSandboxResult> {
    return {
      status: 'SANDBOX_UNAVAILABLE',
      passed: false,
      stdout: '',
      stderr:
        'Isolated code execution sandbox is not provisioned in this environment. In-process execution is disabled for security.',
      durationMs: 0,
      isolatedRunner: false,
    };
  }
}

export function createCodeSandboxProvider(
  env: Record<string, string | undefined> = process.env
): CodeExecutionSandboxProvider {
  const url = env.CODE_SANDBOX_URL?.trim();
  const token = env.CODE_SANDBOX_TOKEN?.trim();
  const sandboxRequired = env.CODE_SANDBOX_REQUIRED === 'true';

  if (url && url.startsWith('https://') && !/placeholder|sanitized/i.test(url)) {
    return new HttpCodeSandboxAdapter(url, token);
  }
  if (sandboxRequired) {
    throw new Error(
      'FATAL CONFIGURATION ERROR: CODE_SANDBOX_REQUIRED=true requires a valid HTTPS CODE_SANDBOX_URL.'
    );
  }
  return new UnavailableCodeSandboxAdapter();
}

@Injectable()
export class CodeSandboxService {
  private readonly provider: CodeExecutionSandboxProvider;

  constructor(@Optional() @Inject('CODE_SANDBOX_PROVIDER') provider?: CodeExecutionSandboxProvider) {
    this.provider = provider || createCodeSandboxProvider();
  }

  evaluate(request: CodeSandboxRequest): Promise<CodeSandboxResult> {
    return this.provider.execute(request);
  }

  healthCheck(): { configured: boolean; provider: string } {
    return {
      configured: this.provider.providerName === 'HTTP_ISOLATED_SANDBOX',
      provider: this.provider.providerName,
    };
  }
}
