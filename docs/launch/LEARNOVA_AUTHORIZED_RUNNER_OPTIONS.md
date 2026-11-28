# LEARNOVA — AUTHORIZED RUNNER OPTIONS (PHASE N.2)

**Date:** 2026-11-28  
**Constraint:** Do not create accounts, incur charges, request tokens, or change repository permissions.

| Option | Description | Pros | Prerequisites / Constraints |
| :--- | :--- | :--- | :--- |
| **1. Existing Organization-Controlled Runner** | GitHub Actions `ubuntu-latest` via `.github/workflows/staging.yml` | Already configured (`permissions: contents: read`, caching, artifact upload) | Requires maintainer push/PR to `staging` or `workflow_dispatch` |
| **2. Authorized Maintainer-Triggered Workflow** | Maintainer triggers `workflow_dispatch` on `staging` | Zero new infra; uses `environment: staging` protection | Requires maintainer authorization & `vars.PLAYWRIGHT_BASE_URL` |
| **3. Approved Temporary CI Runner** | Self-hosted or organization-approved networked Linux/WSL host | Can repair `pnpm-lock.yaml` locally before any GitHub push | Must be approved by org/adult owner; no unapproved cloud billing |
