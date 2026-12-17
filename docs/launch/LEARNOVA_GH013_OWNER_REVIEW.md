# Learnova — GH013 Owner Review Evidence & Post-Approval Sync Handoff

**Repository:** `RoyalCore-Technologies/global-learning-ecosystem` (`/home/noush/global-learning-ecosystem`)
**Status:** `BLOCKED` — Pending Authorized Repository Owner Review on GitHub

---

## 1. Finding Location & Historical Commit
- **GitHub Error:** `GH013: Repository rule violations found` (Push Protection — Stripe Secret Key pattern)
- **Historical Commit:** `982c669c919ee4e92ed11be124ceed24bdd81326` (`Sat Nov 28 16:34:33 2026 +0000` — `chore(recovery): checkpoint Phase H-N integrations, security fixes, and master roadmap`)
- **File & Line:** `apps/api/src/config/env-validation.spec.ts:152` (paired with `whsec_[REDACTED]` on line `153`)
- **Official GitHub Review URL:**
  `https://github.com/RoyalCore-Technologies/global-learning-ecosystem/security/secret-scanning/unblock-secret/3NZ8LxoVHMzvF6BOFGfrc1ah6dV`

---

## 2. Why GitHub Blocked the Push
GitHub Secret Scanning Push Protection inspects every commit reachable from the pushed branch (`main` is `9` commits ahead of `origin/main`, including `982c669`). Line `152` of `apps/api/src/config/env-validation.spec.ts` contains a string matching Stripe's `sk_live_*` format, triggering `GH013` before `origin/main` can accept the push.

---

## 3. Redacted Test-Only Usage Evidence
In commit `982c669`, lines `148`–`160` of `apps/api/src/config/env-validation.spec.ts` are strictly inside a Vitest unit test:
- **Test Case:** `it('passes when valid production credentials are provided for active providers', ...)`
- **Inputs Passed to `validatePaymentEnvironment(env)`:**
  - `NODE_ENV: 'production'`
  - `ACTIVE_PAYMENT_PROVIDERS: 'STRIPE'`
  - `STRIPE_SECRET_KEY: 'sk_live_[REDACTED]'` (line `152`)
  - `STRIPE_WEBHOOK_SECRET: 'whsec_[REDACTED]'` (line `153`)
- **Execution Behavior:** `validatePaymentEnvironment()` performs offline string/prefix/length checks only; it makes zero network calls, does not instantiate a Stripe SDK client, and is never imported by production runtime code.

---

## 4. Objective Risk Assessment & Uncertainty
- **Indicators of Synthetic Test Fixture:** Located exclusively inside a `*.spec.ts` unit test asserting validation rules (`sk_live_*` prefix + minimum length), alongside obviously synthetic sibling fixtures (`rzp_live_real_merchant_key_id_123`).
- **Objective Uncertainty:** Static file inspection cannot prove with 100% certainty whether the string on line `152` was typed manually as a synthetic fixture or copied from a real Stripe dashboard. Therefore, this document does **not** claim it is harmless without owner confirmation.

---

## 5. Safe Owner-Review Options (Never Bypass or Rewrite History)
1. **Option A — Confirm Synthetic Test Fixture (Recommended if confirmed):**
   - Open the official GitHub review URL above, inspect line `152` in `apps/api/src/config/env-validation.spec.ts`, and if you confirm it is a synthetic test fixture, select **"It's used in tests"** to approve the specific finding.
2. **Option B — If Ever a Real Stripe Key:**
   - Immediately **revoke/roll the key** in the Stripe Dashboard first, then mark the finding as **Revoked** in GitHub's review UI.
3. **Prohibited Actions:** Never disable Secret Scanning, never force-push, and never rewrite Git history (`git rebase` / `filter-repo`) without explicit owner governance.

---

## 6. Post-Approval Synchronization Checklist (Owner-Executed)
Once GH013 is approved on GitHub, execute in order from `/home/noush/global-learning-ecosystem`:

1. **Pre-Flight Check:**
   - `git fetch origin` -> confirm `main` @ `7181fca91779003e3cdfbb0266527c78f1d17181` and `origin/main` @ `babc51c654dfa3648f077c53df243b9f8116f5ee` (`9` ahead, `0` behind), and `git diff --cached --name-only` is empty.
2. **Explicit 3-Group Commits (`docs/launch/LEARNOVA_PHASE_6_2_SYNC_EXECUTION.md`):**
   - **Commit Group A (`17` API files):** `feat(api): add certificates, isolated code-sandbox boundary, message previews, and pagination hardening`
   - **Commit Group B (`28` Web files):** `feat(web): complete certificates/sandbox UI, messaging DM UI, safety appeals, SEO, i18n, and demo isolation`
   - **Commit Group C (`17` DB/Launch Docs files):** `docs(launch): add Phase 5-6 handoff, remote CI acceptance, and sync execution docs`
   - *(Note: `docs/launch/LEARNOVA_GH013_OWNER_REVIEW.md` was added after the 62-file manifest lock; stage it explicitly alongside Group C or in a follow-up docs commit if desired.)*
3. **Protected Push:**
   - `git push origin main` (normal protected push, never `--force`), then confirm `git ls-remote origin refs/heads/main` matches `git rev-parse HEAD`.
4. **Remote CI Acceptance:**
   - Verify `.github/workflows/db-schema-drift.yml` (PG16 `001`–`019` + concurrency tests `1`–`5`), `.github/workflows/api-container.yml` (`/health` `200`, `SIGTERM`), and `.github/workflows/staging.yml` (`NEXT_PUBLIC_ENABLE_DEMO_MODE=false`) pass on the pushed SHA.
5. **Phase 8 Staging Handoff:**
   - Proceed immediately to `docs/launch/LEARNOVA_PHASE_8_STAGING_MASTER_EXECUTION.md` and `docs/launch/LEARNOVA_PHASE_7_STAGING_ACCEPTANCE_MATRIX.md`.
