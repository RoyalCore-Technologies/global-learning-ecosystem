export interface TelemetryEvent {
  message: string;
  level: 'info' | 'warning' | 'error' | 'fatal';
  environment: string;
  tags?: Record<string, string>;
  extra?: Record<string, unknown>;
}

const SENSITIVE_KEY_PATTERN =
  /^(authorization|cookie|set-cookie|password|password_hash|token|token_hash|access_token|refresh_token|secret|api_key|guardian_email|birth_year_month|email)$/i;

const SECRET_VALUE_PATTERNS = [
  /sk_(live|test)_[A-Za-z0-9]+/g,
  /re_[A-Za-z0-9_]+/g,
  /AIza[A-Za-z0-9_-]+/g,
  /whsec_[A-Za-z0-9]+/g,
  /Bearer\s+[A-Za-z0-9._-]+/gi,
];

function redactString(value: string): string {
  let out = value;
  for (const pattern of SECRET_VALUE_PATTERNS) {
    out = out.replace(pattern, '[REDACTED_SECRET]');
  }
  return out;
}

/**
 * Recursively scrubs PII, auth headers, guardian emails, and API tokens
 * before any telemetry event leaves the process.
 */
export function scrubTelemetryPayload<T>(input: T): T {
  if (typeof input === 'string') {
    return redactString(input) as unknown as T;
  }
  if (Array.isArray(input)) {
    return input.map((item) => scrubTelemetryPayload(item)) as unknown as T;
  }
  if (input && typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        out[key] = '[REDACTED]';
      } else {
        out[key] = scrubTelemetryPayload(val);
      }
    }
    return out as T;
  }
  return input;
}

export class SentryTelemetryAdapter {
  public readonly enabled: boolean;
  private readonly storeUrl: string | null = null;
  private readonly publicKey: string | null = null;

  constructor(
    dsn?: string,
    public readonly environment: string = process.env.NODE_ENV || 'development'
  ) {
    const trimmed = dsn?.trim();
    if (
      trimmed &&
      !trimmed.includes('sanitized') &&
      !trimmed.includes('o000000') &&
      trimmed.startsWith('https://')
    ) {
      try {
        const parsed = new URL(trimmed);
        const projectId = parsed.pathname.replace(/^\//, '');
        if (parsed.username && projectId) {
          this.publicKey = parsed.username;
          this.storeUrl = `${parsed.protocol}//${parsed.host}/api/${projectId}/store/`;
        }
      } catch {
        this.storeUrl = null;
      }
    }
    this.enabled = Boolean(this.storeUrl && this.publicKey);
  }

  async captureEvent(event: TelemetryEvent): Promise<{ dispatched: boolean; scrubbedEvent: TelemetryEvent }> {
    const scrubbedEvent = scrubTelemetryPayload({
      ...event,
      environment: event.environment || this.environment,
    });

    if (!this.enabled || !this.storeUrl || !this.publicKey) {
      return { dispatched: false, scrubbedEvent };
    }

    try {
      const res = await fetch(this.storeUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Sentry-Auth': `Sentry sentry_version=7, sentry_key=${this.publicKey}`,
        },
        body: JSON.stringify({
          event_id: crypto.randomUUID().replace(/-/g, ''),
          timestamp: new Date().toISOString(),
          message: scrubbedEvent.message,
          level: scrubbedEvent.level,
          environment: scrubbedEvent.environment,
          tags: scrubbedEvent.tags,
          extra: scrubbedEvent.extra,
          platform: 'node',
        }),
      });
      return { dispatched: res.ok, scrubbedEvent };
    } catch {
      return { dispatched: false, scrubbedEvent };
    }
  }
}

export function createTelemetryAdapter(
  env: Record<string, string | undefined> = process.env
): SentryTelemetryAdapter {
  return new SentryTelemetryAdapter(
    env.SENTRY_DSN || env.NEXT_PUBLIC_SENTRY_DSN,
    env.SENTRY_ENVIRONMENT || env.NODE_ENV || 'development'
  );
}
