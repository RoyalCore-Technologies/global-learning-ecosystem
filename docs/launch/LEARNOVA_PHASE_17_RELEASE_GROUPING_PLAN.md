# Learnova — Phase 17 Release Grouping Plan

**Target Branch:** `reconstruct/gh013-clean` (`6353f6c45e9d5d8df408138bc22f4c4d0ec6a870`)
**Total Intended Files:** `53` (`27` modified tracked + `26` untracked including Phase 17 docs). **Zero omitted, zero generated, zero secrets.**

---

## Group 1 — API Security, Founder Pin/MFA, P3 Safety & Worker Telemetry (`16` files)
- `apps/api/src/ai/ai.service.ts`
- `apps/api/src/auth/founder-pin.util.ts`
- `apps/api/src/auth/founder.guard.spec.ts`
- `apps/api/src/auth/guards/founder.guard.ts`
- `apps/api/src/auth/jwt.strategy.ts`
- `apps/api/src/moderation/guards/admin.guard.ts`
- `apps/api/src/moderation/moderation.controller.ts`
- `apps/api/src/moderation/moderation.service.spec.ts`
- `apps/api/src/moderation/moderation.service.ts`
- `apps/api/src/monetization/monetization.service.ts`
- `apps/api/src/profiles/profiles.service.ts`
- `apps/api/src/safety/phase10-prestaging-fixes.spec.ts`
- `apps/api/src/safety/safety.controller.ts`
- `apps/api/src/safety/safety.service.spec.ts`
- `apps/api/src/safety/safety.service.ts`
- `apps/api/src/worker.ts`

**Proposed commit message:** `fix(api): align P3 audit logs, forward RLS tokens, harden Founder pin/aal2, and add worker telemetry`

---

## Group 2 — Web Trust Pages, Appeals UI, Focus Traps, Telemetry & Load Script (`18` files)
- `apps/web/app/about/page.tsx`
- `apps/web/app/contact/page.tsx`
- `apps/web/app/cookies/page.tsx`
- `apps/web/app/global-error.tsx`
- `apps/web/app/page.tsx`
- `apps/web/app/profile/safety/page.tsx`
- `apps/web/app/public-routes.spec.ts`
- `apps/web/app/robots.ts`
- `apps/web/app/sitemap.ts`
- `apps/web/app/support/page.tsx`
- `apps/web/components/layout/public-header.tsx`
- `apps/web/components/layout/sidebar.tsx`
- `apps/web/components/ui/dialog.tsx`
- `apps/web/components/ui/drawer.tsx`
- `apps/web/components/ui/focus-trap.ts`
- `apps/web/components/ui/focus-trap.spec.ts`
- `scripts/load/README.md`
- `scripts/load/staging-smoke-load.js`

**Proposed commit message:** `feat(web): add trust/support pages, modal focus traps, appeals separation, and bounded k6 script`

---

## Group 3 — Staging Template, `.gitignore` Exception & Launch Docs (`19` files)
- `.gitignore`
- `.env.staging.template`
- `docs/launch/LEARNOVA_PHASE_8_STAGING_MASTER_EXECUTION.md`
- `docs/launch/LEARNOVA_REMAINING_OWNER_ACTIONS.md`
- `docs/launch/LEARNOVA_PHASE_13_BULK_EXECUTION_REPORT.md`
- `docs/launch/LEARNOVA_PHASE_13_MASTER_LAUNCH_CHECKLIST.md`
- `docs/launch/LEARNOVA_PHASE_13_OWNER_HANDOFF.md`
- `docs/launch/LEARNOVA_PHASE_14_BULK_EXECUTION_REPORT.md`
- `docs/launch/LEARNOVA_PHASE_14_NEXT_EXECUTION_PLAN.md`
- `docs/launch/LEARNOVA_PHASE_14_REMAINING_BLOCKERS.md`
- `docs/launch/LEARNOVA_PHASE_14_STAGING_ACCEPTANCE_EVIDENCE.md`
- `docs/launch/LEARNOVA_PHASE_15_CRITICAL_PATH.md`
- `docs/launch/LEARNOVA_PHASE_15_OWNER_EXECUTION_HANDOFF.md`
- `docs/launch/LEARNOVA_PHASE_15_RELEASE_SYNCHRONIZATION_REPORT.md`
- `docs/launch/LEARNOVA_PHASE_15_STAGING_ACTIVATION_MATRIX.md`
- `docs/launch/LEARNOVA_PHASE_16_OWNER_SIMPLE_GUIDE.md`
- `docs/launch/LEARNOVA_PHASE_16_REMOTE_READINESS_REPORT.md`
- `docs/launch/LEARNOVA_PHASE_17_RECONCILIATION_REPORT.md`
- `docs/launch/LEARNOVA_PHASE_17_RELEASE_GROUPING_PLAN.md`

**Proposed commit message:** `docs(launch): track .env.staging.template and add Phase 13-17 launch handoff package`

---

## Exact Next Action (Owner-Authorized)
1. Stage & commit Groups 1, 2, and 3 in order on `reconstruct/gh013-clean` (`git diff --cached --check` before each commit).
2. Because the prior push timed out with **HTTP 408**, retry a normal protected fast-forward push with an increased HTTP buffer (no `--force`, no bypass):
   ```bash
   git -c http.postBuffer=524288000 push origin reconstruct/gh013-clean:main
   ```
3. Verify `origin/main` matches `reconstruct/gh013-clean`, fast-forward local `main`, and inspect the 3 GitHub Actions workflows (`db-schema-drift.yml`, `api-container.yml`, `staging.yml`).
