# Learnova — Phase 15 Owner Execution Handoff

**Current Branch:** `reconstruct/gh013-clean` @ `6353f6c45e9d5d8df408138bc22f4c4d0ec6a870` (`15` ahead / `0` behind `origin/main`).
**Preserved Refs:** `main` and `backup/pre-gh013-remediation` at `e6aafa9a423a781675eab2b1d23357179aed504e`.

---

## 1. Recommended 3-Commit Grouping & Protected Push

```bash
cd /home/noush/global-learning-ecosystem
git status -sb
git diff --check

# Commit 1: API, Founder MFA/pin, P3 safety & worker telemetry
git add \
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
  apps/api/src/worker.ts
git diff --cached --check
git commit -m "fix(api): align P3 audit logs, forward RLS tokens, harden Founder pin/aal2, and add worker telemetry"

# Commit 2: Web public pages, appeals UI, focus traps, telemetry & load script
git add \
  apps/web/app/about/page.tsx \
  apps/web/app/contact/page.tsx \
  apps/web/app/cookies/page.tsx \
  apps/web/app/global-error.tsx \
  apps/web/app/page.tsx \
  apps/web/app/profile/safety/page.tsx \
  apps/web/app/public-routes.spec.ts \
  apps/web/app/robots.ts \
  apps/web/app/sitemap.ts \
  apps/web/app/support/page.tsx \
  apps/web/components/layout/public-header.tsx \
  apps/web/components/layout/sidebar.tsx \
  apps/web/components/ui/dialog.tsx \
  apps/web/components/ui/drawer.tsx \
  apps/web/components/ui/focus-trap.ts \
  apps/web/components/ui/focus-trap.spec.ts \
  scripts/load/staging-smoke-load.js \
  scripts/load/README.md
git diff --cached --check
git commit -m "feat(web): add trust/support pages, modal focus traps, appeals separation, and bounded k6 script"

# Commit 3: Staging template, gitignore exception & launch docs
git add \
  .gitignore \
  .env.staging.template \
  docs/launch/LEARNOVA_PHASE_8_STAGING_MASTER_EXECUTION.md \
  docs/launch/LEARNOVA_REMAINING_OWNER_ACTIONS.md \
  docs/launch/LEARNOVA_PHASE_13_BULK_EXECUTION_REPORT.md \
  docs/launch/LEARNOVA_PHASE_13_MASTER_LAUNCH_CHECKLIST.md \
  docs/launch/LEARNOVA_PHASE_13_OWNER_HANDOFF.md \
  docs/launch/LEARNOVA_PHASE_14_BULK_EXECUTION_REPORT.md \
  docs/launch/LEARNOVA_PHASE_14_NEXT_EXECUTION_PLAN.md \
  docs/launch/LEARNOVA_PHASE_14_REMAINING_BLOCKERS.md \
  docs/launch/LEARNOVA_PHASE_14_STAGING_ACCEPTANCE_EVIDENCE.md \
  docs/launch/LEARNOVA_PHASE_15_RELEASE_SYNCHRONIZATION_REPORT.md \
  docs/launch/LEARNOVA_PHASE_15_OWNER_EXECUTION_HANDOFF.md \
  docs/launch/LEARNOVA_PHASE_15_STAGING_ACTIVATION_MATRIX.md \
  docs/launch/LEARNOVA_PHASE_15_CRITICAL_PATH.md
git diff --cached --check
git commit -m "docs(launch): track .env.staging.template and add Phase 13-15 launch handoff package"

# Protected fast-forward push (NEVER --force)
git push origin reconstruct/gh013-clean:main

# Verify remote SHA & fast-forward local main
git fetch origin
git rev-parse reconstruct/gh013-clean origin/main
git checkout main && git merge --ff-only origin/main
```

## 2. GH013, Branch Protection & Recovery Guidance
- The historical GH013 fixture in `env-validation.spec.ts:152-153` was sanitized in `reconstruct/gh013-clean` (`8669f9a1f9e537017414ddb20b8f40f36ad3d812`, `0` secret-scan hits). Never bypass Push Protection or use `--force`.
- If a rollback of local branch pointer is ever needed, `backup/pre-gh013-remediation` remains preserved at `e6aafa9a423a781675eab2b1d23357179aed504e`.

## 3. Post-Push Remote CI & Owner-Only Staging Sequence
1. Verify GitHub Actions on the pushed SHA: `db-schema-drift.yml`, `api-container.yml`, and `staging.yml`.
2. Provision 10 staging services (`.env.staging.template`), set `staging` GitHub Environment & `vars.PLAYWRIGHT_BASE_URL`, populate vaults (including Upstash server vars in Vercel).
3. Enable Supabase Pro PITR + snapshot → apply `001`–`020` (`psql "$STAGING_DB_URL" -v ON_ERROR_STOP=1`) → verify RLS & `SECURITY DEFINER`.
4. Register Founder account → enroll TOTP MFA (`aal2`) → run offline `018` `UPDATE public.profiles SET role = 'FOUNDER'` → pin `FOUNDER_USER_ID`.
5. Run `STG-01`–`STG-20` + `scripts/load/staging-smoke-load.js` → switch `CSP_MODE=enforce` → complete PITR restore drill.
