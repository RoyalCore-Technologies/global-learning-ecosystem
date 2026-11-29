# LEARNOVA — NETWORKED CI RESULTS (STAGE 2)

**Date:** 2026-11-29  

| Gate | Command | Result | Exit Code |
| :--- | :--- | :--- | :---: |
| Monorepo Tests | `pnpm test` | **PASS** (`6/6` tasks, `91` files, `804` tests) | `0` |
| API TypeCheck | `pnpm --filter @platform/api exec tsc --noEmit` | **PASS** | `0` |
| Web TypeCheck | `pnpm --filter @platform/web exec tsc --noEmit` | **PASS** | `0` |
| DB TypeCheck | `pnpm --filter @platform/db exec tsc --noEmit` | **PASS** | `0` |
| API Production Build | `pnpm --filter @platform/api build` | **PASS** | `0` |
| Web Production Build | `pnpm --filter @platform/web build` | **PASS** (`26/26` static pages, `32` routes) | `0` |
| Git Push (`origin/main`) | `git ls-remote --heads origin main` | **BLOCKED** (`Could not resolve host: github.com`) | `128` |
| Lockfile & Frozen Install | `pnpm install --frozen-lockfile` | **BLOCKED** (offline + multi-doc lockfile) | — |
| Production Dependency Audit | `pnpm audit --prod` | **BLOCKED** (`ERR_PNPM_BROKEN_LOCKFILE` + offline) | `1` |
| ESLint & `pnpm lint` | `pnpm --filter @platform/web lint` | **BLOCKED** (`ESLint 6.4.0` fallback; offline) | `1` |
| Playwright E2E | `pnpm exec playwright test` | **BLOCKED** (`0` executed; `NO_BROWSER` + offline) | — |
