# LEARNOVA — ESLINT AND CODE QUALITY FINAL REPORT (PHASE M.2)

**Date:** 2026-11-28  

- **Observed Command (`pnpm --filter @platform/web lint`):**
  ```text
  > next lint
  error - Your project has an older version of ESLint installed (6.4.0). Please upgrade to ESLint version 7 or above
  ```
- **Root Cause:** `eslint` and `eslint-config-next` are not installed in workspace `node_modules/.bin/eslint`, so Next.js falls back to system `/usr/bin/eslint` (`v6.4.0`).
- **Online Remediation:**
  ```bash
  pnpm --filter @platform/web add -D eslint@^9 eslint-config-next@15.5.28
  pnpm lint
  ```
