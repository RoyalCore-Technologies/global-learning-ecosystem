# LEARNOVA — PLAYWRIGHT SETUP AND ACCEPTANCE REPORT (PHASE M.0)

**Date:** 2026-11-28  
**Execution Status:** **Written Locally — NOT Executed** (no `@playwright/test` package or Chromium binary installed offline)

---

## 1. Files Created

- [playwright.config.ts](file:///wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/playwright.config.ts): Configures desktop (`1280x800`) and mobile (`Pixel 7`) Chromium projects targeting `PLAYWRIGHT_BASE_URL` (default `http://127.0.0.1:3000`).
- [e2e/staging-acceptance.spec.ts](file:///wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/e2e/staging-acceptance.spec.ts): Covers registration/auth, learning dashboard, course discovery, messaging privacy & demo isolation, child safety routes, admin telemetry isolation, `401` user export, and responsive mobile overflow.

## 2. CI / Staging Execution Commands

```bash
pnpm add -Dw @playwright/test
pnpm exec playwright install --with-deps chromium
PLAYWRIGHT_BASE_URL=https://staging.learnova.example pnpm exec playwright test
```
