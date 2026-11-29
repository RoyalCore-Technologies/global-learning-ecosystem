# LEARNOVA — ESLINT AND LINT VERIFICATION (STAGE 2)

**Date:** 2026-11-29  
**Status:** **`BLOCKED`** (Network Offline — `NO_ESLINT_INSTALLED`)

- `apps/web/package.json` uses `next@15.5.28` with `.eslintrc.json` (`next/core-web-vitals`, `next/typescript`), but `eslint` and `eslint-config-next` are absent from `node_modules/.bin/eslint` (system `/usr/bin/eslint` `6.4.0` is incompatible).
- Required online remediation: `pnpm --filter @platform/web add -D eslint@^8.57.0 eslint-config-next@15.5.28 && pnpm lint`.
