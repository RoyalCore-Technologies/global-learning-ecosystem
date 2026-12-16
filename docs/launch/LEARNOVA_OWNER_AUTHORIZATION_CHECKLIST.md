# Learnova — Owner Authorization Checklist

Actions below **cannot** be executed by an automated coding agent and **require explicit authorization by the company/project owner**:

- [ ] **Git Commit & Push:** Review all uncommitted local changes, commit cleanly, and push to trigger GitHub Actions (`db-schema-drift.yml`, `api-container.yml`, `staging.yml`).
- [ ] **PostgreSQL 16 CI Verification:** Confirm `.github/workflows/db-schema-drift.yml` passes (`VERIFIED WITH REAL POSTGRESQL`).
- [ ] **Cloud Provisioning & Billing:** Authorize and create dedicated staging and production accounts/projects for Supabase, Vercel, Container Host (API + Worker), Upstash Redis, Cloudflare R2, ClamAV host, Resend, and Sentry.
- [ ] **Founder Identity & MFA Bootstrap:** Execute the offline DB-owner transaction assigning `FOUNDER` to the single legitimate owner UUID, enroll TOTP MFA, and set `FOUNDER_USER_ID` in server secrets.
- [ ] **Domain, DNS & TLS:** Configure custom domains, SSL/TLS, SPF/DKIM/DMARC records for Resend, and CORS origins.
- [ ] **CSP Enforcement Flip:** Approve switching `CSP_MODE=enforce` and `NEXT_PUBLIC_ENABLE_HSTS=true` after staging `Report-Only` validation.
- [ ] **Financial & Payout Activation:** Keep `can_receive_payouts=false` until legal, tax/KYC, Stripe/Razorpay business verification, and explicit owner sign-off are complete.
- [ ] **Legal & Native i18n Sign-Off:** Obtain qualified legal approval (`REQUIRES LEGAL REVIEW`) and native-speaker sign-off for the 9 provisional non-English catalogs (`REQUIRES HUMAN SIGN-OFF`).
