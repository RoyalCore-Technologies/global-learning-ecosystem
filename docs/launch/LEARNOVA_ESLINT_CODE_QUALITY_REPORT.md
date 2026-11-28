# LEARNOVA — ESLINT CODE QUALITY REPORT (PHASE M.0)

**Date:** 2026-11-28  

- **Findings:**
  - [apps/web/.eslintrc.json](file:///wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/apps/web/.eslintrc.json) extends `["next/core-web-vitals", "next/typescript"]`, and [apps/web/package.json](file:///wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/apps/web/package.json) defines `"lint": "next lint"`.
  - However, `eslint` and `eslint-config-next` are not installed in workspace `node_modules/.bin/eslint` (`NO_ESLINT_INSTALLED`), and `apps/api/package.json` has no `"lint"` script.
  - System `/usr/bin/eslint` is `v6.4.0`, which `next build` / `next lint` rejects (`Please upgrade to ESLint version 7 or above`).
- **Required Online Remediation:**
  ```bash
  pnpm --filter @platform/web add -D eslint@^9 eslint-config-next@15.5.28
  pnpm lint
  ```
