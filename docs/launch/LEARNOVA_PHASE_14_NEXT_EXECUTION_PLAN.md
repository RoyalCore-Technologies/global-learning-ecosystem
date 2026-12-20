# Learnova — Phase 14 Next Execution Plan

## Immediate Critical Path (Sequential)
1. **Owner Git Commit & Protected Push (`0.5d`):** Follow `docs/launch/LEARNOVA_PHASE_13_OWNER_HANDOFF.md` (include the Phase 14 files in `apps/web/app/{about,support,contact,cookies}/`, `global-error.tsx`, `robots.ts`, `sitemap.ts`, `page.tsx`, `public-routes.spec.ts`, `apps/api/src/worker.ts`, and `docs/launch/LEARNOVA_PHASE_14_*.md`).
2. **Remote CI Verification (`0.5d`):** Confirm `db-schema-drift.yml` (`postgres:16-alpine`, `001`–`020`, concurrency tests `1`–`5`), `api-container.yml`, and `staging.yml` pass on GitHub.
3. **Staging Provisioning & Hosted DB (`2–3d`):** Provision Tier 1–4 services (`Supabase Pro` + `DNS` → `Redis/R2/ClamAV/Resend/Sentry/Code Lab` → `API/Worker` → `Vercel Web`), apply `001`–`020` with PITR enabled, bootstrap Founder + TOTP MFA (`aal2`) + `FOUNDER_USER_ID` pin.
4. **Live Staging Acceptance (`2–3d`):** Run `STG-01`–`STG-20` (including `scripts/load/staging-smoke-load.js` and Playwright E2E), switch `CSP_MODE=enforce`, and complete the Supabase PITR restore drill.

## Parallel Tracks (Can Run During Steps 1–4)
- Legal review of `/privacy`, `/terms`, `/cookies`, and minor/guardian compliance (`5–10d`).
- Native-speaker review of the `9` provisional non-English catalogs (`5–10d`).
- Replace placeholder emails on `/contact`, `/privacy`, and `/terms` with verified monitored mailboxes.
- Optional before Day-1 paid launch: integrate real `stripe`/`razorpay` checkout & refund SDKs (`+3d`).
- Separate post-web track: Capacitor Android/iOS native builds & store submissions (`7–14d` after public domain cutover).

## Updated Timeline Estimate
- **Earliest Realistic Public Web Launch Window:** **~7–12 working days** from owner Git push (with legal/i18n running in parallel; sandbox/free tiers if real PSP SDKs follow post-launch).
- **Android / iOS Store Release:** **~7–14 working days** after public web domain/TLS cutover.
