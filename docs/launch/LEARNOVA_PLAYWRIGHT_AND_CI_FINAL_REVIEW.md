# LEARNOVA — PLAYWRIGHT AND CI FINAL REVIEW (PHASE M.1)

**Date:** 2026-11-28  
**Files Audited & Hardened:** `playwright.config.ts`, `e2e/staging-acceptance.spec.ts`, `.github/workflows/staging.yml`

---

## 1. Review Findings & Fixes Applied

1. **Duplicate YAML Job Fixed in `.github/workflows/staging.yml`:** Removed a duplicated `playwright-staging-e2e` block and restored `staging-deploy-dry-run` pre-flight echo lines cleanly.
2. **CI Failure Artifact Retention:** Added `actions/upload-artifact@v4` (`if: always()`, `retention-days: 14`) uploading `playwright-report/` and `test-results/`.
3. **Production-Target Guard in `playwright.config.ts`:** Throws immediately if `CI=true` without `PLAYWRIGHT_BASE_URL`, or if `baseURL` matches `/learnova\.app|prod\./i`.
4. **Projects & Isolation:** `chromium-desktop` (`1280x800`) and `chromium-mobile` (`Pixel 7`), `workers: 1`, `NEXT_PUBLIC_ENABLE_DEMO_MODE="false"`.
5. **Credential Hygiene & Assertions:** Added authenticated student login and admin telemetry verification tests in `e2e/staging-acceptance.spec.ts` gated cleanly on `E2E_STUDENT_EMAIL` / `E2E_ADMIN_EMAIL` (zero hardcoded credentials).

## 2. Test Execution Separation

| Category | Status | Notes |
| :--- | :--- | :--- |
| Configured in repo | **Yes** | `playwright.config.ts` + `e2e/staging-acceptance.spec.ts` |
| Executable locally | **No** | `@playwright/test` and Chromium not installed offline (`NO_BROWSER`) |
| Actually executed | **0 browser tests** | Will execute in networked CI once `vars.PLAYWRIGHT_BASE_URL` is set |
