# Learnova M6.2 — Monetization & Webhook Ingestion API

## 1. Overview
The Monetization & Webhook Ingestion API provides a provider-independent ingestion pipeline for asynchronous payment and subscription lifecycle events. It handles cryptographic webhook validation, timestamp tolerance checks, idempotency tracking, transaction logging, subscription lifecycle management, and automatic entitlement synchronization with M6.1 contracts.

---

## 2. Architecture & Design Principles

```
  ┌───────────────────────┐
  │  Payment Provider     │  (Stripe, Lemon Squeezy, Razorpay)
  └──────────┬────────────┘
             │ HTTP POST with Raw Body & Signature
             ▼
  ┌─────────────────────────────────────────────────────────────┐
  │  POST /api/v1/monetization/webhooks/:provider               │
  │  MonetizationController                                     │
  └──────────┬──────────────────────────────────────────────────┘
             │ Raw Body Buffer + Headers
             ▼
  ┌─────────────────────────────────────────────────────────────┐
  │  PaymentAdapterRegistry & Provider Adapters                 │
  │  - StripeAdapter        (HMAC-SHA256, 300s replay window)   │
  │  - LemonSqueezyAdapter  (HMAC-SHA256)                       │
  │  - RazorpayAdapter      (HMAC-SHA256)                       │
  └──────────┬──────────────────────────────────────────────────┘
             │ Cryptographically verified NormalizedPaymentEvent
             ▼
  ┌─────────────────────────────────────────────────────────────┐
  │  MonetizationService                                        │
  │  1. Idempotency Check (payment_webhook_events)              │
  │  2. Payload Sanitization (redact cards/secrets/tokens)      │
  │  3. Event Processing & Ledger Update (payment_transactions) │
  │  4. Subscription Lifecycle & User Entitlements Sync         │
  │  5. Mark Webhook as PROCESSED                               │
  └─────────────────────────────────────────────────────────────┘
```

### Key Principles
1. **Never Trust Client Claims**: All entitlement grants or revocations occur strictly server-to-server via verified webhook payloads.
2. **Raw Body Cryptographic Verification**: Webhooks verify HMAC-SHA256 signatures against raw request bodies before any business logic is executed.
3. **Replay & Timestamp Protection**: Tolerance windows (default 300 seconds / 5 minutes) reject stale or replayed webhooks.
4. **Idempotency**: Webhook events are tracked in `payment_webhook_events` with unique constraint `(provider, provider_event_id)`. Duplicate deliveries are safely acknowledged with HTTP 200 without executing side effects twice.
5. **Zero Sensitive Card Data**: Raw card PANs, CVVs, and provider private API credentials are never logged or stored. Payload previews are automatically sanitized.
6. **M6.1 Entitlement Synchrony**: Changes synchronize directly with `user_entitlements`, updating `tier` (`FREE`, `PRO_LEARNER`, `CREATOR_PRO`, `ENTERPRISE`), expiration dates, and metadata features (`TIER_ENTITLEMENT_FEATURES`).

---

## 3. Webhook Endpoint Contracts

### 3.1 Ingestion Route
- **URL**: `POST /api/v1/monetization/webhooks/:provider`
- **Supported `:provider` parameters**: `stripe`, `lemonsqueezy`, `razorpay`
- **Request Headers & Signing Rules**:

| Provider | Signature Header | Timestamp Header | Verification Scheme |
| :--- | :--- | :--- | :--- |
| **Stripe** | `stripe-signature` | In header (`t=...,v1=...`) | HMAC-SHA256 over `${timestamp}.${rawBody}` |
| **Lemon Squeezy** | `x-signature` | Request / Event body | HMAC-SHA256 over `${rawBody}` |
| **Razorpay** | `x-razorpay-signature` | `x-razorpay-event-time` | HMAC-SHA256 over `${rawBody}` |

#### Response Codes:
- `200 OK`: Event processed or duplicate event acknowledged safely.
  ```json
  {
    "status": "success",
    "received": true,
    "eventId": "evt_stripe_12345",
    "eventType": "subscription.created",
    "message": "Event processed successfully"
  }
  ```
- `400 Bad Request`: Invalid signature, timestamp tolerance exceeded (> 300s), or missing required headers.
- `404 Not Found`: Unsupported provider slug.

---

### 3.2 User Entitlements Route
- **URL**: `GET /api/v1/monetization/entitlements/me`
- **Authentication**: Bearer JWT (`AuthGuard`, Supabase Auth)
- **Response**:
  ```json
  {
    "userId": "11111111-1111-1111-1111-111111111111",
    "tier": "PRO_LEARNER",
    "isActive": true,
    "features": {
      "unlimitedCourses": true,
      "aiTutorAccess": true,
      "offlineDownloads": true,
      "hdStreaming": true,
      "verifiedCertificates": true,
      "prioritySupport": false,
      "creatorAnalytics": false,
      "customDomain": false
    },
    "expiresAt": "2027-11-13T21:00:00.000Z"
  }
  ```

---

## 4. Supported Event Types & Normalization

All provider events map to normalized `WebhookEventType` definitions:

| Normalized Event Type | Description | System Action |
| :--- | :--- | :--- |
| `subscription.created` | New recurring subscription initialized | Upsert `subscriptions`, upgrade `user_entitlements` |
| `subscription.updated` | Subscription plan or period modified | Update `subscriptions` and `user_entitlements` |
| `subscription.canceled` | Subscription canceled or expired | Mark `subscriptions` canceled, downgrade entitlement |
| `payment.succeeded` | One-off purchase or invoice payment cleared | Log `payment_transactions` (SUCCEEDED), update entitlement |
| `payment.failed` | Charge attempt failed | Log `payment_transactions` (FAILED), flag subscription |
| `payout.processed` | Creator payout transfer completed | Log `payment_transactions` (SUCCEEDED) with payout metadata |
| `refund.created` | Refund issued to customer | Log `payment_transactions` (REFUNDED), reconcile status |

---

## 5. Database Schema & Migrations

Migration: `packages/db/migrations/010_monetization_webhooks.sql`

### 5.1 Tables Created
1. **`payment_webhook_events`**:
   - Primary idempotency ledger.
   - Fields: `id`, `provider`, `provider_event_id`, `event_type`, `status` (`RECEIVED`, `PROCESSED`, `FAILED`, `IGNORED`), `payload` (sanitized JSONB), `error_message`, `created_at`, `processed_at`.
   - Unique Constraint: `(provider, provider_event_id)`.
2. **`user_entitlements`**:
   - User active subscription tiers and feature flags.
   - Fields: `id`, `user_id`, `tier`, `is_active`, `features` (JSONB), `expires_at`, `source_subscription_id`, `updated_at`.
   - Unique Constraint: `(user_id)`.
3. **`payment_transactions`**:
   - Immutable financial transaction ledger.
   - Fields: `id`, `user_id`, `provider`, `provider_transaction_id`, `amount`, `currency`, `status` (`PENDING`, `SUCCEEDED`, `FAILED`, `REFUNDED`), `type` (`PAYMENT`, `PAYOUT`, `REFUND`), `metadata` (JSONB), `created_at`, `updated_at`.
   - Unique Constraint: `(provider, provider_transaction_id)`.

### 5.2 Row Level Security (RLS)
- `payment_webhook_events`: Service role only. No public or learner read/write.
- `user_entitlements`: Learners can read their own row (`auth.uid() = user_id`). Writes restricted to service role.
- `payment_transactions`: Learners can read their own transactions (`auth.uid() = user_id`). Writes restricted to service role.

---

## 6. Local Testing Instructions

### 6.1 Running Tests
```bash
# Test types package
pnpm --filter @platform/types test

# Test database schema and migration 010
pnpm --filter @platform/db test

# Test API monetization module and adapters
pnpm --filter @platform/api test -- src/monetization
```

### 6.2 Testing Webhooks Locally via cURL

1. Set the webhook signing secret in your local environment or `.env.local`:
   ```bash
   STRIPE_WEBHOOK_SECRET=whsec_test_secret_stripe_12345
   ```

2. Generate a valid HMAC signature over your payload:
   ```bash
   PAYLOAD='{"id":"evt_123","type":"customer.subscription.created","data":{"object":{"id":"sub_123","customer":"cus_123","status":"active","metadata":{"user_id":"11111111-1111-1111-1111-111111111111","tier":"PRO_LEARNER"}}}}'
   TIMESTAMP=$(date +%s)
   SIGNATURE=$(echo -n "${TIMESTAMP}.${PAYLOAD}" | openssl dgst -sha256 -hmac "whsec_test_secret_stripe_12345" | sed 's/^.* //')
   ```

3. Post the event to the local API:
   ```bash
   curl -X POST http://localhost:4000/api/v1/monetization/webhooks/stripe \
     -H "Content-Type: application/json" \
     -H "stripe-signature: t=${TIMESTAMP},v1=${SIGNATURE}" \
     -d "${PAYLOAD}"
   ```

---

## 7. Production Configuration & Security Checklist

1. **Environment Variables**:
   - `STRIPE_WEBHOOK_SECRET`: Secret from Stripe Dashboard > Developers > Webhooks.
   - `LEMON_SQUEEZY_WEBHOOK_SECRET`: Signing secret configured in Lemon Squeezy Webhook Settings.
   - `RAZORPAY_WEBHOOK_SECRET`: Secret configured in Razorpay Dashboard > Webhooks.
2. **Reverse Proxy / Ingress Configuration**:
   - Ensure reverse proxies (Nginx, Cloudflare, Traefik) preserve the raw, uncompressed request body without re-encoding or formatting characters.
   - Enforce maximum payload size limits (e.g., 256KB) to avoid memory exhaustion from oversized webhooks.
3. **Database Maintenance**:
   - Schedule periodic archival or cleanup for `payment_webhook_events` older than 90 days.
