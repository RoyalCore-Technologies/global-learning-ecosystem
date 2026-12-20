# Learnova — Phase 13 Master Launch Checklist

*(Local/simulated baselines are strictly separated from live staging and production gates.)*

---

## 1. Consolidated 20-Item Staging Acceptance Matrix

| ID | Feature / Service | Preconditions | Exact Validation Procedure | Expected Result & Evidence | Local | Staging | Dependencies |
| :-: | :--- | :--- | :--- | :--- | :---: | :---: | :--- |
| `STG-01` | **Auth & Email Verification** | Supabase Auth URLs + Resend configured | Register, verify email, login, refresh, reset password (`/auth/*`) | `200`, session cookie + `auth.users` & `profiles` row | `PASS` | `NOT RUN` | Supabase, Resend |
| `STG-02` | **Courses & Enrollment** | `001`–`020` applied; Web + API live | `GET /courses` + enroll in free track | `200`, `course_enrollments` row persisted | `PASS` | `NOT RUN` | Supabase, API, Web |
| `STG-03` | **Certificates (`020`)** | `CERTIFICATE_SIGNING_SECRET` set | `GET /api/v1/courses/:id/certificate` (`100%` vs `<100%`) + `/verify` | `LNVA-...` issued at `100%`; `403` at `<100%` | `PASS` | `NOT RUN` | `020`, API |
| `STG-04` | **Code Lab Fail-Closed** | `CODE_SANDBOX_REQUIRED=true` | `POST /api/v1/courses/lessons/:id/code-lab/evaluate` with/without runner | `PASSED`/`FAILED` with runner; `SANDBOX_UNAVAILABLE` if down | `PASS` | `NOT RUN` | Isolated Code Lab |
| `STG-05` | **Communities & Channels** | Authenticated adult/teen user | `/communities/create` (`minAge>=13`) + `GET /api/v1/channels` | `<13` rejected; metadata persisted | `PASS` | `NOT RUN` | API, Supabase |
| `STG-06` | **Direct Messaging (`017`)** | Two test users + `017` RPCs | `POST /api/v1/messages/conversations/direct` + send message | Created & persisted; minor matrix enforced | `PASS` | `NOT RUN` | API, Supabase |
| `STG-07` | **Notifications** | Authenticated user | `/notifications` + `PATCH /api/v1/notifications/:id/read` | `unreadCount` decrements cleanly | `PASS` | `NOT RUN` | API, Web |
| `STG-08` | **Creator Onboarding** | Adult verified user | `POST /api/v1/creator/eligibility/apply` + `/creator?channel=` | Pending request created; `?channel=` mismatch notice | `PASS` | `NOT RUN` | API, Supabase |
| `STG-09` | **Moderation & Appeals** | Reporter, target, distinct admin | `POST /reports`, `PATCH /reports/:id/resolve`, `GET /reports/me/enforcement`, `POST /reports/:id/appeal` | `actor_id`/`metadata` audit written; reporter cannot appeal (`403`); target can appeal `RESOLVED` | `PASS` | `NOT RUN` | API, Web, Supabase |
| `STG-10` | **Child-Safety Boundaries** | Synthetic `CHILD`/`TEEN`/`UNKNOWN` | Attempt adult→minor DM & minor payout request | `403` enforced at API & DB RLS/RPC | `PASS` | `NOT RUN` | `011`, `017`, API |
| `STG-11` | **Guardian Consent (`019`)** | Worker (`APP_MODE=worker`) + Resend | Request consent → `email_outbox_jobs` → redeem → revoke | Token never leaked to child; revocation locks channels | `PASS` | `NOT RUN` | Worker, Resend, `019` |
| `STG-12` | **Privacy & Tombstone** | Authenticated test user | `POST /api/v1/safety/privacy-requests` (`DELETE`) + cancel | `PENDING` 30-day cooling-off row + cancelable | `PASS` | `NOT RUN` | API, Worker |
| `STG-13` | **10-Locale & Arabic RTL** | Staging Web live | Switch all 10 locales; inspect `ar` `dir="rtl"` | `dir="rtl"` active; ARIA listbox keyboard nav works | `PASS` | `NOT RUN` | Web |
| `STG-14` | **Malware Scan & R2** | R2 + ClamAV live | `upload-url` → R2 `PUT` → `upload-complete` → `download-url` (clean, EICAR, outage) | `CLEAN` downloads; EICAR `INFECTED`; outage `SCAN_ERROR` | `PASS` | `NOT RUN` | R2, ClamAV, API |
| `STG-15` | **Rate Limit Fail-Closed** | `REDIS_REQUIRED=true` | Burst API requests + simulate Upstash outage | `429` across replicas; `503` when Redis down | `PASS` | `NOT RUN` | Upstash Redis, API |
| `STG-16` | **Founder, Demo & Sandbox** | Founder + TOTP MFA (`aal2`) + `FOUNDER_USER_ID` pinned | Check `/founder/overview` (`aal2` vs `aal1`), `/demo`, `PAYMENT_MODE=sandbox`, `can_receive_payouts=false` | `aal2` pinned Founder `200`; `aal1`/unpinned `403`; `/demo` disabled; payouts `false` | `PASS` | `NOT RUN` | Supabase MFA, API, Web |
| `STG-17` | **Playwright Staging E2E** | `vars.PLAYWRIGHT_BASE_URL` set | `NEXT_PUBLIC_ENABLE_DEMO_MODE=false pnpm exec playwright test` | All E2E specs pass at desktop & `375px`; report saved | `PASS` (CLI) | `NOT RUN` | Web, API |
| `STG-18` | **Bounded Load Test** | Staging Web & API live | `k6 run -e STAGING_WEB_URL=... -e STAGING_API_URL=... scripts/load/staging-smoke-load.js` | `http_req_failed < 1%`, `p(95) < 500ms` | `NOT RUN` | `NOT RUN` | API, Web, Redis, DB |
| `STG-19` | **Accessibility (WCAG AA)** | Staging Web live | Keyboard Tab/Shift+Tab/Escape on `Dialog`/`Drawer` + `axe` check | Focus contained & restored; 0 critical/serious violations | `PASS` (unit) | `NOT RUN` | Web |
| `STG-20` | **Smoke, Telemetry & PITR** | All 10 services + Sentry live | `./scripts/staging-smoke-test.sh <WEB> <API>`, synthetic Sentry event, Supabase PITR restore drill | `6/6` smoke `200`/`401`; scrubbed Sentry event; PITR restores pre-marker DB | `PASS` (`DRY_RUN`) | `NOT RUN` | All services, PITR |

---

## 2. Public Web Launch Checklist (Post-Staging)
- [ ] Remote CI (`db-schema-drift.yml`, `api-container.yml`, `staging.yml`) green on pushed SHA.
- [ ] All `20/20` staging acceptance items (`STG-01`–`STG-20`) `PASS`, `CSP_MODE=enforce` verified, and PITR drill signed off.
- [ ] Legal counsel approval on `/privacy`, `/terms`, Cookie Policy, and minor/guardian compliance (DPDP/COPPA/GDPR).
- [ ] Native-speaker sign-off on all `9` non-English translation catalogs (`es, fr, de, hi, te, ar, zh, ja, pt`).
- [ ] Public support/trust pages (`/support`, `/contact`, `/about`, `/cookies`) added and verified.
- [ ] Live monitoring & alert webhooks configured (`LEARNOVA_OPS_ALERT_DEFINITIONS.md`).
- [ ] If launching paid tiers at Day 1: real Stripe/Razorpay checkout & refund SDK integration + live-key cutover approved (otherwise keep `PAYMENT_MODE=sandbox` & `can_receive_payouts=false`).

---

## 3. Android & iOS Mobile Release Checklist (Separate Track)
- [ ] Install `@capacitor/core`, `@capacitor/cli`, `@capacitor/android`, `@capacitor/ios` and generate native `android/` and `ios/` projects.
- [ ] Implement `@capacitor/browser` + `@capacitor/app` OAuth & deep-link handling (`/auth/callback`, `/guardian/consent/redeem`).
- [ ] Replace placeholders in `apps/web/public/.well-known/assetlinks.json` (`REPLACE_WITH_OWNER_PLAY_SIGNING_SHA256_FINGERPRINT`) and `apple-app-site-association` (`REPLACE_WITH_APPLE_TEAM_ID`).
- [ ] Add raster PNG / maskable / 1024x1024 store icons and complete Play Console / App Store Connect privacy disclosures & review.
