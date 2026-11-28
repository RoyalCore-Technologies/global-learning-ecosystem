# LEARNOVA — ESLINT COMPATIBILITY AND LINT REPORT (PHASE N.0)

**Date:** 2026-11-28  
**Status:** **`BLOCKED` (Network Offline — `NO_ESLINT_INSTALLED`)**

---

## 1. Compatibility Analysis

- **Next.js Version:** `15.5.28` ([apps/web/package.json](file:///wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/apps/web/package.json))
- **Config Format:** [apps/web/.eslintrc.json](file:///wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/apps/web/.eslintrc.json) (`"extends": ["next/core-web-vitals", "next/typescript"]`)
- **Smallest Compatible Change:** Install `eslint@^8.57.0` and `eslint-config-next@15.5.28` in `@platform/web` (avoids unnecessary ESLint 9 flat-config rewrite while remaining 100% compatible with `.eslintrc.json` and Next.js `15.5.28`).
- **Observed Error:** `next lint` falls back to system `/usr/bin/eslint` (`6.4.0`), failing with `Please upgrade to ESLint version 7 or above`.
