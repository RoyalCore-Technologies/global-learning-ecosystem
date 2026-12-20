# Learnova — Phase 14 Remaining Blockers Register

| ID | Blocker | Type | Owner / Party | Unblocking Condition |
| :--- | :--- | :--- | :--- | :--- |
| `BLK-01` | Commit & protected fast-forward push (`reconstruct/gh013-clean:main`) | `OWNER ACTION REQUIRED` | Repository Owner | Review working tree, commit, run `git push origin reconstruct/gh013-clean:main` |
| `BLK-02` | Remote CI (`db-schema-drift.yml`, `api-container.yml`, `staging.yml`) | `NOT RUN` | GitHub Actions / Owner | Pass all 3 workflows on pushed SHA |
| `BLK-03` | 10-service staging cloud provisioning & secret vaults | `OWNER ACTION REQUIRED` | Company Owner | Provision isolated staging accounts/billing and populate vaults |
| `BLK-04` | Hosted Supabase `001`–`020` migrations & PITR restore drill | `OWNER ACTION REQUIRED` | DB Owner | Enable PITR snapshot, apply `001`–`020`, verify RLS, run restore drill |
| `BLK-05` | Founder registration, TOTP MFA (`aal2`) & `FOUNDER_USER_ID` pin | `OWNER ACTION REQUIRED` | Founder / Owner | Enroll TOTP MFA, run offline `018` `UPDATE`, pin real UUID |
| `BLK-06` | Live 20-item staging acceptance, Playwright E2E, `k6` load test & `CSP_MODE=enforce` | `NOT RUN` | QA / Owner | Complete `STG-01`–`STG-20` on live staging |
| `BLK-07` | Legal review (`/privacy`, `/terms`, `/cookies`, DPDP/COPPA/GDPR) & real support mailboxes | `BLOCKED` (External) | Legal Counsel / Owner | Written sign-off & verified `support@`/`safety@` mailboxes |
| `BLK-08` | Native-speaker review for `9` provisional locales (`es, fr, de, hi, te, ar, zh, ja, pt`) | `BLOCKED` (External) | Native Reviewers | Sign-off per locale (plus `ai-locales.ts` completion for `de, zh, ja, pt`) |
| `BLK-09` | Real Stripe / Razorpay checkout & refund SDKs + KYC/tax underwriting | `BLOCKED` (External) | Engineering / Owner | Required only before `PAYMENT_MODE=production` / `can_receive_payouts=true` |
| `BLK-10` | Capacitor native Android/iOS builds, OAuth deep links & `.well-known` real IDs | `NOT RUN` (Separate Track) | Mobile / Owner | Public web domain live + Apple/Google developer accounts |
