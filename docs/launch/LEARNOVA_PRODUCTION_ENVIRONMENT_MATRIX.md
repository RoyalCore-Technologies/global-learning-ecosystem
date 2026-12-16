# Learnova — Production Environment Variable Matrix

**Security Rule:** Never store real secrets in Git or documentation. Use platform secret managers (Vercel, Railway/Fly/ECS, GitHub Secrets).

| Variable | Service | Req/Opt | Visibility | Environments | Purpose & Safe Default | External Cred |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `NODE_ENV` | Web, API, Worker | Required | Server/Build | CI, Staging, Prod | `production` in staging/prod; `test` in Vitest | No |
| `PORT` | API | Optional | Server | All | HTTP port (default `4000`) | No |
| `API_PREFIX` | API | Optional | Server | All | Global route prefix (default `api/v1`) | No |
| `APP_MODE` | API / Worker | Required (Worker) | Server | Staging, Prod | Unset/`api` for HTTP; `worker` for `dist/worker.js` | No |
| `ENABLE_WEBHOOK_WORKER` | Worker | Required (Worker) | Server | Staging, Prod | Must be `'true'` to start `worker.ts` & webhook poller | No |
| `ENABLE_BACKGROUND_QUEUES` | Worker | Required (019 Queues) | Server | Staging, Prod | `'true'` to activate `BackgroundQueueWorkerService` | No |
| `NEXT_PUBLIC_APP_URL` | Web | Required | Public | Staging, Prod | Canonical HTTPS origin (used for HSTS check) | No |
| `NEXT_PUBLIC_API_URL` | Web | Required | Public | Staging, Prod | NestJS API HTTPS origin | No |
| `CORS_ORIGIN` | API | Required | Server | Staging, Prod | Exact Web origin (no wildcard in prod) | No |
| `NEXT_PUBLIC_SUPABASE_URL` | Web, API | Required | Public | Staging, Prod | HTTPS Supabase project URL (`validateProductionEnvironment`) | Yes |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Web, API | Required | Public | Staging, Prod | Supabase public anon key | Yes |
| `SUPABASE_SERVICE_ROLE_KEY` | API, Worker | Required | Server-only | Staging, Prod | Privileged Supabase admin key (never in `apps/web`) | Yes |
| `SUPABASE_JWT_SECRET` | API | Required | Server-only | Staging, Prod | JWT verification secret | Yes |
| `DATABASE_URL` / `PG_URL` | CI / DB Ops | CI/Admin only | Server-only | CI, Ops | Used by `psql` / `postgres-concurrency-gate.mjs` (not runtime API) | Yes |
| `FOUNDER_USER_ID` | API | Optional (Recommended Prod) | Server-only | Staging, Prod | Pins `FounderGuard` to exact Founder UUID | Owner |
| `NEXT_PUBLIC_ENABLE_DEMO_MODE` | Web, API | Required | Public | Staging, Prod | Must be `'false'` in preview/staging/prod | No |
| `CSP_MODE` | Web | Optional | Server/Build | Staging, Prod | `'report-only'` (default) -> `'enforce'` after staging check | No |
| `NEXT_PUBLIC_ENABLE_HSTS` | Web | Optional | Public | Staging, Prod | `'true'` to emit HSTS `max-age=31536000` over HTTPS | No |
| `UPSTASH_REDIS_REST_URL` | Web, API | Prod Required | Server-only | Staging, Prod | HTTPS Upstash REST endpoint for distributed throttling | Yes |
| `UPSTASH_REDIS_REST_TOKEN` | Web, API | Prod Required | Server-only | Staging, Prod | Upstash REST token | Yes |
| `REDIS_REQUIRED` | API | Prod Recommended | Server-only | Prod | `'true'` in multi-replica prod to fail closed | No |
| `RATE_LIMIT_FAIL_CLOSED` | Web, API | Prod Required | Server-only | Staging, Prod | Defaults `true` when `NODE_ENV=production` | No |
| `RESEND_API_KEY` | API, Worker | Prod Required | Server-only | Staging, Prod | Omit in local/preview (`LocalMockEmailAdapter` fallback) | Yes |
| `EMAIL_FROM` | API, Worker | Prod Required | Server-only | Staging, Prod | Verified sender address | Domain |
| `STORAGE_ENDPOINT` / `STORAGE_ACCESS_KEY_ID` / `STORAGE_SECRET_ACCESS_KEY` | API, Worker | Prod Required | Server-only | Staging, Prod | Cloudflare R2 S3 API endpoint & SigV4 keys | Yes |
| `STORAGE_REQUIRED` | API, Worker | Prod Recommended | Server-only | Prod | `'true'` to fail closed if R2 unconfigured | No |
| `MALWARE_SCANNER_URL` / `MALWARE_SCANNER_TOKEN` | Worker, API | Prod Required | Server-only | Staging, Prod | HTTPS ClamAV scanner service endpoint & bearer token | Yes |
| `MALWARE_SCANNER_REQUIRED` | Worker, API | Prod Recommended | Server-only | Prod | `'true'` to fail closed if `MALWARE_SCANNER_URL` is unset/insecure | No |
| `PAYMENT_MODE` | API, Worker | Required | Server-only | All | `'sandbox'` (staging/preview) or `'production'` (never `'mock'` in prod) | No |
| `ACTIVE_PAYMENT_PROVIDERS` | API, Worker | Required | Server-only | All | Comma-separated (`STRIPE`); must be non-empty | No |
| `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` | API, Worker | Required if live | Server-only | Staging (`sk_test_`), Prod (`sk_live_`) | Live keys prohibited in sandbox; test keys prohibited in `PAYMENT_MODE=production` | Yes |
| `GEMINI_API_KEY` | API | Optional | Server-only | Staging, Prod | Falls back to local academic mode when `AI_FALLBACK_TO_LOCAL=true` | Yes |
| `SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN` | API, Web | Recommended | Server / Public | Staging, Prod | Error tracking DSN | Yes |
