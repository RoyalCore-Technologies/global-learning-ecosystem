import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

describe('Founder Master Console Security & Configuration', () => {
  const pagePath = path.resolve(__dirname, 'page.tsx');
  const middlewarePath = path.resolve(__dirname, '../../lib/supabase/middleware.ts');

  it('protects /founder in Next.js middleware', () => {
    const middlewareSrc = fs.readFileSync(middlewarePath, 'utf8');
    expect(middlewareSrc).toContain("'/founder'");
  });

  it('queries live backend founder endpoints, fails closed, and contains no hardcoded credentials or demo bypass', () => {
    const src = fs.readFileSync(pagePath, 'utf8');
    expect(src).toContain('/api/v1/founder/overview');
    expect(src).toContain('/api/v1/founder/audit-logs');
    expect(src).toContain('err.statusCode === 401 || err.statusCode === 403');
    expect(src).toContain('setAccessDenied(true)');
    expect(src).not.toContain('isDemoModeActive');
    expect(src).not.toMatch(/password\s*[:=]\s*['"]/i);
    expect(src).not.toMatch(/@learnova\.(com|app|io|edu)/i);
  });
});
