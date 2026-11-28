# LEARNOVA — CI RELEASE GATE VERIFICATION (PHASE M.0)

**Date:** 2026-11-28  

| Gate | Configured in `.github/workflows/staging.yml` | Local Status |
| :--- | :--- | :--- |
| `pnpm install --frozen-lockfile` | Yes | Blocked Offline (`BLK-01`) |
| `pnpm audit --prod --audit-level=high` | Yes (added in M.0) | Blocked Offline (`BLK-01`) |
| `pnpm test` | Yes | **Passed Locally** (`91` files, `803` tests) |
| `tsc --noEmit` (API, Web, DB) | Yes (`@platform/db` added in M.0) | **Passed Locally** (`0` errors) |
| `pnpm --filter @platform/web lint` | Yes | Blocked Offline (`BLK-09`) |
| `@platform/api` & `@platform/web` builds | Yes (`@platform/api build` added in M.0, `NEXT_PUBLIC_ENABLE_DEMO_MODE=false`) | **Passed Locally** |
| Playwright Chromium E2E | Yes (`playwright-staging-e2e` job added in M.0, gated on `vars.PLAYWRIGHT_BASE_URL`) | Blocked Offline (`BLK-10`) |
