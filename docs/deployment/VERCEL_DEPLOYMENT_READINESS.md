# Vercel Deployment Readiness Audit (`@platform/web`)

**Target Application:** `apps/web` (`@platform/web`, Next.js `15.5.29`, React `19.0.0`)  
**API Coupling:** NestJS backend (`apps/api`) accessed via `NEXT_PUBLIC_API_URL` and Next.js `/backend-api/:path*` rewrite (`apps/web/next.config.mjs`).

---

## 1. Build, Package & Configuration Status

- **Workspace Package Configuration (`apps/web/package.json`):**
  - `"build": "next build"`, `"start": "next start --port 3000"`, `"lint": "next lint"`.
  - Uses workspace packages `@platform/types` and `@platform/ui` (`transpilePackages: ['@platform/types', '@platform/ui']` configured in `apps/web/next.config.mjs`).
  - Root Monorepo Setting Recommendation on Vercel: Set **Root Directory** to `apps/web` (with **Include source files outside the Root Directory** enabled for pnpm monorepo workspaces) OR build via repository root with `pnpm --filter @platform/web build`.
- **Production Build Check (Observed):**
  - `NEXT_PUBLIC_ENABLE_DEMO_MODE=false pnpm --filter @platform/web build` exited `0`.
  - Prerendered static pages: `19/19`. Dynamic SSR routes and middleware (`94.7 kB`) compiled cleanly.
- **Health Endpoint (`apps/web/app/api/health/route.ts`):**
  - Exposes `GET /api/health` returning HTTP `200` with `ServiceHealth` JSON (`status: 'ok'`, `service: 'platform-web'`, `environment`, `uptimeSeconds`).

---

## 2. Required Environment Variables for Vercel

Derived directly from `.env.example`, `.env.staging.template`, `apps/web/next.config.mjs`, and server/client checks:

### Public Browser Variables (`NEXT_PUBLIC_*`)
| Variable | Requirement | Purpose |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_APP_URL` | Required | Canonical deployed web origin (redirects, callbacks) |
| `NEXT_PUBLIC_API_URL` | Required | Deployed NestJS API origin (`apps/web/next.config.mjs` rewrite & `api-client.ts`) |
| `NEXT_PUBLIC_SUPABASE_URL` | Required | Supabase project REST/Auth endpoint |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Required | Public Supabase anon key (RLS enforced) |
| `NEXT_PUBLIC_ENABLE_DEMO_MODE` | Required (`false` in staging/prod) | Disables demo mode bypasses across routes & `/api/user/export` |
| `NEXT_PUBLIC_ENABLE_AI_ASSISTANT` | Optional feature flag | Enables AI Knowledge Core UI |
| `NEXT_PUBLIC_ENABLE_REGISTRATION` | Optional feature flag | Enables public user signup |
| `NEXT_PUBLIC_ENABLE_COMMUNITY_CREATION` | Optional feature flag | Enables community creation wizard |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Optional (when Stripe enabled) | Client checkout publishable key |
| `NEXT_PUBLIC_SENTRY_DSN` | Optional | Client error telemetry |

### Security Reminders (Vercel Web Project)
- Do **not** set `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, or `DATABASE_URL` with `NEXT_PUBLIC_` prefixes. Server secrets remain strictly in `apps/api` (and optional server routes if introduced later).
- Confirm Supabase **Authentication -> URL Configuration** includes:
  - **Site URL:** `https://<vercel-domain>`
  - **Redirect URLs:** `https://<vercel-domain>/auth/callback`

---

## 3. Pre-Deployment Checklist (No Cloud Actions Executed Locally)

1. Confirm `NEXT_PUBLIC_ENABLE_DEMO_MODE=false` is set for both **Preview** (staging) and **Production** Vercel environments.
2. Point `NEXT_PUBLIC_API_URL` to the deployed `apps/api` container URL and confirm `CORS_ORIGIN` on `apps/api` matches the Vercel origin(s).
3. Configure `/api/health` and `/backend-api/api/v1/health` uptime monitoring after deployment.
4. Apply Supabase SQL migrations `001`–`013` and verify `avatars` bucket policies before enabling live profile uploads.
5. Run end-to-end Playwright smoke flows against staging preview once live Supabase credentials and browser runner are provisioned.
