import { describe, it, expect } from 'vitest';
import {
  buildContentSecurityPolicy,
  buildRemoteImagePatterns,
  buildSecurityHeaders,
} from './headers.mjs';

describe('Next.js Security Headers & Image Host Hardening', () => {
  it('emits Report-Only CSP by default and preserves core security headers without leaking X-Powered-By', () => {
    const headers = buildSecurityHeaders({
      NODE_ENV: 'production',
      NEXT_PUBLIC_SUPABASE_URL: 'https://proj-prod.supabase.co',
      NEXT_PUBLIC_API_URL: 'https://api.learnova.app',
    });

    const map = Object.fromEntries(headers.map((h) => [h.key, h.value]));

    expect(map['X-Content-Type-Options']).toBe('nosniff');
    expect(map['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
    expect(map['X-Frame-Options']).toBe('DENY');
    expect(map['Permissions-Policy']).toContain('camera=()');
    expect(map['Content-Security-Policy-Report-Only']).toContain("default-src 'self'");
    expect(map['Content-Security-Policy-Report-Only']).toContain('https://proj-prod.supabase.co');
    expect(map['Content-Security-Policy-Report-Only']).toContain('https://api.learnova.app');
    expect(map['Content-Security-Policy-Report-Only']).not.toContain('unsafe-eval');
    expect(map['Content-Security-Policy']).toBeUndefined();
    expect(map['Strict-Transport-Security']).toBeUndefined();
  });

  it('switches to enforced CSP when CSP_MODE=enforce and enables HSTS only in HTTPS production without preload', () => {
    const headers = buildSecurityHeaders({
      NODE_ENV: 'production',
      CSP_MODE: 'enforce',
      NEXT_PUBLIC_ENABLE_HSTS: 'true',
      NEXT_PUBLIC_APP_URL: 'https://learnova.app',
    });

    const map = Object.fromEntries(headers.map((h) => [h.key, h.value]));
    expect(map['Content-Security-Policy']).toContain('upgrade-insecure-requests');
    expect(map['Content-Security-Policy-Report-Only']).toBeUndefined();
    expect(map['Strict-Transport-Security']).toBe('max-age=31536000');
    expect(map['Strict-Transport-Security']).not.toContain('includeSubDomains');
    expect(map['Strict-Transport-Security']).not.toContain('preload');
  });

  it('never enables HSTS on localhost or non-production environments', () => {
    const devHeaders = buildSecurityHeaders({
      NODE_ENV: 'development',
      NEXT_PUBLIC_ENABLE_HSTS: 'true',
      NEXT_PUBLIC_APP_URL: 'http://localhost:3000',
    });
    const localProdHeaders = buildSecurityHeaders({
      NODE_ENV: 'production',
      NEXT_PUBLIC_ENABLE_HSTS: 'true',
      NEXT_PUBLIC_APP_URL: 'http://localhost:3000',
    });

    expect(devHeaders.find((h) => h.key === 'Strict-Transport-Security')).toBeUndefined();
    expect(localProdHeaders.find((h) => h.key === 'Strict-Transport-Security')).toBeUndefined();
  });

  it('builds restrictive remote image patterns without broad host wildcards', () => {
    const prodPatterns = buildRemoteImagePatterns({
      NODE_ENV: 'production',
      NEXT_PUBLIC_SUPABASE_URL: 'https://proj-prod.supabase.co',
      NEXT_PUBLIC_MEDIA_CDN_URL: 'https://media.learnova.app',
    });

    expect(prodPatterns).toEqual([
      {
        protocol: 'https',
        hostname: 'proj-prod.supabase.co',
        pathname: '/storage/v1/object/public/**',
      },
      {
        protocol: 'https',
        hostname: 'proj-prod.supabase.co',
        pathname: '/storage/v1/object/sign/**',
      },
      {
        protocol: 'https',
        hostname: 'media.learnova.app',
        pathname: '/**',
      },
    ]);
    expect(prodPatterns.some((p) => p.hostname === '*' || p.hostname === '**')).toBe(false);
  });

  it('excludes placeholder URLs from CSP and image patterns', () => {
    const csp = buildContentSecurityPolicy({
      NODE_ENV: 'production',
      NEXT_PUBLIC_SUPABASE_URL: 'https://placeholder.supabase.co',
    });
    const patterns = buildRemoteImagePatterns({
      NODE_ENV: 'production',
      NEXT_PUBLIC_SUPABASE_URL: 'https://placeholder.supabase.co',
    });

    expect(csp).not.toContain('placeholder.supabase.co');
    expect(patterns).toEqual([]);
  });
});
