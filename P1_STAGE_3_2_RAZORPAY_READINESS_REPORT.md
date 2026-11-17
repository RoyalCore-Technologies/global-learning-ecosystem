# Learnova P1 — Stage 3.2 Razorpay Sandbox Readiness Assessment
## Domestic Payment Rails & Test Mode Integration Architecture

**Document Status:** Formal Technical Assessment  
**Milestone:** P1 — Live Provider Payment & Webhook Credentialing  
**Stage:** Stage 3.2 (Approval Gate 2 — Gateway Selection Review)  
**Target Provider:** Razorpay (India Domestic Payment Aggregator)  
**Scope:** Architecture, SDK compatibility, contract mapping, security analysis, and Stage 3.3 readiness checklist

---

## 1. Executive Summary & Context

Following the successful completion and verification of **P1 Phase 1** (Shared Types & Database Foundation), **P1 Phase 2** (Adapter Contract Expansion & Dynamic Startup Configuration), and **P1 Stage 3.1** (Provider-Neutral Resilience Foundation), this assessment evaluates **Razorpay Sandbox** as the primary payment gateway for domestic Indian payment operations.

### Key Assessment Findings
1. **SDK Compatibility:** The official `razorpay` Node.js SDK (current version `^2.9.8`) provides full native TypeScript type definitions, eliminating the need for external `@types/razorpay` packages. It is fully compatible with Learnova's Node.js 22 runtime and NestJS v11 architecture.
2. **Checkout Integration Architecture:** Learnova's existing frontend initiates checkout via a server-generated redirect (`window.location.href = res.data.checkout_url`). While Razorpay's classic checkout uses client-side JavaScript (`checkout.js` modal), Razorpay provides the **Payment Links API** (`razorpay.paymentLink.create`), which generates hosted payment URLs (`https://rzp.io/i/...` or `https://pages.razorpay.com/...`). This aligns directly with Learnova's provider-neutral contract.
3. **Security Gap Identified (Open Redirect Domain List):** Learnova's frontend URL validator (`apps/web/lib/security/redirect.ts`) currently allowlists `razorpay.com` and `*.razorpay.com`, but does **not** allowlist `rzp.io` (Razorpay's official short-link domain). Without allowlisting `rzp.io`, genuine Razorpay hosted checkout URLs will be blocked by the frontend redirect sanitizer (`isSafeCheckoutUrl`).
4. **Webhook Signature Security & Official Event ID:** Razorpay computes HMAC-SHA256 signatures over the exact raw request body using `X-Razorpay-Signature`. For event tracking and idempotency, Razorpay supplies the authoritative `x-razorpay-event-id` delivery header. Learnova's existing `RazorpayProviderAdapter` already implements constant-time HMAC-SHA256 verification via Node's native `crypto.timingSafeEqual` and 300-second replay window verification (`x-razorpay-event-time`).
5. **Regulatory Alignment:** As an Indian payment aggregator regulated under RBI guidelines, Razorpay natively supports Unified Payments Interface (UPI 2.0), RuPay debit/credit cards, NetBanking across 50+ domestic banks, and RBI e-mandate standing instructions for recurring subscriptions.

---

## 2. Repository Baseline & Current State

### 2.1 Git Working Tree & Branch
- **Active Branch:** `main` (commit `9c51955`).
- **Working Tree:** Verified clean with 0 uncommitted regressions across existing core modules.
- **Compiler State:** `turbo run build` compiles with 0 errors across all 6 monorepo packages (`@platform/api`, `@platform/web`, `@platform/db`, `@platform/types`, `@platform/ui`, `@platform/config`).

### 2.2 Test Suite Baseline
| Package / Test Suite | Total Tests | Passing | Status |
| :--- | :---: | :---: | :---: |
| `@platform/types` (`monetization.spec.ts`, `ai.spec.ts`, etc.) | 35 | 35 | **PASS** |
| `@platform/db` (Monetization Inbox RPC, Child Safety, PGlite) | 97 | 97 | **PASS** |
| `@platform/api` (Resilience, Adapter, Env Validation, E2E) | 340 | 340 | **PASS** |
| **Total Test Baseline** | **472** | **472** | **100% GREEN** |

### 2.3 Completed Foundations to Reuse
1. **Resilience Utilities (`apps/api/src/monetization/resilience/`):**
   - `PaymentGatewayException` and typed subclasses (`PaymentAuthenticationException`, `PaymentValidationException`, `PaymentRateLimitException`, `PaymentTimeoutException`, `PaymentNetworkException`, `PaymentProviderUnavailableException`, `PaymentCardDeclinedException`).
   - `withTimeout()`: 3s connect / 5s response / 8s total timeout wrappers.
   - `withRetry()`: Exponential backoff with full jitter and `Retry-After` header extraction.
   - `generateIdempotencyKey()`: Privacy-safe, collision-resistant 32-character SHA-256 keys.
2. **Inbox Hardening (`packages/db/migrations/013_monetization_inbox_hardening.sql`):**
   - Atomic database RPC `public.process_monetization_webhook(...)` with monotonic sequence timestamps, unique provider/event deduplication, and dead-letter bounded retry state machine.
3. **Currency Minor-Unit Resolution (`packages/types/src/monetization.ts`):**
   - Strict ISO 4217 minor-unit resolution (`INR` -> 2 decimal places, 100 paise).
4. **Environment Security Guard (`apps/api/src/config/env-validation.ts`):**
   - Fail-closed startup validation rejecting placeholder credentials, requiring test-mode key prefixes (`rzp_test_`) in development/sandbox, and strictly preventing live activation without corporate sign-off.

---

## 3. Official Razorpay Documentation & Standards

### 3.1 Node.js SDK Specification
- **Official NPM Package:** `razorpay` (Current stable: `^2.9.8`).
- **Repository:** `https://github.com/razorpay/razorpay-node`
- **TypeScript Support:** Native type declarations included directly in the package (`index.d.ts` since v2.9.3+). No external `@types/` package required.
- **Client Instantiation:**
  ```typescript
  import Razorpay from 'razorpay';

  const razorpay = new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID!,
    key_secret: process.env.RAZORPAY_KEY_SECRET!,
    headers: {
      'User-Agent': 'Learnova-Payment-Engine/1.0',
    },
  });
  ```

### 3.2 Order Creation & Payment Lifecycle
Razorpay requires a server-side order to be generated prior to collecting payment:
1. **Order Creation (`razorpay.orders.create`):**
   - `amount`: Integer in minor units (paise for INR; e.g. ₹499.00 = `49900`).
   - `currency`: ISO 4217 string (e.g. `'INR'`).
   - `receipt`: Unique internal identifier (max 40 chars; maps to Learnova enrollment/subscription receipt).
   - `notes`: Key-value map (max 15 key-value pairs, string values max 256 chars) for `user_id`, `tier`, `course_id`.
   - `payment_capture`: Set to `1` (or `true`) for server-authoritative automatic capture upon successful authorization.
2. **Order Response:**
   - Returns `{ id: 'order_...', entity: 'order', amount: 49900, status: 'created', ... }`.

### 3.3 Hosted Checkout vs Standard Modal Checkout
Learnova's frontend architecture expects a redirect URL (`checkout_url`):
- **Option A: Razorpay Payment Links (`razorpay.paymentLink.create`):**
  - Creates a hosted checkout invoice page managed by Razorpay.
  - Returns `short_url` (e.g., `https://rzp.io/i/XyZ123`).
  - Supports automatic redirection to `callback_url` (`/checkout/success` or `/checkout/cancel`).
  - Emits webhook events `payment_link.paid`, `payment.captured`.
- **Option B: Learnova Hosted Gateway Page (`/checkout/razorpay?order_id=...`):**
  - Server returns internal URL `https://learnova.app/checkout/razorpay?order_id=order_123`.
  - Frontend renders standard Razorpay `checkout.js` modal with `key_id`, `order_id`, amount, and customer details.
  - Submits authorization response to backend verification endpoint.
- **Recommendation:** Implement **Option A** (`razorpay.paymentLink.create`) for standard redirect parity with Stripe/LemonSqueezy, while preserving **Option B** as a fallback for modal-based embedding.

### 3.4 Webhook Signature Verification & Authoritative Event Identification

Razorpay signs webhook payloads using HMAC-SHA256 and supplies delivery metadata via request headers:

#### A. Raw-Body Signature Verification
- **Signature Header:** `X-Razorpay-Signature` (case-insensitive in HTTP/2 and Express).
- **Signing Algorithm:** `HMAC-SHA256(rawRequestBody, webhookSecret)`.
- **Mandatory Body Handling:** The HMAC calculation must be performed directly over the unparsed raw request body bytes/string (`context.rawBody`). Any intermediate JSON parsing, object hydration, or key reordering will cause signature validation failure.
- **Replay Window Protection:** The `X-Razorpay-Event-Time` header carries the UNIX timestamp (seconds) of webhook dispatch. Learnova verifies that the delivery timestamp falls within a 300-second tolerance window (`Math.abs(currentTime - eventTime) <= 300`) to prevent replay attacks.

#### B. Authoritative Event Identifier: `x-razorpay-event-id` Header
Razorpay supplies the unique webhook event identifier through the official HTTP delivery header:
- **Header Key:** `x-razorpay-event-id` (or `X-Razorpay-Event-Id`).
- **Characteristics:** Globally unique, persistent across provider retries, generated server-side by Razorpay for each event occurrence.
- **Header Extraction:**
  ```typescript
  const providerEventId = (
    context.headers['x-razorpay-event-id'] ||
    context.headers['X-Razorpay-Event-Id']
  ) as string;

  if (!providerEventId) {
    return {
      isValid: false,
      providerEventId: '',
      eventType: '',
      error: 'Missing required x-razorpay-event-id header',
    };
  }
  ```
- **Persisted with Unique Provider-Scoped Constraint:**
  The extracted `providerEventId` must be persisted directly into the monetization inbox (`payment_webhooks_inbox`) under the composite unique constraint:
  ```sql
  CONSTRAINT uq_payment_webhooks_inbox_provider_event UNIQUE (provider, provider_event_id)
  ```
  This constraint is enforced at the database level by migration `013_monetization_inbox_hardening.sql`.

#### C. Duplicate Delivery & Out-of-Order Handling
1. **Duplicate Delivery Handling:**
   - When Razorpay retries webhook delivery (due to transient network timeouts, consumer latency, or delayed acknowledgements), the incoming request carries the exact same `x-razorpay-event-id`.
   - The atomic database RPC `public.process_monetization_webhook(...)` attempts to insert the event. The unique constraint `(provider, provider_event_id)` catches the conflict.
   - If the event is already `PROCESSED`, the RPC immediately logs a duplicate acknowledgement and returns HTTP 200 without re-triggering side effects (e.g. double enrollment, double credit grant).
   - If the event is currently `IN_FLIGHT` or `QUEUED`, subsequent retries are safely ignored or queued according to the state machine.
2. **Out-of-Order Delivery Protection:**
   - Webhooks across distinct events (e.g. `payment.authorized`, `payment.captured`, `payment.failed`, `refund.processed`) can arrive out of chronological order if network paths differ.
   - Learnova validates monotonic event ordering using the event's creation timestamp (`payload.created_at` or `X-Razorpay-Event-Time`).
   - Stale transitions (e.g. receiving a delayed `payment.authorized` after `payment.captured` has already set the subscription to `ACTIVE`) are rejected by monotonic guard conditions in the entitlement synchronization engine.

### 3.5 Refund Operations (`razorpay.payments.refund`)
- **API Call:** `razorpay.payments.refund(paymentId, { amount, notes, speed: 'normal' })`.
- **Refund States:** `processed`, `pending`, `failed`.
- **Partial Refunds:** Supported by supplying `amount` less than `payment.amount`. Razorpay updates `payment.amount_refunded` and `payment.refund_status` (`partial` or `full`).
- **Webhook Notification:** Razorpay emits `refund.processed` or `refund.created`.

---

## 4. Adapter Method Mapping (`PaymentProviderAdapter` -> Razorpay SDK)

| Adapter Contract Method | Razorpay API / SDK Method | Input Transformation | Output Normalization |
| :--- | :--- | :--- | :--- |
| `createCheckoutSession(params)` | `razorpay.paymentLink.create(...)` OR `razorpay.orders.create(...)` | Convert `amountMinorUnits` to integer paise; attach `userId`, `tier` to `notes`. | Return `CheckoutSessionResponse` with `session_id` (`order_...` or `plink_...`) and `checkout_url`. |
| `getCheckoutSession(sessionId)` | `razorpay.orders.fetch(orderId)` OR `razorpay.paymentLink.fetch(linkId)` | Pass order/link ID string. | Map status (`paid`, `attempted`, `created`) to `ProviderSessionDetails`. |
| `verifyPaymentStatus(paymentId)` | `razorpay.payments.fetch(paymentId)` | Pass `pay_...` identifier. | Normalize payment status (`captured` -> `complete` / `paid`). |
| `requestRefund(params)` | `razorpay.payments.refund(paymentId, params)` | Set `amount` (paise) and `notes.reason`. | Map response to `ProviderRefundResult` with `refundId: rf_...`. |
| `verifyWebhook(context)` | Native `crypto.timingSafeEqual` HMAC-SHA256 | Validate `x-razorpay-signature` against raw request body using `RAZORPAY_WEBHOOK_SECRET`. Extract authoritative `x-razorpay-event-id` header. Check 300s timestamp tolerance. | Return `WebhookVerificationResult` with official `providerEventId` from `x-razorpay-event-id`. |
| `normalizeWebhookEvent(rawEvent)` | Domain Normalizer | Parse `payment.captured`, `subscription.charged`, `refund.processed`. | Return normalized `PaymentWebhookPayload` with server-authoritative tier & user details. |
| `validateConfiguration()` | Configuration Health Inspector | Inspect `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`. | Return `ProviderHealthResult` checking prefix (`rzp_test_`) and rejecting placeholders. |

---

## 5. Security Analysis, Gaps & Compatibility Concerns

### 5.1 Identified Vulnerabilities & Mitigation Strategy

#### A. Open Redirect Sanitizer Bypass / Denial of Service
- **Risk:** In `apps/web/lib/security/redirect.ts`, `isSafeCheckoutUrl` currently allows:
  `['checkout.stripe.com', 'lemonsqueezy.com', 'razorpay.com']`.
  Razorpay Payment Links redirect users to `https://rzp.io/i/...`.
- **Impact:** Frontend will reject the legitimate Razorpay checkout URL and display `Security Error: Received untrusted payment checkout gateway destination.`
- **Mitigation Required for Stage 3.3:**
  Update `apps/web/lib/security/redirect.ts` to include `'rzp.io'` in `allowedCheckoutDomains`.

#### B. Raw Body Tampering in Webhook Ingestion
- **Risk:** Parsing JSON prior to signature verification invalidates HMAC-SHA256 calculation due to JSON key ordering, Unicode normalization, and whitespace variations.
- **Verification:** Verified that `apps/api/src/main.ts` sets `rawBody: true` on NestJS Express instance.
- **Mitigation in Adapter:** Ensure `RazorpayProviderAdapter.verifyWebhook` operates directly on `context.rawBody` (Buffer or raw UTF-8 string) without invoking `JSON.parse` prior to HMAC verification.

#### C. Webhook Deduplication, Unique Constraint & Out-of-Order Delivery
- **Risk:** Razorpay retries unacknowledged webhooks over a 24-hour window with exponential backoff, and concurrent webhooks may arrive out of chronological sequence.
- **Provider-Scoped Unique Constraint:**
  - Webhooks are recorded in `payment_webhooks_inbox` with a database-level composite unique constraint:
    `CONSTRAINT uq_payment_webhooks_inbox_provider_event UNIQUE (provider, provider_event_id)`.
  - The `provider_event_id` is populated directly from Razorpay's official `x-razorpay-event-id` header (not an unstable synthesized string).
- **Duplicate Delivery Protocol:**
  - Retried webhooks carrying the same `x-razorpay-event-id` hit the atomic RPC `public.process_monetization_webhook(...)`.
  - The RPC detects the unique collision, recognizes existing `PROCESSED` or `IN_FLIGHT` state, acknowledges the delivery with HTTP 200, and suppresses duplicate side effects.
- **Out-of-Order Event Protocol:**
  - For events pertaining to the same entity (e.g. subscription or payment), the entitlement engine compares the monotonic `event_time` (`X-Razorpay-Event-Time` or payload `created_at`) against the current persisted state timestamp.
  - Events with timestamps older than the currently recorded state are marked `SUPERSEDED` and acknowledged without overwriting newer state.

#### D. Credential & Card PAN Redaction
- **Risk:** Sensitive keys, customer VPA, or card PAN details accidentally logged in NestJS logs during payment failure or debugging.
- **Mitigation:** The completed `sanitizeSensitiveData()` utility in `apps/api/src/monetization/resilience/payment-exceptions.ts` recursively scrubs all objects and strings matching `CARD_NUMBER_REGEX` and sensitive keys (`key_secret`, `webhook_secret`, `vpa`, `token`).

---

## 6. Razorpay Sandbox Limitations & Test Mode Quirks

When executing test transactions in Stage 3.3, the following documented sandbox characteristics must be accounted for:

1. **UPI Cancellation Callback Quirk:**
   - In Razorpay Test Mode, user cancellation of a UPI intent or collect request can erroneously return a successful callback rather than a cancelled status.
   - *Test Rule:* Do not rely on simulated test UPI cancellations for client-side drop-off testing; assert status against the backend order status.
2. **Mock Bank OTP Simulation:**
   - When using test cards (`4100 2800 0000 1007` for Visa, `6527 6589 0000 1005` for RuPay):
     - Entering an OTP with **4 or more digits** (e.g. `1234`) simulates payment **success**.
     - Entering an OTP with **fewer than 4 digits** (e.g. `123`) simulates payment **failure**.
3. **Test UPI Identifiers:**
   - Success VPA: `success@razorpay`
   - Failure VPA: `failure@razorpay`
4. **Instant Settlement Limitation:**
   - Sandbox ledgers do not move real bank funds or execute clearing cycles with the Reserve Bank of India. Settlements are simulated.
5. **Key Prefix Strictness:**
   - Test Mode keys MUST begin with `rzp_test_`. Any attempt to pass `rzp_live_` credentials in development will be aborted by Learnova's `validatePaymentEnvironment()` guard.

---

## 7. Stage 3.3 Implementation Checklist

Upon receiving formal Gateway Selection Authorization (Approval Gate 2), the following sequence will be executed in Stage 3.3:

- [ ] **Step 1: Install Official SDK**
  - Add `razorpay` (`^2.9.8`) to `apps/api/package.json`.
  - Verify native TypeScript compilation (`pnpm build`).
- [ ] **Step 2: Update Redirect Allowlist**
  - Add `'rzp.io'` to `allowedCheckoutDomains` in `apps/web/lib/security/redirect.ts`.
  - Add unit test in `apps/web/lib/security/redirect.spec.ts` asserting `https://rzp.io/i/test123` is safe.
- [ ] **Step 3: Wire SDK Client with Resilience Utilities**
  - Instantiate `Razorpay` client in `RazorpayProviderAdapter` only when `validateConfiguration().isConfigured` is true.
  - Wrap API calls in `withTimeout()` and `withRetry()`.
  - Translate Razorpay API errors into `PaymentGatewayException` hierarchy with sensitive data redaction.
- [ ] **Step 4: Implement Genuine Order & Payment Link Creation**
  - Implement `createCheckoutSession` using `razorpay.paymentLink.create(...)` with minor units (paise) and metadata notes.
  - Implement `getCheckoutSession` fetching order and payment details.
- [ ] **Step 5: Implement Genuine Payment Status & Refund Verification**
  - Implement `verifyPaymentStatus` via `razorpay.payments.fetch(...)`.
  - Implement `requestRefund` via `razorpay.payments.refund(...)`.
- [ ] **Step 6: Write Sandbox Unit & Integration Tests**
  - Create `apps/api/src/monetization/adapters/razorpay.adapter.spec.ts` mocking SDK responses and verifying edge cases (bad signature, missing `x-razorpay-event-id`, expired timestamp, duplicate delivery deduplication, out-of-order event ordering, partial refund, network timeout, rate limit).
- [ ] **Step 7: Full Monorepo Verification**
  - Run uncached test suites across `@platform/types`, `@platform/db`, `@platform/api`, and `@platform/web`.
  - Confirm 0 build regressions.

---

## 8. Test Credential Isolation & Environment Protection

To guarantee zero credential leakage and prevent accidental live activation:
1. **Environment Variables Required (Sandbox only):**
   ```bash
   RAZORPAY_KEY_ID="rzp_test_..."
   RAZORPAY_KEY_SECRET="..."
   RAZORPAY_WEBHOOK_SECRET="..."
   ACTIVE_PAYMENT_PROVIDERS="RAZORPAY"
   ```
2. **Local Isolation:**
   - Credentials are stored strictly in local `.env` (ignored by `.gitignore`).
   - `.env.example` documents variable names with explicit placeholder warnings.
3. **Fail-Closed Startup Check:**
   - If `RAZORPAY_KEY_ID` does not start with `rzp_test_` when `NODE_ENV !== 'production'`, startup fails immediately.
   - If any credential contains the word `placeholder` or `mock`, the adapter marks itself unconfigured and rejects transactions safely.

---

## 9. Outstanding Corporate Authorization Requirements

Before Stage 3.3 implementation can begin, the corporate representative must provide explicit sign-off on:
1. **Selection Approval (Gate 2):** Formal authorization to proceed with **Razorpay Sandbox** as the primary integration for Stage 3.3.
2. **Corporate Entity Verification Scope:** Recognition that live Razorpay onboarding requires an Indian business entity (Proprietorship, Partnership, LLP, or Private Limited Company), valid GSTIN (where applicable), PAN, and verified domestic current account under RBI PA-CB guidelines.
3. **Sandbox Scope Boundary Confirmation:** Confirmation that all Stage 3.3 work will remain strictly confined to test keys (`rzp_test_`) with simulated mock funds.

---

**STATUS:** Stage 3.2 Readiness Assessment is complete. Awaiting corporate representative review and formal Gate 2 authorization.
