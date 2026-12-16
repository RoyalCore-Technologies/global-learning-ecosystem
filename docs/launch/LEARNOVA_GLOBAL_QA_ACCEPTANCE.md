# Learnova — Global QA Acceptance

## 1. End-to-End Application Flow Status (A–O)

| Flow | Local Code / Integration Status | Known Gaps / Notes |
| :--- | :--- | :--- |
| **A. Learner Profiles & Settings** | `VERIFIED LOCALLY` | `/settings` erasure request fixed (`DELETE` payload matching `InitiatePrivacyRequestDto`). |
| **B. Course Discovery & Enrollment** | `VERIFIED LOCALLY` | `/courses/[id]` `hasAccessEntitlement` updated for `PRO_LEARNER`/`CREATOR_PRO` on non-`PREMIUM` courses; hardcoded `'USD'` display noted for multi-currency polish. |
| **C. Creator Onboarding & Dashboard** | `VERIFIED LOCALLY` | `?channel=` deep-link modal & P2.4 payout UI integration pending; eligibility checks enforced server-side. |
| **D. Course Creation & Publishing** | `VERIFIED LOCALLY` | Age/role/eligibility enforced server-side via `CoursesService` + `InstructorGuard`. |
| **E. Communities & Discussions** | `VERIFIED LOCALLY` | `/communities/create` extra wizard fields (`category`, `minAge`, `channels`, `rules`) not yet persisted by API. |
| **F. Messaging & Privacy Controls** | `VERIFIED LOCALLY` | Matrix & safety rules enforced; "New DM" UI & last-message preview enrichment pending. |
| **G. Bookmarks & Social** | `VERIFIED LOCALLY` | `/explore` post composer aligned to `CreatePostDto` (`SNIPPET`/`PROJECT_SHOWCASE` + `tags`); `bookmarks` pagination bounded. |
| **H. Certificates & Progress** | `PARTIAL` | Export synthesizes completion status; dedicated certificate issuance table/UI not yet built. |
| **I. Code Lab** | `PARTIAL` | Static interactive prompt/assertions UI only; no sandboxed code execution runner. |
| **J. Notifications** | `VERIFIED LOCALLY` | Fixed `AuthProvider.refreshUnreadCount` `{ unreadCount }` parsing and removed fake offline success in `/notifications`. |
| **K. Moderation & Appeals** | `VERIFIED LOCALLY` | Backend appeals/reporter-confidentiality complete; frontend appeal UI & global `ReportModal` wiring pending. |
| **L. Guardian & Child Safety** | `VERIFIED LOCALLY` | Server-authoritative age tiers, guardian consent lifecycle, and race protections intact. |
| **M. Localization (10 Locales)** | `VERIFIED LOCALLY` | 10-locale parity & Arabic RTL verified; **9 non-English catalogs require native-speaker sign-off (`REQUIRES HUMAN SIGN-OFF`)**. |
| **N. Accessibility & Responsive Nav** | `VERIFIED LOCALLY` | Keyboard/ARIA listbox, focus restoration, mobile overflow verified locally; full screen-reader QA in staging pending. |
| **O. Account Recovery & Deletion** | `VERIFIED LOCALLY` | `/settings` erasure payload fixed to match `DELETE`; live email recovery requires staging Supabase. |

## 2. Performance & Reliability Readiness
- **Modeled / Local:** Next.js production build succeeds (`pnpm build`); `HealthService` coalesces `/health/ready` checks; `WebhookInboxWorkerService` & `BackgroundQueueWorkerService` use bounded batches (`limit: 20` / `<=100`) and `FOR UPDATE SKIP LOCKED`.
- **Real Load Testing:** **NOT VERIFIED** — no automated load/stress test suite exists yet; run bounded staging load tests (k6/Artillery) before production launch.
