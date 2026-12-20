# Learnova — Phase 15 Critical Path & Launch Governance

## Critical Path (Sequential)
1. **Owner Git Commit & Protected Push (`0.5d`)** → `docs/launch/LEARNOVA_PHASE_15_OWNER_EXECUTION_HANDOFF.md`
2. **Remote CI Pass (`0.5d`)** → `db-schema-drift.yml` (`postgres:16-alpine`, `001`–`020`, concurrency `1`–`5`), `api-container.yml`, `staging.yml`
3. **Tier 1–4 Staging Cloud Provisioning (`2–3d`)** → `DNS & Supabase Pro` → `Redis/R2/ClamAV/Resend/Sentry/Code Lab` (parallel) → `API & Worker` → `Vercel Web`
4. **Hosted DB `001`–`020` + Founder TOTP MFA (`aal2`) + `FOUNDER_USER_ID` Pin (`0.5d`)**
5. **Live Staging Acceptance `STG-01`–`STG-20` + `k6` Load Test + `CSP_MODE=enforce` + PITR Restore Drill (`2–3d`)**
6. **Public Web Production Cutover (`1d`)**

## Parallel Launch Governance Tracks
- **Legal & Privacy (`5–10d`):** Formal review of `/privacy`, `/terms`, `/cookies`, DPDP/COPPA/GDPR compliance, and real `support@`/`safety@` mailboxes.
- **Localization (`5–10d`):** Native-speaker review for `9` provisional catalogs (`es, fr, de, hi, te, ar, zh, ja, pt`) + `ai-locales.ts` completion (`de, zh, ja, pt`).
- **Live Payments (Optional for Day 1, `+3d` eng + provider KYC):** Real Stripe/Razorpay checkout & refund SDKs; keep `PAYMENT_MODE=sandbox` & `can_receive_payouts=false` until approved.
- **Mobile Apps (Separate Track, `7–14d` post-web cutover):** Capacitor `android/`/`ios/` projects, OAuth deep links, real `.well-known` SHA-256 / Apple Team ID, and store submissions.

## Revised Timeline
- **Earliest Realistic Public Web Launch:** **~7–12 working days** from owner Git push (with legal & native-speaker reviews running in parallel).
- **Android / iOS Store Release:** **~7–14 working days** after public web domain/TLS cutover.
