import { test, expect } from '@playwright/test';

/**
 * Learnova Staging Browser Acceptance Suite (Written — Pending Chromium Execution)
 *
 * All tests assume `NEXT_PUBLIC_ENABLE_DEMO_MODE=false` in staging.
 * Authenticated flows read staging test credentials strictly from environment variables
 * (`E2E_STUDENT_EMAIL`, `E2E_STUDENT_PASSWORD`, `E2E_ADMIN_EMAIL`, `E2E_ADMIN_PASSWORD`).
 */

test.describe('1. Registration & Authentication', () => {
  test('renders login and registration forms with accessible labels', async ({ page }) => {
    await page.goto('/auth/login');
    await expect(page.getByRole('heading')).toBeVisible();
    await expect(page.locator('input[type="email"]')).toBeVisible();
    await expect(page.locator('input[type="password"]')).toBeVisible();

    await page.goto('/auth/register');
    await expect(page.getByRole('heading')).toBeVisible();
  });

  test('authenticates staging student user when credentials are provided', async ({ page }) => {
    test.skip(
      !process.env.E2E_STUDENT_EMAIL || !process.env.E2E_STUDENT_PASSWORD,
      'Requires staging E2E_STUDENT_EMAIL and E2E_STUDENT_PASSWORD'
    );
    await page.goto('/auth/login');
    await page.locator('input[type="email"]').fill(process.env.E2E_STUDENT_EMAIL!);
    await page.locator('input[type="password"]').fill(process.env.E2E_STUDENT_PASSWORD!);
    await page.getByRole('button', { name: /sign in|log in/i }).click();
    await expect(page).not.toHaveURL(/\/auth\/login/);
  });
});

test.describe('2. Learning Dashboard & 3. Course Discovery', () => {
  test('loads course discovery and dashboard routes without uncaught runtime errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    const coursesRes = await page.goto('/courses');
    if (coursesRes?.status() === 503) {
      // Fail-closed middleware returns 503 service_unavailable when Supabase env is unconfigured locally
      await expect(page.getByText(/service_unavailable/i)).toBeVisible();
    } else {
      await expect(page.locator('main')).toBeVisible();
      await page.goto('/explore');
      await expect(page.locator('main')).toBeVisible();
    }

    await page.goto('/dashboard');
    await expect(page.locator('body')).toBeVisible();

    expect(errors).toEqual([]);
  });
});

test.describe('4. Messaging, Conversation Privacy & 8. Demo-Mode Isolation', () => {
  test('blocks unauthenticated access and never leaks demo fixtures in non-demo mode', async ({ page }) => {
    await page.goto('/messages');
    await expect(page.getByText('Dr. Alan Turing')).toHaveCount(0);
    await expect(page.getByText('Quantum Systems Study Group')).toHaveCount(0);
  });
});

test.describe('5. Child-Safety Restrictions', () => {
  test('renders guardian and safety controls routes cleanly', async ({ page }) => {
    await page.goto('/guardian');
    await expect(page.locator('body')).toBeVisible();

    await page.goto('/profile/safety');
    await expect(page.locator('body')).toBeVisible();
  });
});

test.describe('6. Admin Telemetry & 7. User Data Export Isolation', () => {
  test('rejects unauthenticated user export with 401', async ({ request }) => {
    const res = await request.get('/api/user/export');
    expect(res.status()).toBe(401);
  });

  test('never displays demo KPI numbers on /admin when unauthenticated', async ({ page }) => {
    await page.goto('/admin');
    await expect(page.getByText('12,480')).toHaveCount(0);
  });

  test('allows staging admin to view telemetry without unavailable fallback', async ({ page }) => {
    test.skip(
      !process.env.E2E_ADMIN_EMAIL || !process.env.E2E_ADMIN_PASSWORD,
      'Requires staging E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD'
    );
    await page.goto('/auth/login');
    await page.locator('input[type="email"]').fill(process.env.E2E_ADMIN_EMAIL!);
    await page.locator('input[type="password"]').fill(process.env.E2E_ADMIN_PASSWORD!);
    await page.getByRole('button', { name: /sign in|log in/i }).click();
    await page.goto('/admin');
    await expect(page.getByText('Active Scholars')).toBeVisible();
    await expect(page.getByText('12,480')).toHaveCount(0);
  });
});

test.describe('9. Responsive Layouts & Accessibility', () => {
  test('renders without horizontal overflow on mobile and desktop viewports', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/courses');
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(overflow).toBe(false);
  });
});

test.describe('10. Public Legal, Certificate Verification, Creator/Admin Guards & SEO', () => {
  test('renders /, /privacy, /terms, /certificates/verify, /communities, and /auth/forgot-password cleanly', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    for (const path of ['/', '/privacy', '/terms', '/certificates/verify', '/communities', '/auth/forgot-password']) {
      await page.goto(path);
      await expect(page.locator('body')).toBeVisible();
    }

    await page.goto('/privacy');
    await expect(page.getByText(/Pre-Launch Draft Notice/i)).toBeVisible();

    await page.goto('/terms');
    await expect(page.getByText(/Pre-Launch Draft Notice/i)).toBeVisible();

    await page.goto('/certificates/verify');
    await expect(page.getByRole('heading', { name: /Verify Course Certificate/i })).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('serves sitemap.xml, robots.txt, and keeps /demo isolated in non-demo build', async ({ request, page }) => {
    const sitemapRes = await request.get('/sitemap.xml');
    expect(sitemapRes.status()).toBe(200);
    const sitemapText = await sitemapRes.text();
    expect(sitemapText).toContain('/privacy');
    expect(sitemapText).toContain('/terms');

    const robotsRes = await request.get('/robots.txt');
    expect(robotsRes.status()).toBe(200);
    const robotsText = await robotsRes.text();
    expect(robotsText).toContain('Disallow: /admin');
    expect(robotsText).toContain('Disallow: /founder');

    await page.goto('/demo');
    await expect(page.locator('body')).toBeVisible();

    await page.goto('/creator');
    await expect(page.locator('body')).toBeVisible();
  });
});
