import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect } from 'vitest';

describe('Authentication Routes & Security Boundaries', () => {
  const authDir = resolve(process.cwd(), 'app/auth');

  it('provides all required authentication routes (login, register, verify-email, forgot-password, reset-password, callback)', () => {
    for (const rel of [
      'login/page.tsx',
      'register/page.tsx',
      'verify-email/page.tsx',
      'forgot-password/page.tsx',
      'reset-password/page.tsx',
      'callback/route.ts',
    ]) {
      expect(existsSync(resolve(authDir, rel))).toBe(true);
    }
  });

  it('does not hardcode credentials or auto-grant privileged roles in auth UI pages', () => {
    for (const rel of ['login/page.tsx', 'register/page.tsx', 'reset-password/page.tsx']) {
      const src = readFileSync(resolve(authDir, rel), 'utf8');
      expect(src).not.toMatch(/role\s*:\s*['"]FOUNDER['"]/i);
      expect(src).not.toMatch(/sk_live_|rk_live_|service_role/i);
    }
  });

  it('uses safe redirect handling in login and callback routes', () => {
    const loginSrc = readFileSync(resolve(authDir, 'login/page.tsx'), 'utf8');
    const callbackSrc = readFileSync(resolve(authDir, 'callback/route.ts'), 'utf8');
    expect(loginSrc).toMatch(/sanitizeRedirect|safeRedirect|\/dashboard/);
    expect(callbackSrc).toMatch(/next|redirect/);
  });
});
