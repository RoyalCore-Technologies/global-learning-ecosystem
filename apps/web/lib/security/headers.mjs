const PLACEHOLDER_RE = /placeholder|sanitized|your[-_]/i;

function parseSafeOrigin(rawUrl) {
  if (!rawUrl || PLACEHOLDER_RE.test(rawUrl)) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

function isLocalhostUrl(rawUrl) {
  if (!rawUrl) return false;
  try {
    const host = new URL(rawUrl).hostname;
    return host === 'localhost' || host === '127.0.0.1';
  } catch {
    return false;
  }
}

/**
 * Builds restrictive Next.js `images.remotePatterns` from configured infrastructure URLs.
 * Avoids broad wildcard host permissions while supporting Supabase storage & media CDN hosts.
 */
export function buildRemoteImagePatterns(env = process.env) {
  const patterns = [];
  const isProduction = env.NODE_ENV === 'production';

  const supabaseOrigin = parseSafeOrigin(
    env.NEXT_PUBLIC_SUPABASE_URL || env.SUPABASE_URL
  );
  if (supabaseOrigin) {
    const u = new URL(supabaseOrigin);
    patterns.push({
      protocol: u.protocol.replace(':', ''),
      hostname: u.hostname,
      pathname: '/storage/v1/object/public/**',
    });
    patterns.push({
      protocol: u.protocol.replace(':', ''),
      hostname: u.hostname,
      pathname: '/storage/v1/object/sign/**',
    });
  }

  const mediaCdnOrigin = parseSafeOrigin(
    env.NEXT_PUBLIC_MEDIA_CDN_URL || env.STORAGE_PUBLIC_URL
  );
  if (mediaCdnOrigin) {
    const u = new URL(mediaCdnOrigin);
    if (u.protocol === 'https:' || !isProduction) {
      patterns.push({
        protocol: u.protocol.replace(':', ''),
        hostname: u.hostname,
        pathname: '/**',
      });
    }
  }

  if (!isProduction) {
    patterns.push({
      protocol: 'http',
      hostname: 'localhost',
      pathname: '/**',
    });
  }

  return patterns;
}

/**
 * Builds a Content-Security-Policy string compatible with Next.js 15 App Router,
 * Supabase SSR auth, and configured API origins.
 */
export function buildContentSecurityPolicy(env = process.env) {
  const isProduction = env.NODE_ENV === 'production';
  const cspMode = env.CSP_MODE === 'enforce' ? 'enforce' : 'report-only';

  const supabaseOrigin = parseSafeOrigin(
    env.NEXT_PUBLIC_SUPABASE_URL || env.SUPABASE_URL
  );
  const apiOrigin =
    parseSafeOrigin(env.NEXT_PUBLIC_API_URL) ||
    (!isProduction ? 'http://localhost:4000' : null);
  const mediaCdnOrigin = parseSafeOrigin(
    env.NEXT_PUBLIC_MEDIA_CDN_URL || env.STORAGE_PUBLIC_URL
  );
  const sentryOrigin = parseSafeOrigin(env.NEXT_PUBLIC_SENTRY_DSN);

  const scriptSrc = ["'self'", "'unsafe-inline'"];
  if (!isProduction) {
    scriptSrc.push("'unsafe-eval'");
  }

  const imgSrc = ["'self'", 'data:', 'blob:'];
  if (supabaseOrigin) imgSrc.push(supabaseOrigin);
  if (mediaCdnOrigin) imgSrc.push(mediaCdnOrigin);

  const connectSrc = ["'self'"];
  if (supabaseOrigin) {
    connectSrc.push(supabaseOrigin);
    connectSrc.push(supabaseOrigin.replace(/^http/, 'ws'));
  }
  if (apiOrigin) connectSrc.push(apiOrigin);
  if (mediaCdnOrigin) connectSrc.push(mediaCdnOrigin);
  if (sentryOrigin) connectSrc.push(sentryOrigin);

  const directives = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    `script-src ${scriptSrc.join(' ')}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src ${imgSrc.join(' ')}`,
    "font-src 'self' data:",
    `connect-src ${connectSrc.join(' ')}`,
  ];

  if (isProduction && cspMode === 'enforce') {
    directives.push('upgrade-insecure-requests');
  }

  return directives.join('; ');
}

/**
 * Returns HTTP security headers for Next.js routes.
 * CSP defaults to Report-Only so Next.js App Router hydration & 10-locale SSR remain safe
 * until domain-wide nonce/reporting validation completes (`CSP_MODE=enforce`).
 */
export function buildSecurityHeaders(env = process.env) {
  const isProduction = env.NODE_ENV === 'production';
  const cspMode = env.CSP_MODE === 'enforce' ? 'enforce' : 'report-only';
  const appUrl = env.NEXT_PUBLIC_APP_URL || '';
  const enableHsts =
    isProduction &&
    env.NEXT_PUBLIC_ENABLE_HSTS === 'true' &&
    !isLocalhostUrl(appUrl);

  const headers = [
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'X-Frame-Options', value: 'DENY' },
    {
      key: 'Permissions-Policy',
      value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    },
    {
      key:
        cspMode === 'enforce'
          ? 'Content-Security-Policy'
          : 'Content-Security-Policy-Report-Only',
      value: buildContentSecurityPolicy(env),
    },
  ];

  if (enableHsts) {
    headers.push({
      key: 'Strict-Transport-Security',
      value: 'max-age=31536000',
    });
  }

  return headers;
}
