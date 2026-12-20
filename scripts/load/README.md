# Learnova Bounded Staging Load Test (`scripts/load/`)

This directory contains conservative, read-only k6 load tests for **staging verification only** (Phase 7 Acceptance Matrix item #18).

## Safety Controls
- **Explicit target required:** Both `STAGING_WEB_URL` and `STAGING_API_URL` must be provided.
- **Production rejection:** Rejects URLs matching production host patterns (`learnova.edu`, `prod.*`, `production`).
- **Read-only scope:** Only sends unauthenticated `GET` requests to `/health/ready`, `/courses`, and `/explore`. No mutations, no auth tokens, and no user data access.
- **Conservative defaults:** `K6_VUS=5`, `K6_DURATION=30s`, `K6_P95_THRESHOLD_MS=500`.

## Operator Execution (Authorized Staging Only)
```bash
k6 run \
  -e STAGING_WEB_URL="https://staging.learnova.internal" \
  -e STAGING_API_URL="https://staging-api.learnova.internal" \
  -e K6_VUS=5 \
  -e K6_DURATION=30s \
  -e K6_P95_THRESHOLD_MS=500 \
  scripts/load/staging-smoke-load.js
```
