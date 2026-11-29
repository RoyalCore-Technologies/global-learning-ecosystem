# LEARNOVA — GITHUB ACTIONS SECURITY REVIEW

**Date:** 2026-11-29  
**Workflows Reviewed:** `.github/workflows/staging.yml`, `.github/workflows/api-container.yml`

| Control | Observed Configuration | Assessment |
| :--- | :--- | :--- |
| **Permissions** | `permissions: contents: read` | Least privilege enforced |
| **Triggers** | `workflow_dispatch`, `push: [staging]`, `pull_request: [staging]` | PRs validated without running live E2E |
| **Concurrency** | `group: ${{ github.workflow }}-${{ github.ref }}`, `cancel-in-progress: true` | Prevents stale parallel runs |
| **Environment Protection** | `staging-deploy-dry-run` (`environment: staging`) | Requires reviewer approval gate |
| **Artifact Retention** | `actions/upload-artifact@v4` (`if: always()`, `retention-days: 14`) | Retains `playwright-report/` & `test-results/` |
| **Secret Exposure** | Zero hardcoded secrets; `vars.PLAYWRIGHT_BASE_URL` & GitHub Secrets only | Safe |
| **Production Protection** | `playwright.config.ts` throws if `CI` lacks `PLAYWRIGHT_BASE_URL` or matches `/learnova\.app\|prod\./i`; no auto-prod deploy | Safe |
