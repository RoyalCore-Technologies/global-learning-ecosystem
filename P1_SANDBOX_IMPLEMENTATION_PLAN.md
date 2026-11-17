# Learnova — P1 Sandbox Implementation Plan
## Live Provider Payment & Webhook Credentialing

**Document version:** 1.0.0  
**Status:** Implementation Execution Plan (Awaiting Authorization Gate Sign-Off)  
**Milestone:** P1 — Live Provider Payment & Webhook Credentialing  
**Current Milestone Status:** PARTIALLY COMPLETE  
**Execution Scope:** Strictly Sandbox / Test Environments (Zero Live Payment Activation)  
**Date:** 2026-11-15  

---

## 1. Executive Summary

Following the acceptance of **P1 Remediation Specification v1.2.0**, this document establishes a repository-aware, phased engineering implementation plan to elevate Learnova's payment architecture from in-memory simulations into a robust, provider-independent integration supporting genuine provider sandbox transactions.

### Key Objectives
1. **Preserve Verified Foundations:** Retain existing cryptographic HMAC verification (`crypto.timingSafeEqual`), database-level idempotency (`uq_payment_webhook_provider_event`), server-authoritative entitlements (`user_entitlements`), and the 53 passing unit/simulation tests in `apps/api/src/monetization`.
2. **Implement Accepted Spec v1.2.0:**
   - Expand `PaymentProviderAdapter` with outbound sandbox API contracts.
   - Install official provider SDKs starting with approved sandbox candidates.
   - Introduce ISO 4217 currency minor-unit resolution (supporting 0-decimal JPY/KRW and 3-decimal BHD/KWD).
   - Enforce the **Transactional Inbox Pattern** with the mandatory 8-step durable ingestion sequence (HTTP 200 strictly after durable database commit; non-2xx on persistence failures).
   - Enforce database transaction atomicity via a dedicated PostgreSQL stored procedure (`process_monetization_webhook`), keeping external network calls strictly outside database transactions.
   - Enforce Finite State Machine (FSM) state transitions and live provider state queries to defend against out-of-order events.
   - Build administrative dead-letter queue (DLQ) inspection and authorized replay (`POST /api/v1/admin/monetization/inbox/:eventId/replay`) with tamper-proof audit trails.
   - Eliminate hardcoded fallback secrets and implement dynamic startup credential validation.
3. **Strict Sandbox Boundary:** All transactions, API credentials, webhooks, and tests are restricted exclusively to sandbox/test modes (`sk_test_*`, `pk_test_*`, Razorpay Test Mode). Real card processing, live credentials, and live disbursals are strictly prohibited.

---

## 2. Repository Current-State Evidence

### 2.1 Git Working Tree & Branch Verification
- **Branch:** `main`
- **Latest Commit:** `9c51955 feat(monetization): establish M6.1 monetization types, contracts, and database RLS verification`
- **Working Tree State:** Clean with respect to tracked files; uncommitted documentation deliverables (`P1_REMEDIATION_SPECIFICATION.md`, `P1_P2_COMPLETION_AND_EVIDENCE_AUDIT.md`) exist at root.
- **Monorepo Structure:** Turborepo managing `@platform/api`, `@platform/web`, `@platform/db`, `@platform/types`, `@platform/config`, `@platform/ui`.

### 2.2 Inventory of Existing Monetization Components

| Component | Path / Location | Current Implementation State | Reusability in P1 Sandbox |
| :--- | :--- | :--- | :--- |
| **Adapter Interface** | [`apps/api/src/monetization/adapters/payment-provider.adapter.ts`](file:////wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/apps/api/src/monetization/adapters/payment-provider.adapter.ts) | Defines `verifyWebhook`, `normalizeWebhookEvent`, `createCheckoutSession`. Uses `any` in normalization. | **Extend:** Add `getCheckoutSession`, `verifyPaymentStatus`, `requestRefund`, `validateConfiguration`. Upgrade `any` to `unknown`. |
| **Adapter Registry** | [`apps/api/src/monetization/adapters/payment-adapter.registry.ts`](file:////wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/apps/api/src/monetization/adapters/payment-adapter.registry.ts) | Injects Stripe, Lemon Squeezy, Razorpay adapters into a unified map. | **Reuse 100%:** Clean dependency injection pattern. |
| **Stripe Adapter** | [`apps/api/src/monetization/adapters/stripe.adapter.ts`](file:////wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/apps/api/src/monetization/adapters/stripe.adapter.ts) | Raw HMAC SHA-256 verification (`t=`, `v1=`). Synthesizes mock checkout URLs. Hardcoded mock secret fallback. | **Upgrade:** Remove mock fallback; wire real `stripe` SDK for sandbox checkout. |
| **Lemon Squeezy Adapter** | [`apps/api/src/monetization/adapters/lemon-squeezy.adapter.ts`](file:////wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/apps/api/src/monetization/adapters/lemon-squeezy.adapter.ts) | HMAC SHA-256 over raw body. Synthetic URLs. Hardcoded mock secret fallback. | **Upgrade:** Remove mock fallback; retain raw-body verification; prepare for Stage 2. |
| **Razorpay Adapter** | [`apps/api/src/monetization/adapters/razorpay.adapter.ts`](file:////wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/apps/api/src/monetization/adapters/razorpay.adapter.ts) | HMAC SHA-256 over raw body. Synthetic URLs. Hardcoded mock secret fallback. | **Upgrade:** Remove mock fallback; retain raw-body verification; prepare for Stage 3. |
| **Monetization Service** | [`apps/api/src/monetization/monetization.service.ts`](file:////wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/apps/api/src/monetization/monetization.service.ts) | Synchronous webhook ingestion and business execution. Recursive redaction. Authoritative 85/15 split. | **Upgrade:** Separate fast durable inbox ingestion from async processing; introduce atomic DB RPC; add DLQ. |
| **Monetization Controller** | [`apps/api/src/monetization/monetization.controller.ts`](file:////wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/apps/api/src/monetization/monetization.controller.ts) | Webhook ingestion endpoint, entitlements query, checkout session creation, creator earnings endpoint. | **Upgrade:** Update return contract to reflect durable inbox status; add admin replay route. |
| **Database Migrations** | [`packages/db/migrations/010_monetization_webhooks.sql`](file:////wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/packages/db/migrations/010_monetization_webhooks.sql) | `payment_webhook_events`, `user_entitlements`, `payment_transactions`. | **Extend (Migration 013):** Add `retry_count`, `next_retry_at`, expand status check to include `RECEIVED`, `RETRY_PENDING`, `DEAD_LETTER`. Add atomic RPC. |
| **Monetization Types** | [`packages/types/src/monetization.ts`](file:////wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/packages/types/src/monetization.ts) | Core types, pricing matrix, entitlement features, revenue split. | **Extend:** Add currency minor-unit utility and allowlisted payload interfaces. |
| **Existing Test Baseline** | `apps/api/src/monetization/*.spec.ts` | 53 unit/integration tests passing (service, controller, e2e simulation). | **Preserve 100%:** All 53 tests must remain passing. |

---

## 3. Specification-to-Code Gap Analysis

```
┌───────────────────────────────┬───────────────────────────────┬────────────────────────────────┐
│ Specification Requirement     │ Existing Codebase Status      │ Required Remediation Action    │
│ (Spec v1.2.0)                 │ (main branch)                 │                                │
├───────────────────────────────┼───────────────────────────────┼────────────────────────────────┤
│ P1.1 Bidirectional Adapter    │ Inbound webhook only;         │ Expand PaymentProviderAdapter; │
│ Contract                      │ createCheckoutSession mock    │ add getSession, verify, refund │
├───────────────────────────────┼───────────────────────────────┼────────────────────────────────┤
│ P1.2 ISO 4217 Minor Units     │ Hardcoded cents / 100         │ Add getCurrencyDecimals(),     │
│                               │ division everywhere           │ toMinorUnits(), fromMinorUnits │
├───────────────────────────────┼───────────────────────────────┼────────────────────────────────┤
│ P1.3 Official Provider SDK    │ No payment SDKs installed;    │ Install `stripe` package in    │
│                               │ synthetic string generation   │ apps/api; wire sandbox client  │
├───────────────────────────────┼───────────────────────────────┼────────────────────────────────┤
│ P1.4 Durable Webhook Inbox    │ Synchronous execution in      │ Fast HTTP insert & commit;     │
│ (8-Step Sequence)             │ HTTP request handler          │ return 200 strictly after DB   │
├───────────────────────────────┼───────────────────────────────┼────────────────────────────────┤
│ P1.5 DB Transaction Atomicity │ Multi-step individual DB      │ Create atomic PostgreSQL RPC   │
│ & Network Boundaries          │ calls without single commit   │ function; keep network outside │
├───────────────────────────────┼───────────────────────────────┼────────────────────────────────┤
│ P1.6 FSM State Ordering       │ Timestamp comparison only;    │ Enforce state machine rules;   │
│                               │ no downgrade reversal blocks  │ query provider API if out-order│
├───────────────────────────────┼───────────────────────────────┼────────────────────────────────┤
│ P1.7 Payload Allowlisting     │ Recursive blacklist of        │ Strict allowlist DTO filter;   │
│                               │ sensitive keyword strings     │ discard PII & payment tokens   │
├───────────────────────────────┼───────────────────────────────┼────────────────────────────────┤
│ P1.8 Dynamic Startup Config   │ Only checks SUPABASE_URL;     │ Implement dynamic validation   │
│ Validation                    │ hardcoded fallback secrets    │ for ACTIVE_PAYMENT_PROVIDERS   │
├───────────────────────────────┼───────────────────────────────┼────────────────────────────────┤
│ P1.9 Ledger Reconciliation    │ No reconciliation service     │ Implement prototype service    │
│                               │ exists in codebase            │ with pg_advisory_xact_lock     │
├───────────────────────────────┼───────────────────────────────┼────────────────────────────────┤
│ Administrative Replay & DLQ   │ No DLQ state or replay        │ Add status DEAD_LETTER; build  │
│ Endpoint                      │ endpoint exists               │ authenticated admin replay API │
└───────────────────────────────┴───────────────────────────────┴────────────────────────────────┘
```

---

## 4. Provider Eligibility Boundary & Approval Gate

### 4.1 Business & Regulatory Boundary Definition
- **Stripe India Account Status:** Stripe India currently operates under selective invite-only onboarding for Indian legal entities, requiring export merchant status under RBI OPGSP/PA-CB guidelines. It natively supports international card payments (foreign currencies) but **does not natively support domestic Indian UPI or RuPay rails**.
- **Domestic Indian Processing:** If Learnova targets domestic Indian learners paying via UPI or domestic NetBanking, a domestic aggregator (Razorpay) is required.
- **Merchant of Record (MoR):** If entity registration or international tax compliance (EU/UK VAT) is prioritized, Lemon Squeezy provides an MoR model.

### 4.2 Documented Approval Gate
```
[ GATEWAY SELECTION APPROVAL GATE ]
Status: PENDING FORMAL CORPORATE SIGN-OFF
Candidate Selected for Stage 1 Sandbox: Stripe (Global Subscriptions & Courses)
Alternative Stage 1 if Stripe Gated: Razorpay (India Domestic) or Lemon Squeezy (MoR)
Action: No provider accounts will be created or legal terms accepted until authorized
        adult/company representative signs off on the corporate entity domicile.
```

---

## 5. Ordered Implementation Phases

```mermaid
flowchart TD
    Phase1["Phase 1: Shared Types & Database Foundation<br/>- ISO 4217 Minor Units Utility<br/>- Migration 013 (Inbox Statuses, Retries & Atomic RPC)"]
    Phase2["Phase 2: Adapter Contract Expansion & Config Validation<br/>- Expand PaymentProviderAdapter Interface<br/>- Dynamic validatePaymentEnvironment()<br/>- Eliminate Mock Secret Fallbacks"]
    Phase3["Phase 3: Official Sandbox Provider Integration<br/>- Install `stripe` SDK in apps/api<br/>- Implement StripeProviderAdapter Sandbox Checkout<br/>- Sandbox Error Mapping"]
    Phase4["Phase 4: Durable Webhook Inbox & Mandatory Ingestion<br/>- 8-Step Synchronous Ingestion Controller<br/>- HTTP 200 Strictly After DB Commit<br/>- Non-2xx on Persistence Failures<br/>- Duplicate Deduplication"]
    Phase5["Phase 5: Asynchronous Worker, FSM & Administrative DLQ<br/>- Recoverable Inbox Consumer Worker<br/>- Single DB Transaction Execution (RPC)<br/>- FSM State Ordering Defense<br/>- Admin Replay Endpoint with Audit Log"]
    Phase6["Phase 6: Ledger Reconciliation Service Prototype<br/>- PaymentReconciliationService with Advisory Locks<br/>- Bounded Rate-Limiting & Idempotency"]
    Phase7["Phase 7: Comprehensive Verification & Regression<br/>- 53 Existing Tests Preserved (100% Pass)<br/>- New Sandbox & Inbox Test Suites<br/>- Full Uncached Monorepo Suite & Build"]
    Phase8["Phase 8: P1 Final Evidence Report<br/>- Compile P1_IMPLEMENTATION_AND_VERIFICATION_REPORT.md<br/>- Submit for Review"]

    Phase1 --> Phase2 --> Phase3 --> Phase4 --> Phase5 --> Phase6 --> Phase7 --> Phase8
```

---

### Phase 1: Shared Types & Database Foundation

#### 1.1 ISO 4217 Minor Units Utility (`packages/types/src/monetization.ts`)
- Implement `getCurrencyDecimals(currency: string): number` supporting:
  - 0 decimals: `JPY`, `KRW`, `VND`, `CLP`, etc.
  - 3 decimals: `BHD`, `KWD`, `OMR`, `TND`, etc.
  - 2 decimals: `USD`, `EUR`, `GBP`, `INR`, etc.
- Implement `toMinorUnits(amount: number, currency: string): number` and `fromMinorUnits(minor: number, currency: string): number`.
- Add unit tests in `packages/types/src/monetization.spec.ts`.

#### 1.2 Migration `013_monetization_inbox_hardening.sql` (`packages/db/migrations/`)
- Expand `payment_webhook_events` status constraint:
  `CHECK (status IN ('RECEIVED', 'PROCESSING', 'SUCCESS', 'DUPLICATE', 'FAILED', 'RETRY_PENDING', 'DEAD_LETTER', 'IGNORED'))`.
- Add columns:
  - `retry_count integer NOT NULL DEFAULT 0`
  - `next_retry_at timestamptz`
  - `last_attempted_at timestamptz`
- Create index on `(status, next_retry_at)` for efficient consumer polling.
- Create atomic stored procedure `process_monetization_webhook(p_event_id, p_user_id, p_provider, p_tx_id, p_amount, p_currency, p_tier, p_sub_id, p_period_start, p_period_end)` to commit ledger, subscription, entitlement, and webhook status atomically.

---

### Phase 2: Adapter Contract Expansion & Config Validation

#### 2.1 Interface & DTO Expansion (`apps/api/src/monetization/adapters/`)
- In `payment-provider.adapter.ts`:
  - Replace `rawEvent: any` with `unknown` and add Zod/class-validator DTOs.
  - Add method signatures: `getCheckoutSession()`, `verifyPaymentStatus()`, `requestRefund()`, `validateConfiguration()`.
  - Update `CreateCheckoutSessionParams` to use `amountMinorUnits` and `currency`.
- In `payment-adapter.registry.ts`:
  - Retain dependency injection; verify all adapters implement expanded interface.

#### 2.2 Configuration Hardening (`apps/api/src/config/env-validation.ts`)
- Remove hardcoded mock secrets (`whsec_mock_*`) from all three adapters.
- Implement `validatePaymentEnvironment()`:
  - Validates credentials dynamically only for providers listed in `ACTIVE_PAYMENT_PROVIDERS` (default `STRIPE`).
  - Rejects `PAYMENT_MODE=mock` in production.
  - Rejects placeholder strings (`placeholder`, `your-secret`) and test keys (`sk_test_*`) when `NODE_ENV=production`.
  - Never logs secret values in exception messages.
- Update `.env.example` with documented sandbox variables.

---

### Phase 3: Official Sandbox Provider Integration (Stripe)

#### 3.1 Install Official SDK
- Install `stripe` (v17.x) in `apps/api/package.json`.
- Configure client in `StripeProviderAdapter`:
  ```typescript
  import Stripe from 'stripe';
  // Instantiated strictly with sandbox secret key
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, { apiVersion: '2025-01-27.acacia' });
  ```

#### 3.2 Implement Real Sandbox Checkout
- Replace synthetic mock URLs in `StripeProviderAdapter.createCheckoutSession()`:
  - Calls `stripe.checkout.sessions.create({ customer_email, line_items, metadata, mode, success_url, cancel_url })`.
  - Passes server-resolved pricing in minor units.
  - Returns authoritative sandbox URL (`https://checkout.stripe.com/c/pay/cs_test_...`).
- Implement `getCheckoutSession(sessionId)` calling `stripe.checkout.sessions.retrieve()`.
- Implement `verifyPaymentStatus(paymentIntentId)` calling `stripe.paymentIntents.retrieve()`.

---

### Phase 4: Durable Webhook Inbox & Mandatory Ingestion

#### 4.1 Strict 8-Step Ingestion In MonetizationController (`monetization.controller.ts`)
Implement the mandatory sequence:
1. Capture raw request body from request stream.
2. Validate HMAC signature (`stripe-signature`) and enforce 300s timestamp tolerance.
3. Validate payload structure using strongly typed DTO; extract canonical `provider_event_id`.
4. Persist to `payment_webhook_events` with `status = 'RECEIVED'`, storing allowlisted payload.
   - If unique constraint violation (`23505`) occurs -> return HTTP 200 OK `{ received: true, status: 'DUPLICATE' }`.
   - If database connection fails -> return HTTP 500/503 so gateway retries.
5. Commit inbox transaction.
6. **Return HTTP 200 OK `{ received: true, eventId }` strictly AFTER database commit.**
7. Asynchronously trigger consumer processing.

---

### Phase 5: Asynchronous Worker, FSM & Administrative DLQ

#### 5.1 Recoverable Inbox Consumer Worker
- Implement `WebhookConsumerService` in `apps/api/src/monetization/`:
  - Periodically polls or is triggered by inbox events where `status IN ('RECEIVED', 'RETRY_PENDING') AND (next_retry_at IS NULL OR next_retry_at <= now())`.
  - Enforces crash resilience: uncompleted events are picked up automatically upon server restart.
  - Processes each event inside the single atomic PostgreSQL transaction (Phase 1 RPC).
  - Bounded exponential backoff: attempts 1 to 5 (1m, 5m, 15m, 1h, 4h).
  - On 5th failure: transitions to `DEAD_LETTER`, records full error stack, emits alert.

#### 5.2 Finite State Machine (FSM) Protection
- Prevent downgrade reversals: if subscription in DB is `CANCELED` or `REVOKED`, reject events attempting to revert to `ACTIVE` without a new subscription ID.
- Out-of-order resolution: call `adapter.verifyPaymentStatus()` **outside** the database transaction before applying state.

#### 5.3 Administrative Dead-Letter Queue & Replay API
- Add controller endpoints in `MonetizationAdminController`:
  - `GET /api/v1/admin/monetization/inbox/dead-letter`: Lists dead-lettered events (filtered, no secrets).
  - `POST /api/v1/admin/monetization/inbox/:eventId/replay`:
    - **Authorization Guard:** Strictly restricted to authenticated `ADMIN` role (`JwtAuthGuard` + `AdminRoleGuard`).
    - **Protection Against Finalized Replay:** If event has `status === 'SUCCESS'`, reject with `400 Bad Request: Cannot replay finalized event.`
    - **Execution:** Resets `status = 'RECEIVED'`, `retry_count = 0`, triggers consumer.
    - **Audit Log:** Writes tamper-proof entry to `system_audit_logs`.

---

### Phase 6: Ledger Reconciliation Service Prototype

#### 6.1 `PaymentReconciliationService` Implementation
- Implements scheduled cron sweep (hourly):
  - Acquires PostgreSQL advisory transaction lock: `pg_advisory_xact_lock(hashtext('payment_reconciliation'))`.
  - Queries `payment_transactions` for `status = 'PENDING'` older than 60 minutes.
  - Queries provider API with bounded rate-limiting (max 5 req/s), honoring HTTP 429 `Retry-After`.
  - Aligns internal transaction status with provider gateway.
  - **Cardinal Rule:** Never grants entitlements on unverified or pending provider states.
  - Writes audit logs for all reconciled discrepancies.

---

### Phase 7: Comprehensive Verification & Regression Testing

1. **Monetization Baseline Preservation:** Run existing 53 tests in `apps/api/src/monetization` to verify zero regression.
2. **New Test Suites:**
   - `stripe.adapter.spec.ts`: Unit tests verifying Stripe SDK sandbox checkout creation with minor units.
   - `webhook-inbox.spec.ts`: Integration tests verifying the 8-step ingestion sequence, duplicate handling, non-2xx persistence failure handling, and consumer crash recovery.
   - `admin-replay.spec.ts`: Security tests verifying admin role authorization, rejection of finalized event replays, and audit log creation.
   - `currency-units.spec.ts`: Unit tests verifying ISO 4217 conversions across USD, JPY, and BHD.
   - `env-validation.spec.ts`: Tests verifying startup halt on missing credentials or test keys in production.
3. **Full Monorepo Uncached Verification:**
   - Execute `turbo run test --force` across all packages (must maintain 100% pass rate).
4. **Production Build Verification:**
   - Execute `turbo run build` across all packages (0 TypeScript errors, 0 lint warnings).

---

### Phase 8: P1 Final Evidence Report

- Compile `P1_IMPLEMENTATION_AND_VERIFICATION_REPORT.md` documenting:
  - Completed implementation and commit hashes.
  - Sandbox checkout execution evidence.
  - Webhook delivery and idempotency logs.
  - Test suite pass results.
- Submit report and stop for review.

---

## 6. Files, Modules, Dependencies & Tests Affected

```
global-learning-ecosystem/
├── apps/api/
│   ├── package.json                                       # [ADD] `stripe` dependency
│   ├── src/
│   │   ├── config/
│   │   │   └── env-validation.ts                          # [UPDATE] Dynamic validatePaymentEnvironment()
│   │   ├── monetization/
│   │   │   ├── monetization.module.ts                     # [UPDATE] Register WebhookConsumerService & AdminController
│   │   │   ├── monetization.controller.ts                 # [UPDATE] 8-Step durable ingestion sequence
│   │   │   ├── monetization.service.ts                    # [UPDATE] Refactor into durable inbox + async consumer
│   │   │   ├── monetization-admin.controller.ts           # [NEW] Admin DLQ inspection & replay endpoint
│   │   │   ├── webhook-consumer.service.ts                # [NEW] Asynchronous recoverable worker
│   │   │   ├── payment-reconciliation.service.ts          # [NEW] Hourly reconciliation service prototype
│   │   │   ├── adapters/
│   │   │   │   ├── payment-provider.adapter.ts            # [UPDATE] Expanded bidirectional interface & DTOs
│   │   │   │   ├── stripe.adapter.ts                      # [UPDATE] Official Stripe SDK sandbox integration
│   │   │   │   ├── lemon-squeezy.adapter.ts               # [UPDATE] Remove mock secret fallback
│   │   │   │   └── razorpay.adapter.ts                    # [UPDATE] Remove mock secret fallback
│   │   │   └── dto/
│   │   │       ├── allowlisted-webhook-payload.dto.ts     # [NEW] Strict payload allowlist DTO
│   │   │       └── admin-replay.dto.ts                    # [NEW] Admin replay request DTO
│   │   └── test/
│   │       ├── monetization/
│   │       │   ├── stripe.adapter.spec.ts                 # [NEW] Stripe SDK sandbox tests
│   │       │   ├── webhook-inbox.spec.ts                  # [NEW] Ingestion, duplicate & DLQ tests
│   │       │   ├── admin-replay.spec.ts                   # [NEW] Admin replay & authorization tests
│   │       │   └── payment-reconciliation.spec.ts         # [NEW] Reconciliation & lock tests
├── packages/db/
│   ├── migrations/
│   │   └── 013_monetization_inbox_hardening.sql           # [NEW] Inbox statuses, retries & atomic RPC
│   └── src/
│       └── monetization-inbox.spec.ts                     # [NEW] PGlite test for migration 013 & RPC
├── packages/types/
│   └── src/
│       ├── monetization.ts                                # [UPDATE] ISO 4217 minor units & inbox types
│       └── monetization.spec.ts                           # [UPDATE] Currency unit tests
└── .env.example                                           # [UPDATE] Document sandbox payment variables
```

---

## 7. Security, Privacy, Observability & Failure-Mode Analysis

### 7.1 Mandatory Review Condition 1: Duplicate-Event Handling After Confirmed Persistence
- **Sequence:**
  1. Webhook delivers event `evt_123` with valid HMAC signature.
  2. Database inserts into `payment_webhook_events` under `CONSTRAINT uq_payment_webhook_provider_event UNIQUE (provider, provider_event_id)`.
  3. If another delivery of `evt_123` arrives (e.g. gateway duplicate retry), the insert throws PostgreSQL error `23505` (unique_violation).
  4. The ingestion controller catches `23505`, confirms the event already exists durably in the inbox, and **immediately returns HTTP 200 OK `{ received: true, status: 'DUPLICATE' }`**.
  5. The duplicate delivery terminates at the HTTP edge; **it never enqueues a secondary business execution, never increments financial ledgers, and never mutates user entitlements**.

### 7.2 Mandatory Review Condition 2: Secure Administrative Replay Protocol
- **Endpoint:** `POST /api/v1/admin/monetization/inbox/:eventId/replay`
- **Security Controls:**
  1. **Role-Based Authorization:** Protected by `JwtAuthGuard` and `RolesGuard(['ADMIN'])`. Non-admin accounts receive `403 Forbidden`.
  2. **Immutability of Finalized Events:** The handler queries the inbox record. If `status === 'SUCCESS'`, the request is rejected with `400 Bad Request: Cannot replay a successfully processed and finalized payment event.` Replay is strictly permitted only for `status IN ('DEAD_LETTER', 'FAILED')`.
  3. **Forensic Audit Logging:** Before resetting the event status, the handler writes a structured entry to `system_audit_logs`:
     ```json
     {
       "actor_id": "admin_uuid",
       "action": "WEBHOOK_EVENT_REPLAY_REQUESTED",
       "entity_type": "MONETIZATION_INBOX",
       "entity_id": "evt_123",
       "metadata": {
         "provider": "STRIPE",
         "previous_status": "DEAD_LETTER",
         "retry_count_before_replay": 5
       }
     }
     ```
  4. **Safe Enqueueing:** The handler resets `status = 'RECEIVED'`, resets `retry_count = 0`, sets `next_retry_at = now()`, and hands processing to the background worker.

### 7.3 Sensitive Data Protection & PCI Compliance
- **Zero Raw Card Data:** Learnova servers never capture or process card PANs, CVVs, or PINs (PCI SAQ-A compliance via Stripe Checkout).
- **Explicit Payload Allowlisting:** Only approved fields (`provider_event_id`, object IDs, minor amounts, currency, safe metadata) are persisted in `payment_webhook_events.payload`. PII (residential addresses, customer IPs) is stripped.
- **Log Masking:** Payment credentials and secret keys are completely excluded from logs, error messages, and API responses.

---

## 8. Sandbox Test Strategy & Acceptance Criteria Mapping

| Acceptance Criteria (Spec v1.2.0) | Verification Mechanism | Verification Test Suite |
| :--- | :--- | :--- |
| **AC-P1-01:** Official SDK Integration (Stripe) | Verify `stripe` package imported and initialized in `StripeProviderAdapter`. | `stripe.adapter.spec.ts` |
| **AC-P1-02:** Genuine Sandbox Checkout Sessions | Call `createCheckoutSession()`; verify returned URL matches `https://checkout.stripe.com/c/pay/cs_test_...`. | `stripe.adapter.spec.ts` |
| **AC-P1-03:** Sandbox Transaction Completion | Verify test card payment simulation in sandbox environment. | `monetization.e2e-simulation.spec.ts` |
| **AC-P1-04:** Genuine Sandbox Webhook Ingestion | Ingest signed Stripe sandbox webhook payload with valid `stripe-signature`. | `webhook-inbox.spec.ts` |
| **AC-P1-05:** Duplicate & Replayed Webhook Defense | Ingest duplicate event; verify `23505` catch, HTTP 200 `DUPLICATE`, and 0 duplicate transactions. | `webhook-inbox.spec.ts` |
| **AC-P1-06:** Server-Authoritative Entitlements | Verify `user_entitlements` updates strictly after database commit; client return handler polls server state. | `checkout.spec.ts`, `webhook-inbox.spec.ts` |
| **AC-P1-07:** Full & Partial Refund Handling | Test partial refund (retains entitlement) vs full refund (revokes to `FREE`). | `monetization.service.spec.ts` |
| **AC-P1-08:** Elimination of Mock Secrets | Inspect adapter source code; verify zero fallback strings (`whsec_mock_*`). | `env-validation.spec.ts` |
| **AC-P1-09:** Dynamic Startup Validation | Boot app with missing credentials in production; verify startup halts without logging secrets. | `env-validation.spec.ts` |
| **AC-P1-10:** Open-Redirect Protections | Test `success_url` with untrusted domains; verify `400 Bad Request`. | `monetization.service.spec.ts` |
| **AC-P1-11:** 100% Monorepo Test Baseline | Execute `turbo run test --force` across all 6 packages; 0 failures. | Fresh uncached monorepo run |
| **AC-P1-12:** Clean Production Build | Execute `turbo run build`; verify 0 TypeScript errors, 0 lint warnings. | Monorepo build pipeline |

---

## 9. Dependencies & Unresolved Decisions

1. **Provider Account Eligibility Sign-Off:**
   - **Status:** Pending corporate legal representative verification.
   - **Impact on Plan:** If Stripe India onboarding is delayed, Stage 1 can pivot to **Razorpay** (using Razorpay Test Mode) or **Lemon Squeezy** without altering the underlying adapter architecture.
2. **Local Webhook Ingress Tooling:**
   - For developer sandbox testing, Stripe CLI (`stripe listen --forward-to localhost:4000/api/v1/monetization/webhooks/stripe`) is recommended.

---

## 10. Explicit Authorization Gates

Implementation is partitioned by strict authorization boundaries:

- **Gate 1: Approval of this Sandbox Implementation Plan.**  
  *Action:* Authorizes Phase 1 (Shared Types & Migration 013) and Phase 2 (Adapter Interface Expansion).
- **Gate 2: Corporate Representative Gateway Selection Sign-Off.**  
  *Action:* Confirms whether Stripe remains the active Stage 1 gateway or whether Razorpay/Lemon Squeezy is activated first. Authorizes Phase 3 (SDK installation).
- **Gate 3: Sandbox Verification Review.**  
  *Action:* Authorizes testing of the complete sandbox flow prior to final P1 acceptance.

---

**Plan Status:** Completed & Submitted for Review.  
*In accordance with instructions, no application source code has been altered, no dependencies have been installed, and no database migrations have been executed.*
