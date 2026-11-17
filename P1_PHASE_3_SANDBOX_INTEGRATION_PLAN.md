# Learnova P1 — Phase 3 Sandbox Integration Plan
## Provider SDK Integration, Sandbox Workflows & Error Normalization

**Milestone:** P1 — Live Provider Payment & Webhook Credentialing  
**Document Status:** Implementation Execution Plan  
**Target Phase:** Phase 3 — Official Sandbox Provider Integration  
**Date:** 2026-11-16  
**Current Branch:** `main` (Commit `9c51955`)  

---

## 1. Executive Summary & Repository Context

This plan establishes the technical architecture, provider comparison, execution sequence, and safety controls for **Phase 3: Official Sandbox Provider Integration** of Milestone P1.

### 1.1 Completed Foundation Review (Phases 1 & 2)
The repository possesses a complete, verified foundation ready for provider SDK integration:
- **Phase 1 (Completed & Verified)**:
  - ISO 4217 minor-unit resolution (`packages/types/src/monetization.ts`) supporting 0-decimal (JPY, KRW), 2-decimal (USD, EUR, INR, GBP), and 3-decimal (BHD, KWD) currencies with floating-point drift protection.
  - Hardened database schema migration (`013_monetization_inbox_hardening.sql`) introducing durable webhook statuses (`RECEIVED`, `RETRY_PENDING`, `DEAD_LETTER`), retry scheduling columns (`retry_count`, `next_retry_at`, `last_attempted_at`), and partial polling index `idx_payment_webhooks_inbox_poll`.
  - Atomic PostgreSQL stored procedure `public.process_monetization_webhook(...)` executing subscription upserts, payment ledger insertions, authoritative entitlement synchronization, and webhook status updates in a single database transaction.
  - Reversible rollback migration (`013_monetization_inbox_hardening_rollback.sql`).
- **Phase 2 (Completed & Verified)**:
  - Provider-independent `PaymentProviderAdapter` contract standardizing 7 operations across all gateways.
  - Elimination of hardcoded fallback mock secrets (`whsec_mock_*`) across all adapters.
  - Untrusted payload defense enforcing TypeScript `unknown` and strict object validation.
  - Dynamic startup configuration validation (`validatePaymentEnvironment()`) enforcing fail-closed production rules, placeholder rejection, and zero secret leakage.
  - `PaymentAdapterRegistry` enforcing fail-closed isolation against accidental activation of disabled gateways.
  - Test baseline: **100 passing tests in `apps/api`** (53 legacy + 47 new Phase 2 tests), **35 passing tests in `@platform/types`**, and **97 passing tests in `@platform/db`**.

### 1.2 Phase 3 Objective & Scope Boundaries
Phase 3 transitions Learnova from synthetic sandbox simulations to **genuine provider SDK integration in sandbox/test mode**. 

**Strict Boundaries:**
- **Planning Only in this Document**: No SDK packages will be installed, no source code modified, and no live credentials handled until explicit authorization.
- **Strict Sandbox / Test Scope**: Real financial transactions remain strictly prohibited.
- **Conditional Gateway Status**: Stripe is evaluated as a *conditional sandbox candidate*, not an approved or eligible live provider. Live gateway selection is subject to formal corporate legal review (Approval Gate 2).
- **PCI-DSS SAQ-A Compliance**: Learnova never collects, handles, or stores raw payment card numbers (PAN), CVVs, or banking credentials.

---

## 2. Provider-Neutral Integration Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           LEARNOVA CLIENT (WEB)                             │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │ POST /api/v1/monetization/checkout
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                           MONETIZATION SERVICE                              │
│  - Authoritative Pricing Resolution (Minor Units via ISO 4217)              │
│  - URL Open-Redirect Validation                                             │
│  - Audit Trail Generation                                                   │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │ adapterRegistry.getAdapter(provider)
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                        PAYMENT ADAPTER REGISTRY                             │
│  - Filters active gateways via ACTIVE_PAYMENT_PROVIDERS                     │
│  - Fails closed if requested gateway is inactive or unconfigured            │
└──────────────┬───────────────────────┬───────────────────────┬──────────────┘
               │                       │                       │
               ▼                       ▼                       ▼
    ┌────────────────────┐  ┌────────────────────┐  ┌────────────────────┐
    │StripeProviderAdaptr│  │LemonSqueezyAdapter │  │  RazorpayAdapter   │
    │ (Official Node SDK)│  │ (REST Client / SDK)│  │ (Official Node SDK)│
    └──────────┬─────────┘  └──────────┬─────────┘  └──────────┬─────────┘
               │                       │                       │
               └───────────────────────┼───────────────────────┘
                                       │ Outbound HTTPS (Sandbox APIs)
                                       ▼
                        ┌──────────────────────────────┐
                        │    PROVIDER SANDBOX APIS     │
                        │ - Checkout Sessions API      │
                        │ - Payment Status Queries     │
                        │ - Sandbox Refunds            │
                        └──────────────┬───────────────┘
                                       │ Inbound Webhook (Raw Body + Signature)
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                        WEBHOOK INGESTION CONTROLLER                         │
│  1. Capture pristine raw body (req.rawBody)                                 │
│  2. Verify cryptographic signature via adapter.verifyWebhook()              │
│  3. Persist raw event to payment_webhook_events (status: RECEIVED)          │
│  4. Return HTTP 200 strictly after durable DB transaction commit            │
│  5. Asynchronously process event via process_monetization_webhook RPC       │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 2.1 Provider-Independent Interface Operations
The expanded `PaymentProviderAdapter` contract defines 7 standard operations that each provider integration must fulfill:

```typescript
export interface PaymentProviderAdapter {
  readonly provider: PaymentProvider;

  // 1. Hosted Checkout Session Creation
  createCheckoutSession(params: CreateCheckoutSessionParams): Promise<CheckoutSessionResponse>;

  // 2. Checkout Session Retrieval
  getCheckoutSession(sessionId: string): Promise<ProviderSessionDetails>;

  // 3. Payment Status Query & Verification
  verifyPaymentStatus(paymentIdentifier: string): Promise<ProviderSessionDetails>;

  // 4. Refund Simulation & Execution
  requestRefund(params: RequestRefundParams): Promise<ProviderRefundResult>;

  // 5. Raw Body Cryptographic Signature Verification
  verifyWebhook(context: WebhookVerificationContext): Promise<WebhookVerificationResult>;

  // 6. Strict Event Schema Normalization
  normalizeWebhookEvent(rawEvent: unknown): PaymentWebhookPayload;

  // 7. Dynamic Health & Configuration Audit
  validateConfiguration(): ProviderHealthResult;
}
```

### 2.2 Raw Request Body Capture for Webhook Verification
- Webhook signature algorithms (Stripe HMAC-SHA256, Lemon Squeezy HMAC-SHA256, Razorpay HMAC-SHA256) compute the cryptographic digest over the **exact, unparsed raw byte stream** of the HTTP request body.
- If middleware (e.g. JSON body parser) alters whitespace, Unicode characters, or key ordering prior to signature verification, verification fails cryptographically.
- **Architectural Requirement**:
  - NestJS raw body parsing is activated in `apps/api/src/main.ts` via `NestFactory.create(AppModule, { rawBody: true })`.
  - Ingestion route handlers retrieve `(req as any).rawBody` as a `Buffer` or pristine UTF-8 string and forward it to `adapter.verifyWebhook({ rawBody, headers })`.

### 2.3 Strict Provider Event Schema Validation
Untrusted incoming webhook payloads must be validated before processing:
1. Payloads are accepted as `unknown`.
2. Provider-specific event envelopes are validated using typed guard predicates or schema validators:
   - **Stripe**: Checks for `id` (starts with `evt_`), `type` (event string), and `data.object`.
   - **Lemon Squeezy**: Checks for `meta.event_name` and `data.id`.
   - **Razorpay**: Checks for `event` and `payload.payment.entity`.
3. Sanitization mapping creates an `AllowlistedWebhookPayload` storing only safe operational identifiers (customer ID, subscription ID, minor-unit amounts, currency, tier metadata). All sensitive card details, CVVs, customer IP addresses, and physical addresses are strictly omitted from persistent storage.

### 2.4 Error Normalization & Fault Tolerance
Provider-specific errors must never leak into platform business logic. Phase 3 introduces a normalized exception hierarchy in `apps/api/src/monetization/errors/`:

```
                    ┌───────────────────────────┐
                    │  PaymentGatewayException  │
                    └─────────────┬─────────────┘
                                  │
         ┌────────────────────────┼────────────────────────┐
         ▼                        ▼                        ▼
┌──────────────────┐    ┌──────────────────┐    ┌──────────────────┐
│CardDeclinedExcept│    │RateLimitException│    │SignatureException│
└──────────────────┘    └──────────────────┘    └──────────────────┘
```

- **Timeouts**: All outbound provider SDK network calls must enforce strict connect (3000ms) and response (5000ms) timeouts to prevent thread starvation.
- **Retry Policy**:
  - Transient network failures and HTTP 429 / 502 / 503 / 504 responses are retried using bounded exponential backoff with jitter (initial delay: 500ms, max delay: 4000ms, max attempts: 3).
  - Client errors (HTTP 400 Bad Request, 401 Unauthorized, 404 Not Found) fail immediately without retries.

### 2.5 Client-Side Idempotency & Outbound Key Passing
To prevent duplicate charges during network disconnections or retries:
- `createCheckoutSession()` and `requestRefund()` generate deterministic client idempotency keys (`idempotency_key = hash(userId + courseId/tier + timestampWindow)`).
- These keys are passed in official SDK requests (e.g., Stripe's `{ idempotencyKey }` request option) ensuring provider-side deduplication.

---

## 3. Conditional Provider Strategy & Evaluation

### 3.1 Gateway Comparison Matrix

| Evaluation Dimension | Stripe (Conditional Candidate) | Razorpay (Domestic Candidate) | Lemon Squeezy (MoR Candidate) |
|---|---|---|---|
| **Primary Business Model** | Payment Gateway / Acquirer | Payment Aggregator | Merchant of Record (MoR) |
| **Indian Entity Eligibility** | **Conditional / Selective Onboarding (Invite-Only)**. Requires PA-CB compliance, IEC code, export categorization. | **Full Native Support**. Standard onboarding for registered Indian entities (Pvt Ltd, LLP, Sole Prop). | **Full Global Support**. Indian entities can register without foreign incorporation. |
| **Domestic Payment Rails (India)** | **Unsupported**. Does not support domestic UPI, RuPay, or domestic netbanking. | **Full Native Support**. Comprehensive UPI, RuPay cards, NetBanking across all major Indian banks. | **Unsupported for UPI**. Processes international cards in foreign currencies; converts to INR for buyer. |
| **International Payments** | **Industry Standard**. Accepts Visa, Mastercard, Amex across 135+ currencies. | **Supported**. International card acceptance via RBI export OPGSP regulations. | **Industry Standard**. Accepts global cards, Apple Pay, Google Pay, PayPal. |
| **Tax & Invoicing (GST / VAT)** | Merchant responsibility (Learnova must calculate and file GST/VAT). | Merchant responsibility (Integrated GST e-invoicing available via Razorpay). | **MoR Managed**. Automatically calculates, collects, and remits global sales tax and VAT. |
| **Sandbox Simulator Maturity** | **High**. Test clocks, simulated webhooks, mock failure card triggers, CLI tooling. | **Medium-High**. Sandbox test keys, simulated order payments, dashboard webhook triggers. | **Medium**. Test mode toggle, test order creation, webhook delivery simulator. |
| **SDK Maturity & Typing** | **High**. Official `stripe` Node SDK (v17+), strict TypeScript definitions. | **Medium**. Official `razorpay` Node SDK, standard REST bindings. | **Medium**. Official `@lemonsqueezy/lemonsqueezy.js` SDK & clean JSON:API REST endpoints. |
| **Fee Structure** | ~2%–3% + foreign exchange fee (typically 2% + markup for cross-border). | Domestic: 2% (cards/netbanking), 0% for UPI. International: 3% + currency conversion. | Higher take rate: 5% + $0.50 per transaction (justified by tax handling). |

### 3.2 Strategic Assessment for Learnova

1. **Stripe (Conditional Sandbox Candidate)**:
   - *Pros*: Excellent sandbox tooling, universal documentation, seamless subscription management.
   - *Cons*: Cannot process domestic Indian UPI or RuPay cards; regulatory onboarding in India remains invite-only with stringent export merchant compliance.
   - *Status*: Approved strictly for **sandbox prototyping and technical integration**. Live activation remains blocked pending formal corporate representative review.
2. **Razorpay (Domestic Candidate)**:
   - *Pros*: Indispensable for Indian students and domestic course purchases requiring UPI and local debit cards.
   - *Cons*: International subscriptions require mandate registration (e-mandates via RBI guidelines); sandbox test tools less comprehensive than Stripe.
   - *Status*: Strongest candidate for domestic Indian payments; architectural design fully supports Razorpay adapter wiring.
3. **Lemon Squeezy (Merchant of Record Candidate)**:
   - *Pros*: Solves global VAT/GST compliance without requiring overseas tax registrations; ideal for international creator payouts.
   - *Cons*: Higher transaction fees (5% + 50¢); lacks native UPI support.
   - *Status*: Viable alternative if international tax compliance overhead exceeds gateway margins.

---

## 4. Implementation Sequencing (Phased Delivery)

Phase 3 is divided into 6 granular, independently testable stages:

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ STAGE 3.1: Provider-Neutral Resilience, Errors & Idempotency                │
│ - Normalized Exception Hierarchy                                            │
│ - Outbound Timeout & Retry Utility                                          │
│ - Idempotency Key Generator                                                 │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ STAGE 3.2: Gateway Selection Approval Gate (Gate 2)                         │
│ - Corporate Legal Representative Reviews Business Domicile & Eligibility     │
│ - Formal Sign-off on Candidate Sandbox Gateway                              │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ STAGE 3.3: Official Provider SDK Installation & Sandbox Checkout            │
│ - Install official SDK (e.g. `stripe` v17.x) in apps/api                    │
│ - Wire SDK client initialization with sandbox credentials                   │
│ - Implement genuine createCheckoutSession() and getCheckoutSession()         │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ STAGE 3.4: Webhook Signature Verification & Raw Body Validation             │
│ - Wire provider SDK cryptographic verification (constructEvent)             │
│ - Strict event schema validation & sanitization                             │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ STAGE 3.5: Sandbox Refund Operations                                        │
│ - Implement requestRefund() via provider SDK                                │
│ - Verify partial vs full refund handling against Phase 1 business logic      │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ STAGE 3.6: End-to-End Sandbox Simulation Test Suite & Verification          │
│ - Mocked SDK unit test suite asserting 100% contract compliance             │
│ - Full monorepo uncached test run & TypeScript compilation verification     │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Stage 3.1: Provider-Neutral Resilience, Errors & Idempotency
- **Scope**: Provider-independent.
- **Deliverables**:
  - `apps/api/src/monetization/errors/payment-gateway.exception.ts`
  - `apps/api/src/monetization/utils/retry-policy.util.ts`
  - `apps/api/src/monetization/utils/idempotency.util.ts`
  - Unit tests covering exception mapping, exponential backoff, and idempotency generation.
- **Acceptance Criteria**: All resilience utilities tested with 100% branch coverage; zero provider SDK dependencies.

### Stage 3.2: Formal Gateway Selection Approval Gate (Gate 2)
- **Scope**: Organizational / Legal.
- **Deliverables**: Formal sign-off confirming candidate sandbox gateway (Stripe Sandbox vs Razorpay Sandbox).
- **Acceptance Criteria**: Documented authorization from authorized corporate representative.

### Stage 3.3: Provider SDK Installation & Sandbox Checkout
- **Scope**: Provider-specific.
- **Deliverables**:
  - Add official SDK (e.g. `stripe@^17.0.0`) to `apps/api/package.json`.
  - Wire SDK client in `StripeProviderAdapter` initialized strictly with `STRIPE_SECRET_KEY` (validated to start with `sk_test_`).
  - Implement `createCheckoutSession()` calling provider checkout API with ISO 4217 minor units and client idempotency key.
  - Implement `getCheckoutSession()` and `verifyPaymentStatus()` querying provider session state.
- **Acceptance Criteria**: Sandbox checkout returns genuine provider checkout URL; SDK errors normalized to `PaymentGatewayException`.

### Stage 3.4: Webhook Signature Verification & Raw Body Validation
- **Scope**: Provider-specific.
- **Deliverables**:
  - Update `verifyWebhook()` in provider adapter using official SDK webhook verification (`stripe.webhooks.constructEvent(rawBody, signature, secret, tolerance)`).
  - Strict event schema validation.
- **Acceptance Criteria**: Rejects tampered raw bodies, malformed signatures, and expired timestamps; passes verified events to inbox ingestion.

### Stage 3.5: Sandbox Refund Operations
- **Scope**: Provider-specific.
- **Deliverables**:
  - Implement `requestRefund()` calling provider refund API (`stripe.refunds.create({ charge, amount })`).
  - Support partial refunds (preserving active user entitlement) and full refunds (revoking entitlement).
- **Acceptance Criteria**: Returns structured `ProviderRefundResult`; validates minor-unit refund amounts.

### Stage 3.6: End-to-End Sandbox Simulation Test Suite & Verification
- **Scope**: Full monorepo verification.
- **Deliverables**:
  - Comprehensive unit and integration test suite in `apps/api/src/monetization`.
  - Full uncached run of `@platform/types`, `@platform/db`, and `@platform/api`.
  - Monorepo TypeScript build check (`pnpm build`).
- **Acceptance Criteria**: 100% of existing 100 API tests pass + new sandbox integration tests pass with zero regressions.

---

## 5. Security, Compliance & Data Minimization Requirements

1. **PCI-DSS SAQ-A Compliance**:
   - All checkout flows utilize hosted checkout pages or provider-hosted payment elements.
   - Learnova backend servers never process, inspect, or store raw credit card numbers (PAN), expiration dates, or CVVs.
2. **Credential Protection**:
   - All test keys (`sk_test_*`, `rzp_test_*`, `whsec_*`) must reside strictly in local `.env.local` or secure secret managers.
   - Credentials must never be checked into Git or embedded in test fixtures.
   - Error messages, application logs, and audit entries must mask or omit credential strings.
3. **Webhook Replay Protection**:
   - Strict 300-second timestamp tolerance on incoming webhook headers.
   - Database-level unique constraint `uq_payment_webhook_provider_event` on `(provider, provider_event_id)` prevents replay attacks.
4. **Network Boundaries**:
   - Outbound calls to provider APIs must never be executed inside open PostgreSQL database transactions. Database locks must not be held during external network I/O.

---

## 6. Acceptance Criteria for Phase 3

| ID | Criterion | Verification Method |
|---|---|---|
| **AC-P3-01** | Provider SDK installed cleanly in `apps/api` with zero type collisions | `pnpm build` |
| **AC-P3-02** | Adapter initializes SDK client strictly with validated sandbox credentials | Unit tests in `stripe.adapter.spec.ts` |
| **AC-P3-03** | Sandbox checkout sessions created with server-authoritative ISO 4217 minor units | Automated simulation tests |
| **AC-P3-04** | Webhook verification uses official SDK method against pristine raw request body | Cryptographic verification tests |
| **AC-P3-05** | Provider SDK errors mapped to unified `PaymentGatewayException` hierarchy | Error normalization tests |
| **AC-P3-06** | Outbound requests enforce bounded timeouts (3s connect, 5s response) and retries | Resilience unit tests |
| **AC-P3-07** | Partial refunds preserve user entitlements; full refunds revoke access | End-to-end simulation tests |
| **AC-P3-08** | Client idempotency keys passed on all mutating SDK calls | Network spy / mock assertions |
| **AC-P3-09** | 100% of existing test baseline (100 API tests, 35 types tests, 97 db tests) passes | Monorepo test runner |
| **AC-P3-10** | Monorepo compiles cleanly with zero TypeScript errors or lint warnings | `pnpm build` |

---

## 7. Rollback & Contingency Plan

If issues arise during Phase 3 implementation:
1. **SDK Dependency Rollback**: `pnpm --filter @platform/api remove stripe` cleanly removes the package without affecting core platform modules.
2. **Adapter Contract Safety**: Because the `PaymentProviderAdapter` contract was stabilized in Phase 2, reverting provider adapters to their Phase 2 simulation implementations requires only restoring `stripe.adapter.ts`.
3. **Database Independence**: Phase 3 introduces no database schema changes, ensuring database compatibility remains completely undisturbed.

---

## 8. Unresolved Decisions Requiring Authorization (Approval Gates)

1. **Formal Gate 2 Approval**:
   - Formal corporate legal representative sign-off is required to confirm whether **Stripe** or **Razorpay** is selected as the primary gateway for initial sandbox testing.
2. **Provider Console Provisioning**:
   - Provisioning test API keys and sandbox webhook endpoints within the selected provider's official developer dashboard.

---

**Plan Status:** Completed & Submitted for Review.  
*In accordance with instructions, no application source code has been altered, no dependencies have been installed, and no database migrations have been executed.*
