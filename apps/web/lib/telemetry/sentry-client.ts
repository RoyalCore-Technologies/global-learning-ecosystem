const SECRET_TOKEN_RE = /\b(sk_live_|sk_test_|rk_live_|whsec_|re_|Bearer\s+)[A-Za-z0-9._-]+/gi;
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

export function scrubClientTelemetryMessage(raw: string): string {
  return raw
    .replace(SECRET_TOKEN_RE, '[REDACTED_SECRET]')
    .replace(EMAIL_RE, '[REDACTED_EMAIL]');
}

/**
 * Non-blocking browser telemetry helper backed by NEXT_PUBLIC_SENTRY_DSN.
 * Safely no-ops when DSN is unset or sanitized.
 */
export async function reportClientError(error: { message?: string; digest?: string }): Promise<boolean> {
  const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN?.trim();
  if (!dsn || /sanitized|placeholder|0000000/i.test(dsn)) {
    return false;
  }

  try {
    const parsed = new URL(dsn);
    const projectId = parsed.pathname.replace(/^\/+/, '');
    const publicKey = parsed.username;
    if (!projectId || !publicKey) return false;

    const endpoint = `${parsed.protocol}//${parsed.host}/api/${projectId}/store/`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Sentry-Auth': `Sentry sentry_version=7, sentry_key=${publicKey}`,
      },
      body: JSON.stringify({
        event_id: typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID().replace(/-/g, '')
          : undefined,
        timestamp: new Date().toISOString(),
        level: 'error',
        environment: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT || process.env.NODE_ENV || 'production',
        message: scrubClientTelemetryMessage(error.message || 'Client rendering error'),
        extra: error.digest ? { digest: error.digest } : {},
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
