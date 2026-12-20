import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect } from 'vitest';
import sitemap from './sitemap';
import robots from './robots';

describe('Public Routes, SEO Sitemap, Robots & Legal Draft Integrity', () => {
  it('generates sitemap entries for core public routes including /privacy, /terms, and /certificates/verify', () => {
    const entries = sitemap();
    const urls = entries.map((e) => e.url);
    expect(urls.some((u) => u.endsWith('/'))).toBe(true);
    expect(urls.some((u) => u.endsWith('/courses'))).toBe(true);
    expect(urls.some((u) => u.endsWith('/explore'))).toBe(true);
    expect(urls.some((u) => u.endsWith('/communities'))).toBe(true);
    expect(urls.some((u) => u.endsWith('/certificates/verify'))).toBe(true);
    expect(urls.some((u) => u.endsWith('/about'))).toBe(true);
    expect(urls.some((u) => u.endsWith('/support'))).toBe(true);
    expect(urls.some((u) => u.endsWith('/contact'))).toBe(true);
    expect(urls.some((u) => u.endsWith('/privacy'))).toBe(true);
    expect(urls.some((u) => u.endsWith('/terms'))).toBe(true);
    expect(urls.some((u) => u.endsWith('/cookies'))).toBe(true);
  });

  it('disallows private, admin, founder, auth, and demo routes in robots.txt', () => {
    const cfg = robots();
    const rules = Array.isArray(cfg.rules) ? cfg.rules : [cfg.rules];
    const disallow = rules.flatMap((r) => (Array.isArray(r.disallow) ? r.disallow : [r.disallow])).filter(Boolean);
    for (const restricted of ['/api/', '/admin', '/founder', '/settings', '/auth/', '/demo']) {
      expect(disallow).toContain(restricted);
    }
  });

  it('renders semantic <main> landmarks and explicit legal-review draft notices on /privacy and /terms', () => {
    const appDir = resolve(process.cwd(), 'app');
    for (const file of ['privacy/page.tsx', 'terms/page.tsx']) {
      const fullPath = resolve(appDir, file);
      expect(existsSync(fullPath)).toBe(true);
      const src = readFileSync(fullPath, 'utf8');
      expect(src).toContain('<main id="main-content"');
      expect(src).toMatch(/Pre-Launch Draft Notice/i);
      expect(src).toMatch(/qualified legal counsel/i);
    }

    const verifySrc = readFileSync(resolve(appDir, 'certificates/verify/page.tsx'), 'utf8');
    expect(verifySrc).toContain('<main id="main-content"');
  });
});
