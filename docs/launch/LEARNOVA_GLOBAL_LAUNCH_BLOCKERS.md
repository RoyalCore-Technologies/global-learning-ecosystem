# Learnova — Global Launch Blockers Register

## 1. Engineering / Code Gaps (Closed vs. Remaining Product Features)
- **Closed Locally (`VERIFIED LOCALLY`):** `SafetyService.requestGuardianConsent()` now enqueues durably to `email_outbox_jobs`; `MediaModule` + `MALWARE_SCANNER_REQUIRED=true` + R2 PUT `Content-Type`/`Content-Length` signing implemented; `/explore` `CreatePostDto` contract aligned; secondary pagination bounded; `payment.failed` idempotency, dispute `holdEntryId`, and `016` `pending_payout_cents` aligned.
- **Remaining Product / Design Features (Deferred):** `/communities/create` extra fields persistence, `/messages` new DM UI, creator studio `?channel=` & P2.4 payout UI, frontend appeal UI, and certificate issuance / Code Lab execution runners.

## 2. Verification Blockers (`NOT VERIFIED`)
- **Real PostgreSQL 16 CI:** Offline WSL lacks `psql`/Docker Hub; `.github/workflows/db-schema-drift.yml` must run on GitHub Actions.
- **Staging E2E & Load Testing:** No live staging deployment or load test has executed yet.
- **CSP Enforcement:** Currently `Content-Security-Policy-Report-Only`; needs staging violation review before `CSP_MODE=enforce`.

## 3. External Access & Owner Authorization (`BLOCKED BY EXTERNAL ACCESS` / `REQUIRES OWNER AUTHORIZATION`)
- Dedicated Staging & Production Supabase projects, Upstash Redis, Cloudflare R2, ClamAV, Resend, Sentry, Compute hosts, DNS/TLS.
- Owner-only Founder bootstrap & TOTP MFA enrollment.
- Payment/payout provider business verification & tax/KYC approval (`can_receive_payouts=false` remains enforced).

## 4. Legal & Human Review (`REQUIRES LEGAL REVIEW` / `REQUIRES HUMAN SIGN-OFF`)
- Terms of Service, Privacy Policy, Cookie Policy, Minor/Guardian Consent & DPDP/GDPR/COPPA legal sign-off.
- Native-speaker review for 9 non-English translation catalogs (Spanish, French, German, Hindi, Telugu, Arabic, Chinese, Japanese, Portuguese).
