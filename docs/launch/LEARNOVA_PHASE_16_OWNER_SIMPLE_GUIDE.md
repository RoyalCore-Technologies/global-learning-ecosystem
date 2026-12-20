# Learnova — Phase 16 Simple Owner Guide (Step-by-Step)

This guide explains in plain language what needs to happen next to get Learnova onto GitHub, tested in staging, and ready for launch. **Never share passwords, API keys, OTP codes, or secret tokens in chat or commit them to Git.**

---

## 1. Who Does What?

### A. What Antigravity Can Safely Prepare or Verify
- Check code, run local tests, type checks, lint, and migration scanners.
- Write guides, templates (with fake placeholder values only), and checklists.
- Scan files to make sure no real secrets are accidentally included.
- Explain any error messages from GitHub Actions or staging tests.

### B. What the Authorized Repository Owner Must Do
- Review the pending changes and create the Git commits on `reconstruct/gh013-clean`.
- Push `reconstruct/gh013-clean` to GitHub as `main` (normal push, **never** `--force`).
- Create your own personal Founder account in staging, turn on 2FA (TOTP app), run the one-time database promotion for your user ID, and save `FOUNDER_USER_ID` in the hosting secret vault.
- Confirm that GitHub Actions checks turn green on your pushed commit.
- Approve the final go-live decision after staging tests pass.

### C. What Requires Cloud Providers or Legal/Human Approval
- **Cloud providers & billing:** Opening accounts, adding payment cards, and paying for plans (Supabase Pro, hosting compute, Redis, etc.).
- **Domain / DNS:** Pointing your staging subdomains (`staging.<domain>` and `staging-api.<domain>`) to the right servers.
- **Legal review:** Lawyer/company sign-off on `/privacy`, `/terms`, `/cookies`, and child-safety compliance (DPDP, COPPA, GDPR).
- **Translation review:** Native-speaker sign-off on the 9 non-English languages (`es, fr, de, hi, te, ar, zh, ja, pt`).
- **Live payments (later):** Real Stripe/Razorpay onboarding, KYC, and tax setup before turning off sandbox mode.

---

## 2. Exact Order of Steps (Git First, Then Staging)

### Step 1 — Push the Clean Branch to GitHub (Owner)
Why not push old `main`? Because old `main` (`e6aafa9`) still contains a historical test string that triggered GitHub's GH013 secret warning. The clean branch `reconstruct/gh013-clean` already replaced that test string with an unmistakably fake value (`0` secret hits), so it can push normally without bypassing any GitHub security check.

1. Open your terminal in `/home/noush/global-learning-ecosystem`.
2. Review and commit the 3 clean groups listed in `docs/launch/LEARNOVA_PHASE_15_OWNER_EXECUTION_HANDOFF.md` (API, Web/Load, and Config/Docs).
3. Run a **normal** push (never `--force`):
   ```bash
   git push origin reconstruct/gh013-clean:main
   ```
4. If GitHub still blocks the push with a GH013 warning, **stop**. Do **not** click bypass or force-push — share the **error message text and file/line number only** (never any secret value) so we can safely inspect and clean the exact line.
5. Once the push succeeds, check **GitHub → Actions** and wait for these 3 workflows to turn green:
   - `db-schema-drift.yml` (tests migrations `001`–`020` on real PostgreSQL 16)
   - `api-container.yml` (builds the API Docker image and checks `/health`)
   - `staging.yml` (runs tests, lint, type checks, and demo-disabled builds)

---

### Step 2 — Set Up the 10 Staging Services (In Order)
Keep **all** staging values in each provider's private "Environment Variables / Secrets Vault" — **never** paste them into Git or chat. Use `.env.staging.template` as your checklist of variable names.

**Group 1 — Foundation (Set up first)**
1. **DNS & TLS:** Create two staging addresses (for example `staging.<yourdomain>` and `staging-api.<yourdomain>`) with HTTPS turned on.
2. **Supabase (Database + Login):** Create a separate **staging** project (recommended: Pro plan so Point-in-Time Recovery backups are enabled). Turn on email auth + TOTP MFA, set allowed staging redirect URLs, and take a backup snapshot before running migrations `001`–`020` in order (`psql "$STAGING_DB_URL" -v ON_ERROR_STOP=1 -f ...`).

**Group 2 — Supporting Services (Can be set up side by side)**
3. **Upstash Redis (Rate Limiting):** Create a staging Redis database. Save its HTTPS URL & token in the API vault, Worker vault, **and** Vercel server environment (never prefixed with `NEXT_PUBLIC_`).
4. **Cloudflare R2 (File Storage):** Create 3 private staging buckets (`avatars`, `courses`, `submissions`), turn on bucket versioning, and create a staging-only key scoped to those buckets. Keep `PUBLIC_UPLOADS_ENABLED=false`.
5. **ClamAV (Virus Scanner):** Run a small private scanner container (1–2GB RAM) protected by a bearer token so uploads are scanned before anyone can download them.
6. **Resend (Email):** Add and verify your staging email domain (SPF/DKIM records), then save the staging API key and `EMAIL_FROM` address.
7. **Sentry (Error Monitoring):** Create a staging project and save its DSN (`SENTRY_ENVIRONMENT=staging`). Sensitive fields are scrubbed automatically.
8. **Isolated Code Lab Runner:** Host the sandboxed code runner outside the main API (no network access, read-only filesystem, no database keys). Until it is ready, Learnova safely returns `SANDBOX_UNAVAILABLE`.

**Group 3 — Backend App**
9. **API & Worker Compute:** Run two separate services from `apps/api`:
   - **API service:** `dist/main.js` with `APP_MODE=api`, `ENABLE_WEBHOOK_WORKER=false`, `ENABLE_BACKGROUND_QUEUES=false`, `PAYMENT_MODE=sandbox`, `PAYOUT_SIMULATION_ENABLED=false`.
   - **Worker service:** `dist/worker.js` with `APP_MODE=worker`, `ENABLE_WEBHOOK_WORKER=true`, `ENABLE_BACKGROUND_QUEUES=true`, `BACKGROUND_QUEUES_REQUIRED=true`.
   - After you create your Founder account and turn on 2FA (TOTP), run the one-time offline `018` SQL promotion and paste your own user UUID into `FOUNDER_USER_ID` in both vaults.

**Group 4 — Frontend Website**
10. **Vercel Web:** Connect the repo, point it to your staging API URL, and keep:
    - `NEXT_PUBLIC_ENABLE_DEMO_MODE=false`
    - `NEXT_PUBLIC_DEMO_MODE=false`
    - `CSP_MODE=report-only` (switch to `enforce` only after confirming zero browser errors)
    - Plus server-only Upstash Redis variables for the `/api/user/export` rate limiter.

---

### Step 3 — Verify Staging & Prepare for Launch
1. Run the 20 checks in `docs/launch/LEARNOVA_PHASE_14_STAGING_ACCEPTANCE_EVIDENCE.md` (login, courses, safety, guardian consent, malware scan, rate limits, Founder 2FA, Playwright E2E, etc.).
2. Run the conservative load test (`scripts/load/staging-smoke-load.js`) against **staging only**.
3. Practice a **Supabase PITR restore drill** (insert a test marker, restore to before the marker, confirm migrations `001`–`020` look right).
4. In parallel, get legal approval on `/privacy`, `/terms`, `/cookies`, replace placeholder `support@`/`safety@` emails, and get native-speaker review for the 9 translated languages.

---

## 3. Short Beginner Checklist

- [ ] Review and commit the 3 groups on `reconstruct/gh013-clean` (do **not** touch `backup/pre-gh013-remediation`).
- [ ] Run `git push origin reconstruct/gh013-clean:main` (normal push, never `--force`).
- [ ] Confirm all 3 GitHub Actions workflows turn green on GitHub.
- [ ] Create staging DNS/TLS and Supabase Pro (with PITR enabled).
- [ ] Set up Redis, R2, ClamAV, Resend, Sentry, and Code Lab runner.
- [ ] Apply database migrations `001`–`020` to **staging only**.
- [ ] Create your Founder login, turn on TOTP 2FA, promote your account offline (`018`), and set `FOUNDER_USER_ID`.
- [ ] Deploy API, Worker, and Web (`demo=false`, `PAYMENT_MODE=sandbox`, `CSP_MODE=report-only`).
- [ ] Complete the 20 staging checks, `k6` staging load test, and PITR restore drill.
- [ ] Finish legal review, real support emails, and 9-language native reviews before public launch.
