# LEARNOVA — LOCKFILE AND TOOLCHAIN BLOCKER REPORT (PHASE K.3)

**Date:** 2026-11-28  

| Item | Current Local State | Blocker | Exact Follow-Up Commands (Networked Environment) |
| :--- | :--- | :--- | :--- |
| **Package Manager** | `pnpm@9.15.9` aligned with `package.json` `"packageManager": "pnpm@9.15.9"` | None locally | Keep `pnpm@9.15.9` |
| **Lockfile (`pnpm-lock.yaml`)** | Preserved untouched (`https://registry.npmjs.org` unreachable via `curl -sI --connect-timeout 5`) | **BLK-01 (Offline)** | `pnpm install --lockfile-only && pnpm install --frozen-lockfile && pnpm audit --prod` |
| **ESLint** | `node_modules/.bin/eslint` absent; only global `/usr/bin/eslint` (`v6.4.0`) present | **BLK-09 (Offline)** | `pnpm lint` (after networked `pnpm install`) |
| **Playwright / Chromium** | `NO_BROWSER` (`which chromium chromium-browser google-chrome playwright` empty) | **BLK-10 (Offline)** | `pnpm exec playwright install chromium` + E2E run against staging |
