# LEARNOVA — MONETIZATION SECURITY AUDIT (PHASE L.1)

**Date:** 2026-11-28  
**Sources:** `apps/api/src/monetization/monetization.controller.ts`, `monetization.service.ts`, `packages/db/migrations/013_monetization_inbox_hardening.sql`

---

## 1. Audited Controls

| Control | Implementation & Evidence | Status |
| :--- | :--- | :--- |
| **Webhook Signature Verification** | `POST /api/v1/monetization/webhooks/:provider` requires byte-accurate `req.rawBody` (`400` if missing/empty) and verifies provider HMAC signatures (Stripe, Lemon Squeezy, Razorpay). | Verified in `monetization.service.spec.ts` |
| **Event Replay Protection** | Rejects stale delivery headers (>300s old) across Stripe/Razorpay/Lemon Squeezy while permitting legitimate delayed retries with fresh delivery headers. | Verified in `monetization.service.spec.ts` |
| **Duplicate Event Handling** | Unique index `uq_payment_webhook_provider_event` on `payment_webhook_events` + `FOR UPDATE` row lock & `SUCCESS` early-return inside `process_monetization_webhook`. | Verified in `monetization.service.spec.ts` & `monetization-inbox.spec.ts` |
| **Entitlement Mutation Authorization** | `process_monetization_webhook` is restricted to `service_role` only; `GET /monetization/entitlements/me` and `POST /monetization/checkout/session` enforce `JwtAuthGuard` + `@CurrentUser()`. | Verified in `monetization-inbox.spec.ts` & `monetization.controller.spec.ts` |
| **Creator Earnings Boundary** | `GET /monetization/creator/earnings` enforces `JwtAuthGuard` + `AUTHORIZED_COURSE_CREATOR_ROLES` (`403` otherwise). | Verified in `monetization.controller.ts` |
| **Subscription Transitions** | Full refunds and immediate cancellations revoke entitlements (`FREE`, `REVOKED`); active/grace periods update `user_entitlements` atomically. | Verified in `monetization-inbox.spec.ts` |
| **Live Payment Processing** | **Not activated**; requires adult-authorized staging provider accounts & secrets (`BLK-05`). | External Blocker |
