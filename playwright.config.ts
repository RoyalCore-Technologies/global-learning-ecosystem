import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:3000';

if (process.env.CI && !process.env.PLAYWRIGHT_BASE_URL) {
  throw new Error('PLAYWRIGHT_BASE_URL must be explicitly set in CI to prevent local fallback.');
}

if (/learnova\.app|prod\./i.test(baseURL)) {
  throw new Error(`Refusing to run staging Playwright suite against production-like URL: ${baseURL}`);
}

/**
 * Learnova Staging Browser Acceptance Configuration
 *
 * NOTE: Requires `@playwright/test` and Chromium installed in a networked runner:
 *   pnpm add -Dw @playwright/test && pnpm exec playwright install --with-deps chromium
 * Execute against a live staging deployment with:
 *   PLAYWRIGHT_BASE_URL=https://staging.learnova.example pnpm exec playwright test
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium-desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
    {
      name: 'chromium-mobile',
      use: { ...devices['Pixel 7'] },
    },
  ],
});
