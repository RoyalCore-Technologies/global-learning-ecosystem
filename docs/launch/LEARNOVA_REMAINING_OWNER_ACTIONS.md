# Learnova — Remaining Owner-Only & External Actions

**Repository:** `/home/noush/global-learning-ecosystem` (`main` @ `7181fca91779003e3cdfbb0266527c78f1d17181`)

---

## 1. GH013 Resolution, Git Synchronization & Remote CI (Immediate First Gate)
1. **Resolve GH013 on GitHub (`INCONCLUSIVE` / `BLOCKED`):**
   - Review `docs/launch/LEARNOVA_GH013_OWNER_REVIEW.md` (commit `982c669c919ee4e92ed11be124ceed24bdd81326` -> `apps/api/src/config/env-validation.spec.ts:152`).
   - Open `https://github.com/RoyalCore-Technologies/global-learning-ecosystem/security/secret-scanning/unblock-secret/3NZ8LxoVHMzvF6BOFGfrc1ah6dV` and approve **"It's used in tests"** if confirmed synthetic (or revoke in Stripe first if ever real).
2. **Execute Exact 3-Group Commits & Protected Push (`docs/launch/LEARNOVA_PHASE_6_2_SYNC_EXECUTION.md`):**
   - Stage and verify Commit Group A (`18` API files), Commit Group B (`31` Web files), and Commit Group C (`22` DB/docs/launch files), then run `git push origin main` (never `--force`).
3. **Verify Remote GitHub Actions on the Pushed SHA:**
   - `.github/workflows/db-schema-drift.yml` (PostgreSQL 16 migrations `001`–`019` + concurrency tests `1`–`5`)
   - `.github/workflows/api-container.yml` (Docker build, `/health` `200`, `SIGTERM`)
   - `.github/workflows/staging.yml` (`NEXT_PUBLIC_ENABLE_DEMO_MODE=false`, `pnpm test`, `tsc`, `lint`)

## 2. Staging Cloud Provisioning, Vault Config & Billing Approval (`10` Services)
- Provision isolated staging accounts/projects per `docs/launch/LEARNOVA_PHASE_8_STAGING_MASTER_EXECUTION.md` (Supabase Pro `learnova-staging`, Upstash Redis, Cloudflare R2, ClamAV scanner, Resend verified domain, Sentry, Isolated Code Lab runner, API & Worker compute, Vercel Web, DNS/TLS).
- **Vault Config Note:** `.env.staging.template` now includes safe placeholders and `[PUBLIC]` vs `[SERVER-ONLY SECRET - VAULT]` markers for all required staging keys (including `SUPABASE_URL`, `CODE_SANDBOX_URL`, `CSP_MODE=report-only`, `ENABLE_BACKGROUND_QUEUES`, and `ENABLE_WEBHOOK_WORKER`). Replace all sanitized placeholders in the platform secret vaults (and set `APP_MODE=worker`, `ENABLE_WEBHOOK_WORKER=true`, `ENABLE_BACKGROUND_QUEUES=true` on the Worker service).

## 3. Hosted Migrations, Founder Bootstrap & Staging Acceptance
1. Enable Supabase PITR / pre-migration snapshot -> apply `packages/db/migrations/001`–`019` sequentially (`psql "$STAGING_DB_URL" -v ON_ERROR_STOP=1 -f ...`).
2. Register owner account -> enroll TOTP MFA -> execute offline `018` `UPDATE public.profiles SET role = 'FOUNDER' ...` -> pin `FOUNDER_USER_ID`.
3. Deploy API (`dist/main.js`), Worker (`dist/worker.js`), and Web (`NEXT_PUBLIC_ENABLE_DEMO_MODE=false`, `CSP_MODE=report-only`, `PAYMENT_MODE=sandbox`).
4. Run all `20` items in `docs/launch/LEARNOVA_PHASE_7_STAGING_ACCEPTANCE_MATRIX.md`, validate CSP -> `CSP_MODE=enforce`, and complete the Supabase PITR restore drill.

## 4. Pre-Production Governance & Deferred Enhancements
1. **Legal & Privacy Review:** Required before public minor/guardian onboarding (`REQUIRES LEGAL REVIEW`).
2. **Native-Speaker Sign-Off:** Required for the 9 non-English translation catalogs (`es, fr, de, hi, te, ar, zh, ja, pt`).
3. **Deferred Enhancements (Non-Blocking for Staging):** Migration `020` (`course_certificates`), background cron for `execute_user_privacy_tombstone`, runtime `@sentry/*` SDK wiring, interactive Creator/Admin draft payout UI (`can_receive_payouts=false` remains enforced), and native Capacitor Android/iOS build + `.well-known` App ID / SHA-256 replacement.
