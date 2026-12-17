# Learnova — Phase 7 Staging Acceptance Matrix

**Legend:** `PASS` (verified) | `FAIL` | `BLOCKED` (owner/external dependency) | `NOT RUN` (awaiting live staging) | `DEFERRED`
*(Local/simulated baselines are strictly separated from live staging results.)*

---

## 1. Executable Staging Verification Matrix (`20` Items)

| # | Test Area | Local / Simulated | Live Staging | Execution Command | Expected Result & Evidence | Failure Behavior & Rollback |
| :-: | :--- | :---: | :---: | :--- | :--- | :--- |
| 1 | **Registration & Login** | `PASS` | `NOT RUN` | Playwright / curl Auth flow against `<STAGING_WEB_URL>/auth/register` & `/auth/login` | Email verification, session refresh, logout, password reset succeed; Auth logs captured | Halt staging promotion; inspect Supabase Auth redirect URLs & SMTP logs |
| 2 | **Course Discovery & Enrollment** | `PASS` | `NOT RUN` | `curl -fsS "<STAGING_WEB_URL>/courses"` + UI free-track enroll | HTTP `200`, `course_enrollments` row persisted | Check API `/health/ready` & RLS; revert Web/API if regression |
| 3 | **Certificates** | `PASS` | `NOT RUN` | `GET /api/v1/courses/:id/certificate` & `GET /api/v1/courses/certificates/verify` | `LNVA-...` code returned on `100%` completion; `<100%` returns `403` | Verify `CERTIFICATE_SIGNING_SECRET`/`SUPABASE_JWT_SECRET` set |
| 4 | **Code Lab Fail-Closed** | `PASS` | `NOT RUN` | `POST /api/v1/courses/lessons/:id/code-lab/evaluate` | Returns `SANDBOX_UNAVAILABLE` without runner or `PASSED`/`FAILED` with isolated runner | Never enable in-process eval; disable runner URL if misbehaving |
| 5 | **Communities & Channels** | `PASS` | `NOT RUN` | UI `/communities/create` (`minAge>=13`) + `GET /api/v1/channels` | Metadata persisted in `description`; `<13` rejected | Check DTO validation & `communities` RLS |
| 6 | **Direct Messaging** | `PASS` | `NOT RUN` | UI `/messages` New DM (`POST /api/v1/messages/conversations/direct`) | Conversation created, message sent, preview enriched | Check `017` messaging matrix & participant RLS |
| 7 | **Notifications** | `PASS` | `NOT RUN` | UI `/notifications` + `PATCH /api/v1/notifications/:id/read` | Badge `unreadCount` decrements; errors surface honestly | Verify API connectivity & `notifications` RLS |
| 8 | **Creator Onboarding** | `PASS` | `NOT RUN` | `POST /api/v1/creator/eligibility/apply` + `/creator?channel=` | Adult verification works; `?channel=` mismatch shows notice | Compensating delete prevents orphaned `PENDING` rows |
| 9 | **Moderation & Appeals** | `PASS` | `NOT RUN` | `GET /api/v1/moderation/reports/me/submitted` & `POST .../appeal` | Reporter tracks status & appeals; self-review returns `403` | Check `AdminGuard` & specialist scoping |
| 10 | **Child-Safety Restrictions** | `PASS` | `NOT RUN` | Synthetic `CHILD`/`TEEN`/`UNKNOWN` DM & creator payout tests | `403` on adult private DM & creator payouts | **P0 Blocker:** Halt staging immediately if bypassed; roll back API |
| 11 | **Guardian Consent** | `PASS` | `NOT RUN` | Request consent -> `email_outbox_jobs` -> redeem -> revoke | Email queued without token in response; revocation immediate | Pause worker if token leaks; verify `017` RPCs |
| 12 | **Account Deletion** | `PASS` | `NOT RUN` | `/settings` & `/profile/safety` `POST safety/privacy-requests` (`DELETE`) | `PENDING` tombstone created; cancelable within 30 days | Check `user_privacy_requests` RLS |
| 13 | **Language Switching & RTL** | `PASS` | `NOT RUN` | Playwright 10-locale & Arabic (`ar`) RTL check | `dir="rtl"`, ARIA listbox navigation, unsaved input preserved | Keep `CSP_MODE=report-only`; fix CSS logical props |
| 14 | **Upload Scanning & Downloads** | `PASS` | `NOT RUN` | `/api/v1/media/upload-url` -> R2 PUT -> `upload-complete` -> `download-url` | `CLEAN` downloads; EICAR `INFECTED` quarantined; outage `SCAN_ERROR` | **P0 Blocker:** Pause uploads; never bypass `CLEAN` gate |
| 15 | **Rate Limiting** | `PASS` | `NOT RUN` | Burst API requests + simulated Upstash outage | `429` across replicas; `503` fail-closed when Redis down | Verify `REDIS_REQUIRED=true` & `RATE_LIMIT_FAIL_CLOSED=true` |
| 16 | **Payment Sandbox Isolation** | `PASS` | `NOT RUN` | Inspect `/api/v1/founder/overview` & `GET /api/v1/creator/eligibility/me` | `PAYMENT_MODE=sandbox`, `can_receive_payouts=false` | **P0 Blocker:** Disable API immediately if live keys/payouts active |
| 17 | **Browser E2E (Playwright)** | `PASS` (CLI) | `NOT RUN` | `PLAYWRIGHT_BASE_URL=<staging> NEXT_PUBLIC_ENABLE_DEMO_MODE=false pnpm exec playwright test` | All E2E specs pass at desktop & `375px` mobile; report artifact saved | Inspect `playwright-report/`; block production promotion |
| 18 | **Load & Stress Testing** | `NOT RUN` | `NOT RUN` | Bounded k6/Artillery against `/health/ready`, `/courses`, `/explore` | `p95 < 500ms`, `0` 5xx errors under staging concurrency | Tune API replicas/rate limits; do not promote to prod |
| 19 | **Accessibility (WCAG AA)** | `PASS` | `NOT RUN` | Keyboard Tab/Arrow/Escape audit + axe/Playwright checks | Zero critical/serious WCAG violations | Fix UI focus/ARIA before promotion |
| 20 | **Smoke & PITR Restore Drill** | `PASS` (`DRY_RUN`) | `NOT RUN` | `./scripts/staging-smoke-test.sh <WEB> <API>` + Supabase PITR restore | `6/6` smoke probes HTTP `200`/`401`; PITR restores pre-marker DB | Halt promotion if PITR fails; escalate to DB owner |
