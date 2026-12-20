# Learnova — Phase 13 Owner Handoff & Authorization Guide

**Repository:** `/home/noush/global-learning-ecosystem`
**Current Branch:** `reconstruct/gh013-clean` @ `6353f6c45e9d5d8df408138bc22f4c4d0ec6a870` (`15` ahead / `0` behind `origin/main` @ `babc51c654dfa3648f077c53df243b9f8116f5ee`)
**Preserved Refs:** `main` and `backup/pre-gh013-remediation` at `e6aafa9a423a781675eab2b1d23357179aed504e`

---

## 1. Engineering Prep Completed vs. Owner-Only Actions

| Scope | Engineering Prep (Done Locally) | Owner-Only Actions (Required) |
| :--- | :--- | :--- |
| **Git & GH013** | Reconstructed clean 15-commit history (`reconstruct/gh013-clean`), fixed Phase 8/10/11/12/13 files, verified `0` secret-scan hits and `git diff --check` | Review `28` worktree entries, commit, run `git push origin reconstruct/gh013-clean:main`, fast-forward local `main` |
| **Remote CI** | Validated `.github/workflows/{db-schema-drift,api-container,staging}.yml` | Verify all 3 workflows pass on GitHub after push; configure `staging` Environment & `vars.PLAYWRIGHT_BASE_URL` |
| **Cloud & Billing** | Documented all 10 services & env vars in `.env.staging.template` (real `.env*` remain gitignored) | Create isolated staging accounts, approve billing, populate platform vaults (never commit secrets) |
| **DB & Founder** | Verified `001`–`020` + `011`–`020` rollbacks locally; implemented `FOUNDER_USER_ID` UUID pin, `aal2` check, and least-privilege separation | Enable Supabase PITR, apply `001`–`020`, register Founder, enroll TOTP MFA, run offline `018` `UPDATE`, pin `FOUNDER_USER_ID` |
| **Governance & Payments** | Kept `NEXT_PUBLIC_ENABLE_DEMO_MODE=false`, `PAYMENT_MODE=sandbox`, `can_receive_payouts=false` | Legal sign-off (`/privacy`, `/terms`), native-speaker review (9 locales), live PSP onboarding/KYC/tax approval |

---

## 2. Workstream A — Exact Owner Git Synchronization Commands

### Step 1: Review the Working Tree (`22` Modified + `6` Untracked Entries)
- **Phase 8:** `.gitignore`, `docs/launch/LEARNOVA_PHASE_8_STAGING_MASTER_EXECUTION.md`, `docs/launch/LEARNOVA_REMAINING_OWNER_ACTIONS.md`, `.env.staging.template`
- **Phase 10–11 API:** `apps/api/src/ai/ai.service.ts`, `apps/api/src/auth/founder-pin.util.ts`, `apps/api/src/auth/founder.guard.spec.ts`, `apps/api/src/auth/guards/founder.guard.ts`, `apps/api/src/auth/jwt.strategy.ts`, `apps/api/src/moderation/guards/admin.guard.ts`, `apps/api/src/moderation/moderation.controller.ts`, `apps/api/src/moderation/moderation.service.spec.ts`, `apps/api/src/moderation/moderation.service.ts`, `apps/api/src/monetization/monetization.service.ts`, `apps/api/src/profiles/profiles.service.ts`, `apps/api/src/safety/phase10-prestaging-fixes.spec.ts`, `apps/api/src/safety/safety.controller.ts`, `apps/api/src/safety/safety.service.spec.ts`, `apps/api/src/safety/safety.service.ts`
- **Phase 10 Web & Load:** `apps/web/app/page.tsx`, `apps/web/app/profile/safety/page.tsx`, `apps/web/components/layout/public-header.tsx`, `apps/web/components/layout/sidebar.tsx`, `apps/web/components/ui/dialog.tsx`, `apps/web/components/ui/drawer.tsx`, `apps/web/components/ui/focus-trap.ts`, `apps/web/components/ui/focus-trap.spec.ts`, `scripts/load/staging-smoke-load.js`, `scripts/load/README.md`
- **Phase 13 Docs:** `docs/launch/LEARNOVA_PHASE_13_BULK_EXECUTION_REPORT.md`, `docs/launch/LEARNOVA_PHASE_13_OWNER_HANDOFF.md`, `docs/launch/LEARNOVA_PHASE_13_MASTER_LAUNCH_CHECKLIST.md`

### Step 2: Stage, Verify & Commit on `reconstruct/gh013-clean`
```bash
cd /home/noush/global-learning-ecosystem
git status -sb
git diff --check

# Stage reviewed changes explicitly (never commit real .env* files)
git add .gitignore .env.staging.template \
  apps/api/src/ai/ai.service.ts \
  apps/api/src/auth/founder-pin.util.ts \
  apps/api/src/auth/founder.guard.spec.ts \
  apps/api/src/auth/guards/founder.guard.ts \
  apps/api/src/auth/jwt.strategy.ts \
  apps/api/src/moderation/guards/admin.guard.ts \
  apps/api/src/moderation/moderation.controller.ts \
  apps/api/src/moderation/moderation.service.spec.ts \
  apps/api/src/moderation/moderation.service.ts \
  apps/api/src/monetization/monetization.service.ts \
  apps/api/src/profiles/profiles.service.ts \
  apps/api/src/safety/phase10-prestaging-fixes.spec.ts \
  apps/api/src/safety/safety.controller.ts \
  apps/api/src/safety/safety.service.spec.ts \
  apps/api/src/safety/safety.service.ts \
  apps/web/app/page.tsx \
  apps/web/app/profile/safety/page.tsx \
  apps/web/components/layout/public-header.tsx \
  apps/web/components/layout/sidebar.tsx \
  apps/web/components/ui/dialog.tsx \
  apps/web/components/ui/drawer.tsx \
  apps/web/components/ui/focus-trap.ts \
  apps/web/components/ui/focus-trap.spec.ts \
  scripts/load/staging-smoke-load.js \
  scripts/load/README.md \
  docs/launch/LEARNOVA_PHASE_8_STAGING_MASTER_EXECUTION.md \
  docs/launch/LEARNOVA_REMAINING_OWNER_ACTIONS.md \
  docs/launch/LEARNOVA_PHASE_13_BULK_EXECUTION_REPORT.md \
  docs/launch/LEARNOVA_PHASE_13_OWNER_HANDOFF.md \
  docs/launch/LEARNOVA_PHASE_13_MASTER_LAUNCH_CHECKLIST.md

git diff --cached --stat
git diff --cached --check
git commit -m "feat(launch): harden P3 safety, Founder pin/MFA, staging config, and Phase 13 launch package"
```

### Step 3: Protected Fast-Forward Push & Remote Verification
```bash
# Normal protected push (NEVER --force)
git push origin reconstruct/gh013-clean:main

# After push succeeds, verify remote & update local main
git fetch origin
git rev-parse reconstruct/gh013-clean
git rev-parse origin/main
git checkout main && git merge --ff-only origin/main
```
Then inspect **GitHub → Actions** on the pushed SHA for:
1. `Database Schema-Drift & PostgreSQL Concurrency Gate` (`db-schema-drift.yml`)
2. `API Container CI` (`api-container.yml`)
3. `Learnova Staging CI/CD Pipeline` (`staging.yml`, via `workflow_dispatch` or `staging` branch)

---

## 3. Owner-Only Cloud, Database, Founder & Governance Sequence
1. **Provision 10 Staging Services** (`.env.staging.template`) & populate server vaults (`SUPABASE_SERVICE_ROLE_KEY`, `FOUNDER_USER_ID`, `CERTIFICATE_SIGNING_SECRET`, `UPSTASH_REDIS_*` in API/Worker + Vercel server env, R2, ClamAV, Resend, Sentry, Code Lab).
2. **Hosted DB (`001`–`020`):** Enable Supabase Pro PITR + snapshot → run `psql "$STAGING_DB_URL" -v ON_ERROR_STOP=1` on `001`–`020` → verify RLS & `SECURITY DEFINER`.
3. **Founder + MFA Bootstrap:** Register owner account → enroll TOTP MFA (`aal2`) → run offline `018` `UPDATE public.profiles SET role = 'FOUNDER'` → pin `FOUNDER_USER_ID` in API/Worker vaults.
4. **Staging Acceptance & PITR Drill:** Execute all 20 items in `LEARNOVA_PHASE_13_MASTER_LAUNCH_CHECKLIST.md` + `scripts/load/staging-smoke-load.js` → switch `CSP_MODE=enforce` → complete PITR restore drill.
5. **Pre-Public-Launch Governance:** Legal counsel review (`/privacy`, `/terms`, minors/DPDP/COPPA/GDPR) and native-speaker review (9 locales).
