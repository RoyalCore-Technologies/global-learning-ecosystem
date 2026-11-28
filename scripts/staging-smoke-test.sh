#!/usr/bin/env bash
# ==============================================================================
# LEARNOVA STAGING DEPLOYMENT SMOKE TEST SUITE
# ==============================================================================
# Usage: ./scripts/staging-smoke-test.sh [STAGING_URL] [API_URL]
# Example: ./scripts/staging-smoke-test.sh https://staging.learnova.internal https://staging-api.learnova.internal
# ==============================================================================
set -euo pipefail

STAGING_URL="${1:-https://staging.learnova.internal}"
API_URL="${2:-https://staging-api.learnova.internal}"
DRY_RUN="${DRY_RUN:-false}"

echo "=========================================================="
echo "Executing Learnova Staging Smoke Test Suite"
echo "Target Web: $STAGING_URL"
echo "Target API: $API_URL"
echo "Dry Run Mode: $DRY_RUN"
echo "Timestamp: $(date -u +%Y-%m-%dT%H:%M:%SZ)"
echo "=========================================================="

if [ "$DRY_RUN" = "true" ]; then
  echo "[DRY RUN] Simulating all 6 health and security probes..."
  echo "[1/6] Frontend Liveness Probe: PASS (Simulated)"
  echo "[2/6] API Gateway Readiness Probe: PASS (Simulated)"
  echo "[3/6] Web Manifest Validation: PASS (Simulated)"
  echo "[4/6] Data Export Fail-Closed Security: PASS (Simulated HTTP 401)"
  echo "[5/6] Course Catalog Accessibility: PASS (Simulated)"
  echo "[6/6] Socratic AI Endpoint Check: PASS (Simulated)"
  echo "=========================================================="
  echo "ALL SMOKE TESTS VERIFIED (DRY RUN SUCCESSFUL)"
  echo "=========================================================="
  exit 0
fi

# 1. Frontend Health Check
echo -n "[1/6] Verifying Frontend Health ($STAGING_URL/api/health)... "
curl -sf -o /dev/null --connect-timeout 10 --max-time 15 "$STAGING_URL/api/health" && echo "PASS (HTTP 200)" || { echo "FAIL"; exit 1; }

# 2. API Gateway Health Check
echo -n "[2/6] Verifying API Gateway Health ($API_URL/health)... "
curl -sf -o /dev/null --connect-timeout 10 --max-time 15 "$API_URL/health" && echo "PASS (HTTP 200)" || { echo "FAIL"; exit 1; }

# 3. Web Manifest Check (PWA)
echo -n "[3/6] Verifying Web Manifest ($STAGING_URL/manifest.webmanifest)... "
curl -sf -o /dev/null --connect-timeout 10 --max-time 15 "$STAGING_URL/manifest.webmanifest" && echo "PASS (HTTP 200)" || { echo "FAIL"; exit 1; }

# 4. Fail-Closed Academic Export Security Check (Unauthenticated request must return HTTP 401)
echo -n "[4/6] Verifying Data Export Fail-Closed ($STAGING_URL/api/user/export)... "
HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" --connect-timeout 10 --max-time 15 "$STAGING_URL/api/user/export")
if [ "$HTTP_CODE" -eq 401 ]; then
  echo "PASS (HTTP 401 Confirmed)"
else
  echo "FAIL (Expected HTTP 401 Unauthorized, received $HTTP_CODE)"
  exit 1
fi

# 5. Course Catalog Route Check
echo -n "[5/6] Verifying Course Catalog Accessibility ($STAGING_URL/courses)... "
curl -sf -o /dev/null --connect-timeout 10 --max-time 15 "$STAGING_URL/courses" && echo "PASS (HTTP 200)" || { echo "FAIL"; exit 1; }

# 6. Socratic AI Assistant Route Check
echo -n "[6/6] Verifying AI Assistant Route ($STAGING_URL/ai-assistant)... "
curl -sf -o /dev/null --connect-timeout 10 --max-time 15 "$STAGING_URL/ai-assistant" && echo "PASS (HTTP 200)" || { echo "FAIL"; exit 1; }

echo "=========================================================="
echo "ALL STAGING SMOKE CHECKS PASSED SUCCESSFULLY"
echo "=========================================================="
