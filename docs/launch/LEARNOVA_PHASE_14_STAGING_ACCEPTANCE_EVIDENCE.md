# Learnova — Phase 14 Staging Acceptance Evidence Tracker

**Important:** Local/simulated baselines are **never** recorded as live staging `PASS`. All live staging items remain `NOT RUN` until executed against provisioned staging infrastructure.

| ID | Check | Local Baseline | Live Staging | Evidence Required |
| :-: | :--- | :---: | :---: | :--- |
| `STG-01` | Registration, Login & Password Reset | `PASS` (unit/mock) | `NOT RUN` | Auth redirect + email verification + session refresh trace |
| `STG-02` | Courses & Free Enrollment | `PASS` | `NOT RUN` | `GET /courses` `200` + `course_enrollments` row |
| `STG-03` | Certificates (`020`) | `PASS` (PGlite/unit) | `NOT RUN` | `LNVA-...` at `100%`; `403` at `<100%` |
| `STG-04` | Code Lab Fail-Closed | `PASS` | `NOT RUN` | `PASSED`/`FAILED` with runner; `SANDBOX_UNAVAILABLE` if down |
| `STG-05` | Communities & Channels | `PASS` | `NOT RUN` | `<13` rejected; metadata persisted |
| `STG-06` | Direct Messaging (`017`) | `PASS` | `NOT RUN` | DM created; minor matrix enforced |
| `STG-07` | Notifications | `PASS` | `NOT RUN` | `unreadCount` decremented cleanly |
| `STG-08` | Creator Onboarding | `PASS` | `NOT RUN` | Adult apply + `?channel=` mismatch notice |
| `STG-09` | Moderation & Appeals | `PASS` | `NOT RUN` | `actor_id`/`metadata` audit; reporter `403`; target appeals `RESOLVED` |
| `STG-10` | Child-Safety Restrictions | `PASS` | `NOT RUN` | `403` on adult→minor DM & minor payout |
| `STG-11` | Guardian Consent (`019`) | `PASS` | `NOT RUN` | `email_outbox_jobs` `SENT`; token never leaked; revoke locks |
| `STG-12` | Privacy Requests & Tombstone | `PASS` | `NOT RUN` | `PENDING` 30-day delete + cancel |
| `STG-13` | 10-Locale & Arabic RTL | `PASS` | `NOT RUN` | `dir="rtl"` + keyboard listbox check |
| `STG-14` | R2 & ClamAV Malware Scan | `PASS` | `NOT RUN` | `CLEAN` download; EICAR `INFECTED`; outage `SCAN_ERROR` |
| `STG-15` | Rate Limiting Fail-Closed | `PASS` | `NOT RUN` | `429` burst + `503` when Redis down |
| `STG-16` | Founder, MFA, Demo Off & Sandbox | `PASS` | `NOT RUN` | `aal2` pinned Founder `200`; `aal1`/unpinned `403`; `/demo` off; payouts `false` |
| `STG-17` | Playwright Staging E2E | `PASS` (CLI) | `NOT RUN` | Desktop & `375px` Playwright HTML report artifact |
| `STG-18` | Bounded `k6` Load Test | `NOT RUN` | `NOT RUN` | `scripts/load/staging-smoke-load.js` (`http_req_failed < 1%`, `p(95) < 500ms`) |
| `STG-19` | Accessibility (WCAG AA) | `PASS` (unit) | `NOT RUN` | Live `Dialog`/`Drawer` focus trap + `axe-core` report |
| `STG-20` | Smoke, Sentry & PITR Restore | `PASS` (`DRY_RUN`) | `NOT RUN` | `6/6` smoke `200`/`401`, scrubbed Sentry event, PITR restore proof |
