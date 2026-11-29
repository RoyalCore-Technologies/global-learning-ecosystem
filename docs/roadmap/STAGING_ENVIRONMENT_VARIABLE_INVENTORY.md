# LEARNOVA — STAGING ENVIRONMENT VARIABLE INVENTORY

**Date:** 2026-11-29  
**Security Rule:** Names and classifications only — **never print or request actual secret values**.

| Variable Name | Classification | Component | Required in Staging |
| :--- | :--- | :--- | :---: |
| `NODE_ENV` | Public configuration | API / Web | Yes (`production`) |
| `PORT`, `API_PREFIX` | Public configuration | API | Optional (`4000`, `api/v1`) |
| `NEXT_PUBLIC_API_URL` | Public configuration | Web | Yes |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public configuration | Web | Yes |
| `NEXT_PUBLIC_ENABLE_DEMO_MODE` | Public configuration | Web | Yes (`false`) |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | Public configuration | API | Yes |
| `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET` | **Server-side secret** | API | Yes |
| `REDIS_URL` | **Server-side secret** | API | Yes |
| `RESEND_API_KEY`, `EMAIL_FROM` | **Provider credential** / Public config | API | Yes |
| `R2_ENDPOINT`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Public config / **Provider credential** | API | Yes |
| `MALWARE_SCANNER_ENDPOINT`, `MALWARE_SCANNER_API_KEY` | Public config / **Provider credential** | API | Yes before uploads |
| `SENTRY_DSN` | Optional / Telemetry config | API & Web | Recommended |
| `PAYMENT_MODE`, `ACTIVE_PAYMENT_PROVIDERS` | Public configuration | API | Yes (`sandbox`) |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `LEMON_SQUEEZY_WEBHOOK_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | **Provider credential** | API | Per active provider |
| `GEMINI_API_KEY`, `AI_PROVIDER_API_KEY`, `AI_PROVIDER_MODEL` | Optional feature configuration (**Secret**) | API | Optional (local fallback active) |
