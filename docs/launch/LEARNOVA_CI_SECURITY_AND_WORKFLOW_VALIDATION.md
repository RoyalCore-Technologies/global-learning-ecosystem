# LEARNOVA — CI SECURITY AND WORKFLOW VALIDATION (PHASE M.2)

**Date:** 2026-11-28  
**Files Validated:** `.github/workflows/staging.yml`, `.github/workflows/api-container.yml` (`YAML_OK` via `python3 -c "import yaml; ..."`)

| Control | Status in `staging.yml` |
| :--- | :--- |
| Least-privilege permissions | `permissions: contents: read` |
| Triggers | `workflow_dispatch`, `push: [staging]`, `pull_request: [staging]` (added M.2) |
| Concurrency & cancellation | `group: ${{ github.workflow }}-${{ github.ref }}`, `cancel-in-progress: true` (added M.2) |
| Environment protection | `staging-deploy-dry-run` uses `environment: staging` |
| Secret hygiene | Zero hardcoded secrets; credentials passed via GitHub `vars` / `secrets` only |
| Audit, build & E2E chain | `frozen-lockfile` → `audit --prod --audit-level=high` → `test` → `tsc` + `lint` → `api/web build` (`NEXT_PUBLIC_ENABLE_DEMO_MODE=false`) → `staging-deploy-dry-run` → `playwright-staging-e2e` (non-PR only) |
| Artifact retention | `actions/upload-artifact@v4` (`if: always()`, `retention-days: 14`) |
| Production protection | `playwright.config.ts` rejects `learnova.app` / `prod.` and requires `PLAYWRIGHT_BASE_URL` in CI |
