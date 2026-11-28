# LEARNOVA — EXTERNAL SERVICE READINESS MATRIX (PHASE M.1)

**Date:** 2026-11-28  

| Service | Adapter / Integration Status | Configuration / Operational Gap | Staging Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| **Supabase Auth & DB** | Implemented (`DatabaseService`, `JwtStrategy`, `001`–`013`) | Staging project & remote migrations not yet applied (`BLK-02`) | Auth login, RLS cross-user isolation, and `001`–`013` verified live |
| **Redis Rate Limiting** | Fail-closed limiter tested locally | Live `REDIS_URL` not provisioned (`BLK-03`) | `429` burst enforcement & fail-closed on outage verified |
| **Resend Email** | `Resend` adapter + mock fallback implemented | Live `RESEND_API_KEY` & verified `EMAIL_FROM` pending (`BLK-05`) | Guardian consent invitation delivered to test inbox |
| **Cloudflare R2** | S3-compatible adapter implemented | Live R2 bucket & keys pending (`BLK-05`) | Signed upload/download with size/MIME rejection verified |
| **Sentry** | Privacy-scrubbed SDK config implemented | Live `SENTRY_DSN` pending (`BLK-05`) | Test error captured without PII/JWT leakage |
| **Live Malware Scanner** | Integration boundary defined | Live scanner provider/endpoint not wired (`BLK-05`) | EICAR test file blocked before R2 persistence |
| **Payment Webhooks** | Stripe/Lemon Squeezy/Razorpay adapters + `013` inbox | Sandbox webhook secrets pending (`BLK-05`) | Signed webhook ingested, deduplicated, and processed by `service_role` |
