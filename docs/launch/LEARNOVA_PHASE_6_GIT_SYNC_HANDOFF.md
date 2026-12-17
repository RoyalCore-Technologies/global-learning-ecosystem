# Learnova — Phase 6 Final Git Synchronization Handoff

**Repository:** `/home/noush/global-learning-ecosystem`
**Branch:** `main`
**Local HEAD:** `7181fca91779003e3cdfbb0266527c78f1d17181`
**Remote `origin/main`:** `babc51c654dfa3648f077c53df243b9f8116f5ee`
**Ahead / Behind:** `9` ahead, `0` behind (zero remote divergence)

---

## 1. Initial & Final Git State
- **Initial Phase 6 State:** `15` modified tracked files, `7` untracked files (`22` entries, including `LEARNOVA_REMOTE_CI_ACCEPTANCE_READINESS.md`), `0` deleted files.
- **Final Phase 6 State:** `15` modified tracked files, `8` untracked files (`23` entries, adding `LEARNOVA_PHASE_6_GIT_SYNC_HANDOFF.md`), `0` deleted files.
- **Preservation:** Zero commits, pushes, resets, cleans, stashes, rebases, or history rewrites occurred.

---

## 2. Exact File-by-File Manifest (`23` Worktree Entries)

### Modified Tracked Files (`15`)
1. `apps/api/src/creator-eligibility/creator-eligibility.service.ts` *(Phase 3)* — Compensating cleanup deleting orphaned `PENDING` `creator_verification_requests` row if `profiles` update fails or matches `0` rows.
2. `apps/api/src/moderation/moderation.service.ts` *(Phase 3)* — Bounds `getReportsQueue` pagination with `normalizePagination()`.
3. `apps/api/src/profiles/profiles.service.ts` *(Phase 3)* — Bounds `getFollowers` and `getFollowing` pagination with `normalizePagination()`.
4. `apps/web/app/demo/page.tsx` *(Phase 3)* — Redirects `/demo` to `/` and skips `enableDemoMode()` when `NEXT_PUBLIC_ENABLE_DEMO_MODE=false`.
5. `apps/web/components/layout/public-header.tsx` *(Phase 3)* — Hides `/demo` CTA when `NEXT_PUBLIC_ENABLE_DEMO_MODE=false`.
6. `apps/api/src/courses/courses.controller.ts` *(Phase 4)* — Adds `POST /courses/lessons/:lessonId/code-lab/evaluate`.
7. `apps/api/src/courses/courses.module.ts` *(Phase 4)* — Registers `CodeSandboxService`.
8. `apps/api/src/enrollments/enrollments.controller.ts` *(Phase 4)* — Adds `GET /courses/:id/certificate` and `GET /courses/certificates/verify`.
9. `apps/api/src/enrollments/enrollments.service.ts` *(Phase 4)* — Adds HMAC-SHA256 idempotent certificate issuance & verification (`progress_percentage >= 100` gate).
10. `apps/api/src/messages/messages.service.ts` *(Phase 4)* — Enriches `listConversations` with latest message previews.
11. `apps/web/app/communities/create/page.tsx` *(Phase 4)* — Validates `minAge >= 13` and persists wizard metadata into `description`.
12. `apps/web/app/creator/page.tsx` *(Phase 4)* — Restricts `?channel=` deep-link modal to matching owned channel.
13. `apps/web/app/messages/page.tsx` *(Phase 4)* — Adds New DM UI (`POST messages/conversations/direct`) and renders message previews.
14. `apps/web/app/profile/safety/page.tsx` *(Phase 4)* — Adds My Submitted Reports & Appeals UI (`reports/me/submitted`, `reports/:id/appeal`).
15. `apps/web/app/courses/[id]/page.tsx` *(Phase 5)* — Wires `View Certificate` (`courses/:id/certificate`) and `Run Sandbox` (`courses/lessons/:id/code-lab/evaluate`).

### Untracked New Files (`8`)
1. `apps/api/src/creator-eligibility/creator-verification-rollback.spec.ts` *(Phase 3)* — Regression test (`1` test) for compensating `PENDING` cleanup.
2. `apps/api/src/courses/code-sandbox.service.ts` *(Phase 4/5)* — Isolated HTTP sandbox boundary (`CODE_SANDBOX_REQUIRED=true` fail-closed, `healthCheck()`, zero in-process execution).
3. `apps/api/src/courses/code-sandbox.service.spec.ts` *(Phase 4/5)* — Regression tests (`2` tests) for fail-closed sandbox & `healthCheck()`.
4. `apps/api/src/courses/dto/evaluate-code-lab.dto.ts` *(Phase 4)* — Validated Code Lab evaluation DTO.
5. `apps/api/src/enrollments/certificates.spec.ts` *(Phase 4)* — Regression tests (`2` tests) for certificate issuance & verification.
6. `docs/launch/LEARNOVA_PHASE_5_OWNER_HANDOFF.md` *(Phase 5)* — Consolidated Phase 5 owner handoff & future `020` / sandbox specs.
7. `docs/launch/LEARNOVA_REMOTE_CI_ACCEPTANCE_READINESS.md` *(Post-Phase 5)* — Remote CI acceptance criteria & 14-step staging sequence.
8. `docs/launch/LEARNOVA_PHASE_6_GIT_SYNC_HANDOFF.md` *(Phase 6)* — This final Git synchronization handoff manifest.

---

## 3. GH013 Finding Analysis (Owner Review Required)
- **Historical Commit:** `982c669c919ee4e92ed11be124ceed24bdd81326`
- **Location:** `apps/api/src/config/env-validation.spec.ts:152`
- **Evidence:** Located inside `describe('validatePaymentEnvironment', ...)` (`it('passes when valid production credentials are provided for active providers')`), testing that production mode accepts non-test Stripe key formats. The value is strictly a synthetic unit-test fixture, not a live Stripe credential.
- **Official Review URL:** `https://github.com/RoyalCore-Technologies/global-learning-ecosystem/security/secret-scanning/unblock-secret/3NZ8LxoVHMzvF6BOFGfrc1ah6dV`

---

## 4. Secret Scan & Diff Hygiene
- Worktree secret scan: **`NONE_FOUND`** across all `23` files.
- `git diff --check`: Exit `0` (zero whitespace errors).

---

## 5. Test & Build Results
- `node scripts/db/verify-migrations.mjs`: **`PASS`** (`19` forward `001`–`019`, `9` rollbacks `011`–`019`, `SECURITY DEFINER` `search_path` verified)
- `tsc --noEmit` (`@platform/api`, `@platform/web`, `@platform/db`): **`PASS`**
- `pnpm lint`: **`PASS`** (`3/3` tasks; `0` errors, `14` pre-existing unused-var warnings in `.spec.ts` files)
- `NEXT_PUBLIC_ENABLE_DEMO_MODE=false pnpm build`: **`PASS`** (`5/5` tasks)
- `pnpm test` (`@platform/types` `5`/`38`, `@platform/api` `52`/`499`, `@platform/web` `50`/`305`, `@platform/db` PGlite `17`/`124`): **`124` test files, `966` tests passed, `0` failed, `0` skipped**
- Workflow YAML validation (`.github/workflows/api-container.yml`, `db-schema-drift.yml`, `staging.yml`): **`PASS`** (`3/3` valid)
- Real PostgreSQL 16 CI & live staging E2E: **`NOT RUN`** / **`BLOCKED`** (pending push & external provisioning).

---

## 6. Recommended Commit Grouping & Exact Paths
1. **Commit A (`feat(api): add certificates, isolated code-sandbox boundary, message previews, and pagination hardening`):**
   - `apps/api/src/courses/courses.controller.ts`
   - `apps/api/src/courses/courses.module.ts`
   - `apps/api/src/courses/code-sandbox.service.ts`
   - `apps/api/src/courses/code-sandbox.service.spec.ts`
   - `apps/api/src/courses/dto/evaluate-code-lab.dto.ts`
   - `apps/api/src/creator-eligibility/creator-eligibility.service.ts`
   - `apps/api/src/creator-eligibility/creator-verification-rollback.spec.ts`
   - `apps/api/src/enrollments/enrollments.controller.ts`
   - `apps/api/src/enrollments/enrollments.service.ts`
   - `apps/api/src/enrollments/certificates.spec.ts`
   - `apps/api/src/messages/messages.service.ts`
   - `apps/api/src/moderation/moderation.service.ts`
   - `apps/api/src/profiles/profiles.service.ts`
2. **Commit B (`feat(web): complete certificates/sandbox UI, messaging DM UI, safety appeals, community persistence, and demo isolation`):**
   - `apps/web/app/communities/create/page.tsx`
   - `apps/web/app/courses/[id]/page.tsx`
   - `apps/web/app/creator/page.tsx`
   - `apps/web/app/demo/page.tsx`
   - `apps/web/app/messages/page.tsx`
   - `apps/web/app/profile/safety/page.tsx`
   - `apps/web/components/layout/public-header.tsx`
3. **Commit C (`docs(launch): add Phase 5-6 handoff and remote CI acceptance readiness docs`):**
   - `docs/launch/LEARNOVA_PHASE_5_OWNER_HANDOFF.md`
   - `docs/launch/LEARNOVA_REMOTE_CI_ACCEPTANCE_READINESS.md`
   - `docs/launch/LEARNOVA_PHASE_6_GIT_SYNC_HANDOFF.md`

---

## 7. Owner-Only Approval Requirements & Exact Next Synchronization Action
1. Review the `23`-file manifest above.
2. Inspect `apps/api/src/config/env-validation.spec.ts:152` and approve the GH013 test-fixture exception (`"It's used in tests"`) on GitHub.
3. Stage and commit the 3 groups above, then run `git push origin main` (no `--force`).
4. Verify GitHub Actions runs for `.github/workflows/db-schema-drift.yml` (real PostgreSQL 16) and `.github/workflows/api-container.yml`.

---

## 8. Newly Discovered Blockers
None — all local code, tests, builds, workflows, and secret scans are clean.
