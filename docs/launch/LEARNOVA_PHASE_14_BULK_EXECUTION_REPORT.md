# Learnova — Phase 14 Bulk Cloud & Staging Execution Report

**Baseline:** `reconstruct/gh013-clean` @ `6353f6c45e9d5d8df408138bc22f4c4d0ec6a870` (`15` ahead, `0` behind `origin/main` @ `babc51c654dfa3648f077c53df243b9f8116f5ee`; `main` & `backup/pre-gh013-remediation` untouched at `e6aafa9a423a781675eab2b1d23357179aed504e`).

---

## 1. Execution Classification Summary

- **Class A — Fully Automatable (Executed Locally):**
  - Added `/support`, `/contact`, `/about`, and `/cookies` public pages with semantic `<main id="main-content">` landmarks and honest pre-launch notices (zero fake legal claims or invented contact mailboxes).
  - Updated `apps/web/app/robots.ts`, `apps/web/app/sitemap.ts`, `apps/web/app/page.tsx` footer, and `apps/web/app/public-routes.spec.ts`.
  - Wired scrubbed non-blocking `reportClientError` into `apps/web/app/global-error.tsx`.
  - Wired scrubbed non-blocking `SentryTelemetryAdapter` into `apps/api/src/worker.ts` fatal startup handler.
  - Created Phase 14 launch deliverables (this report, acceptance evidence tracker, remaining blockers, and next execution plan).
- **Class B — Authorized Access Required (`NOT RUN` — No Cloud/GitHub Credentials in Sandbox):**
  - Protected fast-forward push (`git push origin reconstruct/gh013-clean:main`) and remote GitHub Actions verification (`db-schema-drift.yml`, `api-container.yml`, `staging.yml`).
- **Class C — Direct Owner Authorization / Supervision Required (`OWNER ACTION REQUIRED`):**
  - Cloud account creation/billing for 10 staging services, hosted `001`–`020` migrations + Supabase PITR snapshot, Founder registration + TOTP MFA (`aal2`) enrollment + offline `018` `FOUNDER` DB promotion + `FOUNDER_USER_ID` pin.
- **Class D — External Provider / Governance Gates (`BLOCKED`):**
  - Qualified legal counsel review (`/privacy`, `/terms`, `/cookies`, minors/DPDP/COPPA/GDPR).
  - Native-speaker review for `9` provisional non-English locales (`es, fr, de, hi, te, ar, zh, ja, pt`).
  - Live Stripe/Razorpay checkout & refund SDK integration and KYC/tax approval (for live billing/payouts).
  - Apple Developer / Google Play accounts and signing credentials for Capacitor native mobile builds.

---

## 2. Ten-Service Staging Matrix (Current Status)

| # | Service | Local Prep | Live Staging | Notes |
| :-: | :--- | :---: | :---: | :--- |
| 1 | DNS & TLS | `PASS` | `OWNER ACTION REQUIRED` | Staging subdomains, TLS 1.2+/1.3, HSTS |
| 2 | Supabase PG16 & Auth | `PASS` (`001`–`020`, PGlite) | `NOT RUN` | PG16 CI + PITR + hosted migrations pending |
| 3 | Upstash Redis | `PASS` (fail-closed) | `OWNER ACTION REQUIRED` | Set in API, Worker, **and** Vercel server env |
| 4 | Cloudflare R2 | `PASS` (fail-closed) | `OWNER ACTION REQUIRED` | Private buckets + versioning + `60`–`900s` TTL |
| 5 | ClamAV Scanner | `PASS` (`SCAN_ERROR` fail-closed) | `OWNER ACTION REQUIRED` | 1–2GB RAM container; EICAR verification pending |
| 6 | Resend Email | `PASS` (`019` outbox) | `OWNER ACTION REQUIRED` | Verified staging domain SPF/DKIM pending |
| 7 | Sentry | `PASS` (REST adapter + `global-error.tsx` + `worker.ts`) | `OWNER ACTION REQUIRED` | DSNs in vaults; optional `@sentry/*` SDK upgrade |
| 8 | Isolated Code Lab | `PASS` (`SANDBOX_UNAVAILABLE` fail-closed) | `OWNER ACTION REQUIRED` | Rootless `--network=none` runner pending |
| 9 | API & Worker Compute | `PASS` (`Dockerfile`, `worker.ts`) | `OWNER ACTION REQUIRED` | Separate `APP_MODE=api` vs `APP_MODE=worker` |
| 10 | Vercel Web | `PASS` (demo off, headers, new routes) | `OWNER ACTION REQUIRED` | `CSP_MODE=report-only` → `enforce` |

---

## 3. Security & Non-Regression Summary
- `NEXT_PUBLIC_ENABLE_DEMO_MODE=false` & `NEXT_PUBLIC_DEMO_MODE=false` preserved.
- `PAYMENT_MODE=sandbox`, `PAYOUT_SIMULATION_ENABLED=false`, and `can_receive_payouts=false` preserved.
- Founder pin (`resolveValidFounderPin`), `aal2` MFA (`isFounderMfaSatisfied`), and least-privilege separation (`AdminGuard` / `@AllowPinnedFounder`) preserved untouched.
- Zero real secrets printed, committed, or added to templates.
