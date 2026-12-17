# Learnova — Phase 6.2 Owner-Authorized Git Synchronization Execution Package

**Repository:** `/home/noush/global-learning-ecosystem`
**Expected Branch:** `main`
**Expected Local HEAD (before Commit A):** `7181fca91779003e3cdfbb0266527c78f1d17181`
**Expected Remote `origin/main`:** `babc51c654dfa3648f077c53df243b9f8116f5ee`
**Precondition:** Only the authorized repository owner may execute these commands after reviewing all files and approving the GH013 test-fixture exception.

---

## 1. Pre-Flight Safety Checks (Run First)

```bash
cd /home/noush/global-learning-ecosystem

# 1. Fetch latest remote tracking state without modifying local branches
git fetch origin

# 2. Verify branch, HEAD, and remote divergence
git rev-parse --abbrev-ref HEAD        # Expected: main
git rev-parse HEAD                     # Expected: 7181fca91779003e3cdfbb0266527c78f1d17181
git rev-parse origin/main              # Expected: babc51c654dfa3648f077c53df243b9f8116f5ee
git rev-list --left-right --count HEAD...origin/main   # Expected: 9	0

# 3. Verify nothing is unexpectedly staged
git diff --cached --name-only          # Expected: empty output
git status -sb
```

**STOP CONDITIONS:**
- If `origin/main` is **not** `babc51c654dfa3648f077c53df243b9f8116f5ee` or behind count `> 0`, **STOP** — do not push or force-push; reconcile remote changes first.
- If `git diff --cached --name-only` is non-empty, inspect staged changes before continuing.

---

## 2. GH013 Push-Protection Owner Review (Required Before Push)
- **Flagged Historical Commit:** `982c669c919ee4e92ed11be124ceed24bdd81326`
- **Location:** `apps/api/src/config/env-validation.spec.ts:152`
- **Context:** Synthetic unit-test fixture inside `describe('validatePaymentEnvironment', ...)` verifying production key format rules.
- **Official Owner Review URL:** `https://github.com/RoyalCore-Technologies/global-learning-ecosystem/security/secret-scanning/unblock-secret/3NZ8LxoVHMzvF6BOFGfrc1ah6dV`
- **Owner Action:** Independently inspect line `152` and, if confirmed as a synthetic test fixture, approve **"It's used in tests"** on GitHub. Never disable Secret Scanning or rewrite history.

---

## 3. Explicit Three-Group Commit Procedure (No Broad Directory Staging)

### Commit Group A — API Changes (`18` Exact Files)
- **Purpose:** Code Lab isolated sandbox boundary, health endpoint & tests, HMAC course certificates & verification, compensating creator-verification rollback, conversation message-preview enrichment, bounded pagination, auth/founder controller specs, staging config readiness spec, and adapter/rate-limiter fail-closed specs.

```bash
git add \
  apps/api/src/adapters/adapters.spec.ts \
  apps/api/src/auth/auth.controller.spec.ts \
  apps/api/src/common/rate-limit/distributed-throttler.storage.spec.ts \
  apps/api/src/config/staging-config-readiness.spec.ts \
  apps/api/src/courses/code-sandbox.service.spec.ts \
  apps/api/src/courses/code-sandbox.service.ts \
  apps/api/src/courses/courses.controller.ts \
  apps/api/src/courses/courses.module.ts \
  apps/api/src/courses/dto/evaluate-code-lab.dto.ts \
  apps/api/src/creator-eligibility/creator-eligibility.service.ts \
  apps/api/src/creator-eligibility/creator-verification-rollback.spec.ts \
  apps/api/src/enrollments/certificates.spec.ts \
  apps/api/src/enrollments/enrollments.controller.ts \
  apps/api/src/enrollments/enrollments.service.ts \
  apps/api/src/founder/founder.controller.spec.ts \
  apps/api/src/messages/messages.service.ts \
  apps/api/src/moderation/moderation.service.ts \
  apps/api/src/profiles/profiles.service.ts

# Inspect staged diff & hygiene before committing
git diff --cached --stat
git diff --cached --check
git diff --cached | grep -E "sk_live_|rk_live_|rzp_live_|AKIA|BEGIN .*PRIVATE KEY" || echo "NO_SECRETS_STAGED"

git commit -m "feat(api): add certificates, isolated code-sandbox boundary, message previews, and pagination hardening"
```

### Commit Group B — Web Changes (`31` Exact Files)
- **Purpose:** Wire `/courses/[id]` & `/certificates/verify` Certificate/Print & Sandbox UIs, `/messages` New DM UI & i18n keys across all 10 locales, `/profile/safety` appeals UI, `/communities/create` `minAge >= 13`, `/creator` guard, `/demo` isolation, SEO (`sitemap.ts`, `robots.ts`, `icon.svg`, `layout.tsx`), draft `/privacy` & `/terms` pages, error/loading boundaries, and `.well-known` mobile deep-link templates.

```bash
git add \
  apps/web/app/certificates/verify/page.tsx \
  apps/web/app/communities/create/page.tsx \
  apps/web/app/courses/[id]/page.tsx \
  apps/web/app/creator/page.tsx \
  apps/web/app/demo/page.tsx \
  apps/web/app/error.tsx \
  apps/web/app/global-error.tsx \
  apps/web/app/icon.svg \
  apps/web/app/layout.tsx \
  apps/web/app/loading.tsx \
  apps/web/app/messages/page.tsx \
  apps/web/app/privacy/page.tsx \
  apps/web/app/profile/safety/page.tsx \
  apps/web/app/public-routes.spec.ts \
  apps/web/app/robots.ts \
  apps/web/app/sitemap.ts \
  apps/web/app/terms/page.tsx \
  apps/web/components/layout/public-header.tsx \
  apps/web/lib/i18n/translations/ar.ts \
  apps/web/lib/i18n/translations/de.ts \
  apps/web/lib/i18n/translations/en.ts \
  apps/web/lib/i18n/translations/es.ts \
  apps/web/lib/i18n/translations/fr.ts \
  apps/web/lib/i18n/translations/hi.ts \
  apps/web/lib/i18n/translations/ja.ts \
  apps/web/lib/i18n/translations/pt.ts \
  apps/web/lib/i18n/translations/te.ts \
  apps/web/lib/i18n/translations/types.ts \
  apps/web/lib/i18n/translations/zh.ts \
  apps/web/public/.well-known/apple-app-site-association \
  apps/web/public/.well-known/assetlinks.json

# Inspect staged diff & hygiene before committing
git diff --cached --stat
git diff --cached --check
git diff --cached | grep -E "sk_live_|rk_live_|rzp_live_|AKIA|BEGIN .*PRIVATE KEY" || echo "NO_SECRETS_STAGED"

git commit -m "feat(web): complete certificates/sandbox UI, messaging DM UI, safety appeals, SEO, i18n, and demo isolation"
```

### Commit Group C — DB Docs & Launch Documentation (`22` Exact Files)
- **Purpose:** Updated `packages/db/migrations/README.md` (`001`–`019`), Phase 5–8 handoff/staging/sync/ops docs, GH013 owner-review evidence doc, master checklist, and final local acceptance & sync readiness reports. *(Note: `.env.staging.template` was also updated locally and is excluded from Git by `.gitignore`.)*

```bash
git add \
  packages/db/migrations/README.md \
  docs/launch/LEARNOVA_FINAL_LAUNCH_RISK_REGISTER.md \
  docs/launch/LEARNOVA_FINAL_LOCAL_ACCEPTANCE_REPORT.md \
  docs/launch/LEARNOVA_FINAL_PUBLIC_EXPERIENCE_REPORT.md \
  docs/launch/LEARNOVA_FINAL_SYNC_READINESS_REPORT.md \
  docs/launch/LEARNOVA_GH013_OWNER_REVIEW.md \
  docs/launch/LEARNOVA_MASTER_COMPLETION_REPORT.md \
  docs/launch/LEARNOVA_MASTER_PROJECT_CHECKLIST.md \
  docs/launch/LEARNOVA_OPS_ALERT_DEFINITIONS.md \
  docs/launch/LEARNOVA_PHASE_5_OWNER_HANDOFF.md \
  docs/launch/LEARNOVA_PHASE_6_2_SYNC_EXECUTION.md \
  docs/launch/LEARNOVA_PHASE_6_FINAL_ACCEPTANCE.md \
  docs/launch/LEARNOVA_PHASE_6_GIT_SYNC_HANDOFF.md \
  docs/launch/LEARNOVA_PHASE_7_2_REMOTE_RECOVERY_REPORT.md \
  docs/launch/LEARNOVA_PHASE_7_STAGING_ACCEPTANCE_MATRIX.md \
  docs/launch/LEARNOVA_PHASE_7_STAGING_EXECUTION.md \
  docs/launch/LEARNOVA_PHASE_8_FINAL_ACCEPTANCE_REPORT.md \
  docs/launch/LEARNOVA_PHASE_8_PREPARATION_REPORT.md \
  docs/launch/LEARNOVA_PHASE_8_STAGING_MASTER_EXECUTION.md \
  docs/launch/LEARNOVA_PHASE_9_LAUNCH_ORCHESTRATION_REPORT.md \
  docs/launch/LEARNOVA_REMAINING_OWNER_ACTIONS.md \
  docs/launch/LEARNOVA_REMOTE_CI_ACCEPTANCE_READINESS.md

# Inspect staged diff & hygiene before committing
git diff --cached --stat
git diff --cached --check

git commit -m "docs(launch): add Phase 5-6 handoff, remote CI acceptance, and sync execution docs"
```

---

## 4. Post-Commit & Protected Push Procedure

```bash
# Confirm clean working tree and expected 12 ahead commits (9 prior + 3 new)
git status -sb
git log --oneline origin/main..HEAD

# Normal protected push (NEVER --force)
git push origin main

# Confirm remote main matches local HEAD
git ls-remote origin refs/heads/main
git rev-parse HEAD
```

---

## 5. Remote GitHub Actions Verification
After `git push origin main` succeeds, inspect GitHub Actions on the exact pushed commit SHA:
1. **`.github/workflows/db-schema-drift.yml`:** Confirm real **PostgreSQL 16** applies migrations `001`–`019` and passes `postgres-concurrency-gate.mjs` Tests 1–5 + `@platform/db` Vitest.
2. **`.github/workflows/api-container.yml`:** Confirm Docker image build, `/health` HTTP `200`, and `SIGTERM` shutdown behavior.
3. **Record Evidence:** Capture workflow run URLs, commit SHA, and pass/fail status before starting hosted staging provisioning.

---

## 6. Concise Owner Execution Checklist
- [ ] Pre-flight `git fetch origin` confirms `main` @ `7181fca91779003e3cdfbb0266527c78f1d17181` and `origin/main` @ `babc51c654dfa3648f077c53df243b9f8116f5ee` (`9` ahead, `0` behind).
- [ ] GH013 test-fixture exception reviewed and approved on GitHub.
- [ ] Commit Group A (`18` API files) staged explicitly, checked (`git diff --cached --check`), and committed.
- [ ] Commit Group B (`31` Web files) staged explicitly, checked (`git diff --cached --check`), and committed.
- [ ] Commit Group C (`22` Docs files) staged explicitly, checked (`git diff --cached --check`), and committed.
- [ ] `git status -sb` is clean (`12` ahead, `0` behind), then `git push origin main` succeeds without `--force`.
- [ ] GitHub Actions `db-schema-drift.yml` (PG16) and `api-container.yml` verified green on the pushed SHA.
