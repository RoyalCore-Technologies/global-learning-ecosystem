# LEARNOVA — TYPESCRIPT & LINT REPORT
## Phase J.3 Type-Check Fixes & ESLint Configuration

**Document ID:** `LEARNOVA-TS-LINT-001`  
**Phase:** J.3 — Critical Production Blocker Remediation  
**Date:** November 27, 2026  

---

## 1. API TypeScript Errors Fixed (All 5 Resolved)
1. `apps/api/src/ai/ai.service.spec.ts:223`: Added required `language: 'javascript'` to `code_context`.
2. `apps/api/src/courses/courses.service.spec.ts:383`: Removed duplicate `title: dto.title` property overwritten by `...dto`.
3. `apps/api/src/safety/minor-safety-regression.spec.ts:404` & `430`: Typed `role: 'ADMIN' as UserRole` and supplied required `dbRole: 'authenticated'` and `app_metadata: {}` on `AuthenticatedUser`.
4. `apps/api/src/safety/safety.service.spec.ts:303`: Corrected `'INSTITUTION_VERIFIED'` to `'INSTITUTIONAL_VERIFIED'` (`AgeAssuranceLevel`).

- **Verification:** `pnpm --filter @platform/api exec tsc --noEmit` and `pnpm --filter @platform/web exec tsc --noEmit` both exited **`0`** (0 errors).

## 2. ESLint & CI Configuration
- Created `apps/web/.eslintrc.json` (`"extends": ["next/core-web-vitals", "next/typescript"]`) so `next lint` will not prompt interactively once `eslint` is installed.
- Updated `.github/workflows/staging.yml` to run `tsc --noEmit` for both `@platform/api` and `@platform/web`.
- **Remaining Offline Dependency:** `eslint` / `eslint-config-next` are not present in `node_modules` (`NO_ESLINT_INSTALLED`) and cannot be installed offline (`ETIMEDOUT`). Running `pnpm --filter @platform/web lint` locally remains blocked until online `pnpm install` runs.
