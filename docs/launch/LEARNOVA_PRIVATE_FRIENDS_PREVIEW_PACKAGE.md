# Learnova — Private Friends Preview Deployment Package

**Purpose:** Owner-ready, isolated private web preview deployment plan so invited friends can test Learnova as normal users without exposing production data, Founder privileges, real payments, payouts, or unintended external emails.

---

## 1. Recommended Preview Architecture & Access Gate

| Layer | Recommended Hosting | Isolation & Access Control |
| :--- | :--- | :--- |
| **Web (`@platform/web`)** | **Vercel (Hobby / Preview)** + **Vercel Shareable Link** (or Cloudflare Access in front of custom domain) | **Vercel Hobby Protection Clarification:** Native **Password Protection** is a **paid Pro/Enterprise feature** (not available on Hobby). **Vercel Authentication** on Hobby only allows the personal account owner to view deployments (requiring friends to create/use Vercel accounts is inappropriate). **Recommended on Hobby:** Use a **Vercel Shareable Link** (Hobby includes **1 active shareable link** across the account, granting browser access via a secret query parameter without a Vercel login), paired with **Supabase Auth invite-only signups** so uninvited visitors cannot register even if a link is forwarded. |
| **API (`@platform/api`)** | **Railway Hobby / Render Free / Fly.io** (single container via `apps/api/Dockerfile`, `node:22-alpine`, non-root `USER node`, `/health` probe) | `CORS_ORIGIN` locked strictly to the preview web origin. `APP_MODE` left unset (HTTP mode only); `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`) active. |
| **Database & Auth** | **Dedicated Free-Tier Supabase Preview Project** (`learnova-preview`) | Completely separate project, URL, anon key, service-role key, and JWT secret from staging/production. Apply migrations `001`–`019` cleanly. **Synthetic test data only.** |
| **Background Worker** | **Not deployed in Preview** (optional isolated run only if testing `LocalMockEmailAdapter` queue drain) | **Exact Worker Flag Behavior:** `apps/api/src/worker.ts` (`bootstrapWorker()`) requires `APP_MODE=worker` AND `ENABLE_WEBHOOK_WORKER=true`. Inside `WorkerModule`, `WebhookInboxWorkerService` requires `APP_MODE=worker` + `ENABLE_WEBHOOK_WORKER=true`, whereas `BackgroundQueueWorkerService` (`apps/api/src/adapters/background-queue-worker.service.ts`) requires `APP_MODE=worker` + `ENABLE_BACKGROUND_QUEUES=true`. Omitting the worker container in preview prevents background polling side effects; `email_outbox_jobs` / `media_retry_jobs` remain safely queued in DB without external delivery. |
| **Application Email vs. Supabase Auth Email** | **Two Separate Email Paths** | 1. **Application Emails (`apps/api`):** Leave `RESEND_API_KEY` unset so `createEmailAdapter()` (`apps/api/src/adapters/email.adapter.ts`) selects `LocalMockEmailAdapter` (in-memory only, zero external emails).<br>2. **Supabase Auth Emails (signup/reset/invite):** Sent directly by **Supabase Auth's built-in SMTP** (independent of `LocalMockEmailAdapter`), which is rate-limited to **~2–4 emails/hour** on Free tier. To prevent unexpected external emails and rate-limit failures, **disable public signups** in Supabase Auth and pre-create synthetic friend accounts via Supabase Admin / Dashboard (with auto-confirmed email) or issue manual invites within the hourly cap. |
| **Payments & Payouts** | **Disabled / Sandbox Only** | `apps/api/src/config/env-validation.ts` prohibits `PAYMENT_MODE=mock` when `NODE_ENV=production` and requires `ACTIVE_PAYMENT_PROVIDERS` to be non-empty. Set `PAYMENT_MODE=sandbox` and `ACTIVE_PAYMENT_PROVIDERS=STRIPE`, leave `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` **unset** (or non-live), keep `can_receive_payouts: false`, and instruct testers not to use paid checkout flows. No live financial transactions can occur. |
| **Rate Limiting** | **Single-instance in-memory** (or Upstash Redis Free Tier) | `DistributedThrottlerStorage` falls back to in-memory throttling when `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` are unset and `REDIS_REQUIRED` is not `'true'`. Set `RATE_LIMIT_FAIL_CLOSED=false` for single-instance preview without Redis. |
| **AI Assistant** | **Local Academic Fallback** | Leave `GEMINI_API_KEY` unset with `AI_FALLBACK_TO_LOCAL=true` to avoid AI API billing. |

### Estimated Monthly Cost & Free-Tier Limitations
- **Vercel Hobby (`$0/mo` guaranteed free within Hobby limits):** Limited to **1 active Shareable Link**; native Password Protection is NOT included.
- **Supabase Free Tier (`$0/mo` guaranteed free within limits):** 500 MB database, 50,000 MAUs, **pauses after 7 days of inactivity** (causes ~1–2 minute wake-up delay if idle), and built-in Auth SMTP is strictly rate-limited (~2–4 emails/hr).
- **API Container Compute (`$0–$5/mo`):**
  - *Render Free (`$0/mo`):* Limited free compute hours; **spins down after 15 minutes of inactivity**, causing **~30–60s cold-start latency** on the first request.
  - *Railway Hobby (`$5/mo` base) or Fly.io (low-usage pay-as-you-go `~$0–$5/mo`):* Avoids 15-minute idle spin-down for smoother friend testing.
- **Total Estimated Cost:** **`$0/mo` (with idle cold starts on Render Free + Supabase 7-day pause) to `~$5/mo` (warm API container on Railway/Fly)**.

---

## 2. Environment Variables (No Secrets Included)

### Web (`@platform/web`)
| Variable | Preview Value / Format | Purpose |
| :--- | :--- | :--- |
| `NODE_ENV` | `production` | Production Next.js build & runtime |
| `NEXT_PUBLIC_APP_URL` | `https://<preview-web-domain>` | Canonical preview URL & HSTS check |
| `NEXT_PUBLIC_API_URL` | `https://<preview-api-domain>` | NestJS API origin for client & `/backend-api` rewrite |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<preview-project-id>.supabase.co` | Dedicated preview Supabase URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `<preview-supabase-anon-key>` | Public anon key for preview project only |
| `NEXT_PUBLIC_ENABLE_DEMO_MODE` | `false` | Blocks `?demo=true` & `learnova_demo_active` bypass in `middleware.ts` |
| `NEXT_PUBLIC_ENABLE_COMMUNITY_CREATION` | `true` | Allows friends to test community creation |
| `NEXT_PUBLIC_ENABLE_AI_ASSISTANT` | `true` | Enables AI assistant UI with local fallback |
| `NEXT_PUBLIC_ENABLE_HSTS` | `true` | Enables `Strict-Transport-Security: max-age=31536000` over HTTPS |
| `CSP_MODE` | `report-only` (default) | Keeps `Content-Security-Policy-Report-Only` safe during preview |

*(Note: `apps/web/app/auth/register/page.tsx` calls `supabase.auth.signUp()` directly and does not gate on `NEXT_PUBLIC_ENABLE_REGISTRATION`. Server-side invite-only control MUST be enforced in **Supabase Dashboard → Authentication → Providers → Email → Disable "Allow new users to sign up"**.)*

### API (`@platform/api`)
| Variable | Preview Value / Format | Purpose |
| :--- | :--- | :--- |
| `NODE_ENV` | `production` | Enforces `validateProductionEnvironment()` |
| `PORT` | `4000` | Container HTTP port (`HEALTHCHECK` on `/health`) |
| `API_PREFIX` | `api/v1` | Global route prefix |
| `CORS_ORIGIN` | `https://<preview-web-domain>` | Strict single-origin CORS |
| `SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_URL` | `https://<preview-project-id>.supabase.co` | Must be HTTPS (`validateProductionEnvironment`) |
| `SUPABASE_ANON_KEY` | `<preview-supabase-anon-key>` | Preview project anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | `<preview-supabase-service-role-key>` | Server-only; never expose to `apps/web` |
| `SUPABASE_JWT_SECRET` | `<preview-supabase-jwt-secret>` | Preview JWT verification |
| `DATABASE_URL` | `<preview-supabase-postgres-url>` | Preview Postgres connection string |
| `PAYMENT_MODE` | `sandbox` | Required (`mock` is prohibited when `NODE_ENV=production`) |
| `ACTIVE_PAYMENT_PROVIDERS` | `STRIPE` | Required non-empty; leave live keys unset |
| `RATE_LIMIT_FAIL_CLOSED` | `false` (when Redis is omitted) | Enables single-instance in-memory throttling safely |
| `AI_FALLBACK_TO_LOCAL` | `true` | Local AI fallback without external billing |
| `NEXT_PUBLIC_ENABLE_DEMO_MODE` | `false` | Disables demo mode reporting |

**Do NOT set in Preview:** `FOUNDER_USER_ID`, `RESEND_API_KEY`, `STRIPE_SECRET_KEY` (`sk_live_*`), `RAZORPAY_KEY_ID` (`rzp_live_*`), `ENABLE_WEBHOOK_WORKER`, `ENABLE_BACKGROUND_QUEUES`, `APP_MODE=worker`.

---

## 3. Security & Privacy Verification Summary

- **Demo Mode Disabled:** `NEXT_PUBLIC_ENABLE_DEMO_MODE=false` blocks `?demo=true` and `learnova_demo_active` cookie bypasses in `apps/web/lib/supabase/middleware.ts`, `server.ts`, and `/api/user/export/route.ts`.
- **Server-Side Registration Gate:** Disabling public signups in Supabase Auth prevents uninvited users from creating accounts even if the preview URL leaks.
- **Founder Exclusivity:** `FounderGuard` (`apps/api/src/auth/guards/founder.guard.ts`) verifies live DB `profiles.role === 'FOUNDER'`, `!is_banned`, `!is_tombstoned`, and optional `FOUNDER_USER_ID`. `apps/web/app/founder/page.tsx` queries `/api/v1/founder/overview` and `/api/v1/founder/audit-logs` with no demo bypass. Never assign `FOUNDER` to any friend test account.
- **No Production Leakage:** Dedicated `learnova-preview` Supabase project uses synthetic accounts/data and separate keys/secrets.
- **Security Headers:** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `Strict-Transport-Security` (when `NEXT_PUBLIC_ENABLE_HSTS=true` and HTTPS), and `Content-Security-Policy-Report-Only` active on all Next.js routes.

---

## 4. Friend-Testing Checklist

Test using **synthetic accounts and test data only** (no real minors' data, no real payment cards):

- [ ] **Preview Gate & Auth:** Confirm uninvited visitors cannot load the app without the Vercel Shareable Link, and public self-signup is rejected by Supabase Auth when disabled.
- [ ] **Login & Session:** Sign in with owner-issued synthetic test credentials, refresh session, log out, and log back in.
- [ ] **Profile & Safety:** View and edit `/profile/edit`, check `/profile/safety` age-tier controls, and confirm no sensitive fields leak on public `/profile/[username]`.
- [ ] **Courses & Learning:** Browse `/courses`, filter by level/tier, open a course detail page, and enroll in a free track.
- [ ] **Communities & Posts:** Open `/communities`, create a community, view a post detail page, and test `/bookmarks`.
- [ ] **Messaging & Notifications:** Test `/messages` and `/notifications` between two synthetic adult test accounts.
- [ ] **Language Switching & RTL:** Switch between English, Arabic (`ar` — verify RTL layout flip and directional icons), Hindi (`hi`), and Telugu (`te`); confirm unsaved form state is preserved.
- [ ] **Accessibility:** Tab through header, language switcher (Arrow keys, Enter, Escape), and main forms; verify focus indicators.
- [ ] **Mobile Responsiveness:** Check 375px mobile viewport on `/`, `/courses`, `/communities`, and `/messages` for horizontal overflow.
- [ ] **Negative Security Checks:** Confirm `/founder` and `/admin` return Access Denied for ordinary test accounts, and no real payment/payout transfer is possible.

---

## 5. Deployment Runbook & Rollback

### Owner Prerequisites (Manual Approvals Required)
1. **Approve Git Commit/Push:** Review uncommitted local worktree changes and push to a preview branch on an authorized networked machine.
2. **Create Dedicated Preview Supabase Project (`learnova-preview`):** Separate Free-tier project; never reuse staging or production.
3. **Lock Down Preview Auth:** In Supabase Dashboard → Authentication → Providers → Email, **disable "Allow new users to sign up"**; set Site URL to `https://<preview-web-domain>` and Redirect URLs to `https://<preview-web-domain>/**`. Pre-create 3–5 synthetic adult test accounts (auto-confirmed) or send individual invites (respecting the ~2–4/hr Free-tier email cap).

### Exact Commands (Run by Authorized Owner)
```bash
# 1. Verify migrations locally before pushing to preview DB
node scripts/db/verify-migrations.mjs

# 2. Apply migrations 001–019 to the dedicated PREVIEW Supabase database ONLY
# (Double-check PREVIEW_DATABASE_URL points to learnova-preview, NEVER prod/staging)
for f in packages/db/migrations/0[0-9][0-9]_*.sql; do
  echo "Applying $f..."
  psql "$PREVIEW_DATABASE_URL" -v ON_ERROR_STOP=1 -f "$f"
done

# 3. Build & smoke-test API container locally (optional)
docker build -f apps/api/Dockerfile -t learnova-api:preview .

# 4. Deploy API container (Railway / Render / Fly) with Preview API env vars
# Verify health probe after deploy (allow ~30-60s if on Render Free cold start):
curl -fsS "https://<preview-api-domain>/health"

# 5. Deploy Web (Vercel Hobby) with Preview Web env vars
# In Vercel Dashboard -> Project -> Deployment Protection:
#   - Enable Vercel Authentication
#   - Generate 1 Shareable Link and share ONLY with invited friends
```

### Rollback & Teardown Procedure
- **Revoke Friend Access Immediately:** In Vercel Dashboard → Project → Deployment Protection, **revoke/delete the Shareable Link** (instant access cutoff) or delete/pause the preview deployment.
- **API Rollback:** Scale the preview API service to `0` instances or roll back to the previous container revision.
- **Database Teardown:** Delete or pause the isolated `learnova-preview` Supabase project once friend testing concludes.
