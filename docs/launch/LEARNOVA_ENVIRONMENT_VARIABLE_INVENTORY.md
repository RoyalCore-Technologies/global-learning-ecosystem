# LEARNOVA — ENVIRONMENT VARIABLE INVENTORY (PHASE M.1)

**Date:** 2026-11-28  
**Note:** Variable names and validation rules only — **never print or request actual secret values**.

| Variable Name | Component | Required | Demo / Staging / Prod | Secret? | Validation & Failure Behavior |
| :--- | :--- | :--- | :--- | :---: | :--- |
| `NODE_ENV` | API / Web | Yes | `development` / `production` | No | `production` enables strict fail-closed checks |
| `PORT` | API | No (default `4000`) | All | No | Express listen port |
| `API_PREFIX` | API | No (default `api/v1`) | All | No | Global route prefix |
| `SUPABASE_URL` | API / Supabase | Yes (Prod) | Staging / Prod | No | `validateProductionEnvironment()` fails closed if missing/non-HTTPS/placeholder |
| `SUPABASE_ANON_KEY` | API / Supabase | Yes | Staging / Prod | No (public) | Required for Supabase client initialization |
| `SUPABASE_SERVICE_ROLE_KEY` | API / Supabase | Yes (Privileged ops) | Staging / Prod | **Yes** | Required for `service_role` RPCs & admin tasks |
| `SUPABASE_JWT_SECRET` | API / Auth | Yes (HS256) | Staging / Prod | **Yes** | `JwtStrategy` fails auth (`401`) if invalid/missing |
| `NEXT_PUBLIC_SUPABASE_URL` | Web | Yes | Staging / Prod | No | Client/SSR Supabase URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Web | Yes | Staging / Prod | No (public) | Client/SSR Supabase anon key |
| `NEXT_PUBLIC_API_URL` | Web | Yes | Staging / Prod | No | Target backend base URL |
| `NEXT_PUBLIC_ENABLE_DEMO_MODE` | Web | Yes (`false` in staging/prod) | `true` Demo / `false` Staging & Prod | No | Must be `"false"` in staging & prod |
| `REDIS_URL` | API / Redis | Yes (Prod) | Staging / Prod | **Yes** | Fail-closed rate limiting when `NODE_ENV=production` |
| `RESEND_API_KEY` | API / Resend | Conditional | Staging / Prod | **Yes** | Falls back to local mock adapter in dev/test only |
| `EMAIL_FROM` | API / Resend | Conditional | Staging / Prod | No | Verified sender domain required |
| `R2_ENDPOINT`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | API / Cloudflare R2 | Conditional | Staging / Prod | **Yes** (keys) | S3-compatible private bucket storage |
| `MALWARE_SCANNER_ENDPOINT` / `API_KEY` | API / Scanner | Yes before public uploads | Staging / Prod | **Yes** | Upload rejection if scanner unavailable/infected |
| `SENTRY_DSN` | API & Web / Sentry | Recommended | Staging / Prod | No (DSN) | Privacy-scrubbed error telemetry |
| `ACTIVE_PAYMENT_PROVIDERS`, `PAYMENT_MODE` | API / Payments | Yes if billing active | `sandbox` Staging / `production` Prod | No | `validatePaymentEnvironment()` forbids `mock` & test keys in prod |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `LEMON_SQUEEZY_WEBHOOK_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | API / Payments | Required per active provider | Staging / Prod | **Yes** | `validatePaymentEnvironment()` fails closed on missing/placeholder |
| `GEMINI_API_KEY` / `AI_PROVIDER_API_KEY` | API / AI | Optional | Staging / Prod | **Yes** | Falls back to local academic engine on timeout/absence |
