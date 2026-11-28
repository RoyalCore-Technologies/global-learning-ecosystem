# LEARNOVA — UPDATED EXTERNAL BLOCKERS REGISTER (PHASE K.1)

**Date:** 2026-11-28  
**Phase:** K.1 — Remaining Product Integration & Toolchain Closure  

---

| Blocker ID | Area | Phase K.0 Status | Phase K.1 Status | What Changed / Exact Next Action |
| :--- | :--- | :--- | :--- | :--- |
| **BLK-01** | `pnpm-lock.yaml` & `--frozen-lockfile` | Open (Offline) | **Open (Offline)** | Confirmed `registry.npmjs.org` unreachable; lockfile untouched. Run `pnpm install --lockfile-only && pnpm install --frozen-lockfile && pnpm audit --prod` in network-connected CI/host. |
| **BLK-02** | Live Supabase DB, Migrations & RLS | Open (External) | **Open (External)** | Requires staging Supabase project credentials and remote migration execution. |
| **BLK-03** | Redis Production Rate-Limiting | Open (External) | **Open (External)** | Requires staging Redis URL; fail-closed logic verified locally in unit tests. |
| **BLK-04** | Authenticated User Export | Closed Locally | **Closed Locally (Staging E2E Pending)** | Verified via unit tests; requires live staging Supabase verification. |
| **BLK-05** | External Adapters (Resend, R2, Sentry, Stripe) | Open (External) | **Open (External)** | Local/mock adapters tested; requires staging provider credentials and webhook secrets. |
| **BLK-06** | Child Safety & Guardian Consent E2E | Closed Locally | **Closed Locally (Staging E2E Pending)** | Out-of-band consent and `can_post_in_conversation` RPC tested with mocks; verify live DB + email adapter in staging. |
| **BLK-07** | Legal / Compliance Sign-off | Open (Governance) | **Open (Governance)** | Human legal/compliance review outside engineering scope. |
| **BLK-08** | Messaging Persistence & Admin Telemetry | Open (Local Integration) | **Closed Locally (Staging E2E Pending)** | Implemented `MessagesModule` (`GET/POST /api/v1/messages/conversations*`), `GET /api/v1/reports/telemetry`, and wired `apps/web/app/messages/page.tsx` & `apps/web/app/admin/page.tsx`. Mocked unit tests pass; live staging DB verification pending. |
| **BLK-09** | Workspace ESLint Toolchain | Open (Offline) | **Open (Offline)** | `NO_ESLINT_INSTALLED` in `node_modules` (only global `/usr/bin/eslint` 6.4.0). Run `pnpm lint` after network-connected `pnpm install`. |
| **BLK-10** | Headless Browser / Playwright E2E | Open (Offline) | **Open (Offline)** | `NO_LOCAL_BROWSER`. Run `pnpm exec playwright install chromium` in CI/staging runner and execute the 14-journey test plan. |
