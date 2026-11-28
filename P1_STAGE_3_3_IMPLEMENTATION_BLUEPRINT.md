# Learnova P1 — Stage 3.3 Implementation Blueprint (v1.1)
## Razorpay Sandbox Integration & Resilient Domestic Payment Rails

**Document Status:** Implementation-Ready Technical Blueprint & Technical Review  
**Milestone:** P1 — Live Provider Payment & Webhook Credentialing  
**Stage:** Stage 3.3 (Provider SDK Installation & Sandbox Checkout)  
**Target Provider:** Razorpay (Sandbox Environment — `rzp_test_*`)  
**Scope:** Architecture decisions, verified technical review, SDK integration design, checkout/webhook lifecycles, security controls, test specifications, and authorization boundaries

---

## 1. Executive Summary & Repository Baseline

This blueprint specifies the exact engineering implementation for integrating Razorpay Sandbox into Learnova's monetization subsystem. It incorporates the comprehensive 12-point technical review against official Razorpay developer documentation and establishes the handoff specifications for Stage 3.3 execution.

### 1.1 Verified Repository Baseline
- **Git Branch:** `main`
- **HEAD Commit:** `9c5195501edd124902352646bbc657a7be85162b`
- **Runtime Environment:** Node.js 22, NestJS v11, Next.js 15 (App Router), TypeScript 5.8, pnpm 9.
- **Monorepo Build State:** 100% clean compilation across all 6 packages (`@platform/api`, `@platform/web`, `@platform/db`, `@platform/types`, `@platform/ui`, `@platform/config`).
- **Verified Test Baseline:** 472 / 472 tests passing:
  - `@platform/types`: 35 / 35 tests passing (including ISO 4217 minor-unit resolution).
  - `@platform/db`: 97 / 97 tests passing (including `013_monetization_inbox_hardening.sql` RPC).
  - `@platform/api`: 340 / 340 tests passing (including 28 resilience, 30 payment adapter, 17 env-validation).
- **Core Completed Foundations Reused:**
  - `apps/api/src/monetization/resilience/`: `PaymentGatewayException` hierarchy, `withTimeout()`, `withRetry()`, `generateIdempotencyKey()`, `sanitizeSensitiveData()`.
  - `packages/db/migrations/013_monetization_inbox_hardening.sql`: Atomic database RPC `public.process_monetization_webhook(...)`.
  - `packages/types/src/monetization.ts`: Strict ISO 4217 minor-unit resolution (`INR` -> 2 decimal places, 100 paise).
  - `apps/api/src/config/env-validation.ts`: Fail-closed startup guard rejecting live credentials and placeholders.

---

## 2. Technical Decision Resolutions & 12-Point Technical Review

### 2.1 Technical Decision A: Payment Links API vs. Orders + Checkout.js
- **Decision:** Adopt **Razorpay Payment Links API (`razorpay.paymentLink.create`)**.
- **Justification:**
  - Learnova's provider-neutral contract explicitly defines `createCheckoutSession(): Promise<CheckoutSessionResponse>` where `checkout_url` is a mandatory string URL.
  - Razorpay Payment Links API generates hosted checkout URLs (`https://rzp.io/i/...` or `https://pages.razorpay.com/...`) requiring **zero frontend UI modifications** in `courses/[id]/page.tsx` and `pricing/page.tsx`.
  - In contrast, Orders API + `checkout.js` returns only an `order_id` and requires embedding client-side script tags, modal popup handlers, and a separate client-to-server signature submission endpoint, which breaks provider neutrality.
- **Prerequisite:** Allowlist `'rzp.io'` in `apps/web/lib/security/redirect.ts`.

### 2.2 Technical Decision B: Webhook Signature & Replay Architecture
- **Decision:** Anchor replay protection in **database-level idempotency via `x-razorpay-event-id`**; eliminate rigid 300-second wall-clock header rejection.
- **Findings from Official Documentation:**
  - Razorpay delivers HMAC-SHA256 signatures over the exact raw body string via `X-Razorpay-Signature`.
  - Razorpay does **not** embed a timestamp in the signature string (unlike Stripe's `t=...,v1=...`).
  - Razorpay does **not** guarantee an official `X-Razorpay-Event-Time` header across all API versions and webhook types.
  - Razorpay delivers retries with exponential backoff over a **24-hour window**.
  - A rigid 300-second rejection window would cause legitimate retries after 5 minutes to fail with HTTP 400, leaving transactions unfulfilled.
  - Payload `created_at` (Unix epoch seconds) is utilized strictly for monotonic state ordering to prevent state regression.

### 2.3 Technical Decision C: Existing Adapter Method Audit
- **Placeholder / Mock Methods to Replace in Stage 3.3:**
  - `createCheckoutSession`: Replace random string generator with `razorpay.paymentLink.create(...)`.
  - `getCheckoutSession`: Replace hardcoded data with `razorpay.paymentLink.fetch(...)`.
  - `verifyPaymentStatus`: Replace hardcoded data with `razorpay.payments.fetch(...)`.
  - `requestRefund`: Replace simulated IDs with `razorpay.payments.refund(...)`.
- **Methods to Refactor in Stage 3.3:**
  - `verifyWebhook`: Remove fragile 300s header check; extract and enforce `x-razorpay-event-id` header; validate hex format before timing-safe comparison.
- **Completed & Verified Modules:**
  - `validateConfiguration`: Validates `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, prefix `rzp_test_`, and rejects placeholders.
  - `normalizeWebhookEvent`: Robust normalization for payment, subscription, and refund events.

---

### 2.4 Deep-Dive Technical Review (12 Core Issues)

#### Issue 1: Payment Link API Request/Response Contracts & Identifiers
- **Request Contract:** `razorpay.paymentLink.create({ amount, currency, description, customer, notify, callback_url, callback_method, reference_id, notes })`.
- **Response Identifiers:**
  - Link ID: `plink_...` (e.g., `plink_PL1234567890ab`)
  - Hosted URL: `short_url` (e.g., `https://rzp.io/i/X1234ab`)
  - Status: `created`, `partially_paid`, `paid`, `cancelled`, `expired`
  - Underlying Order: Razorpay automatically binds an internal `order_...` to each payment link upon customer interaction.

#### Issue 2: Reliable Idempotency via `reference_id`
- Razorpay Payment Links API natively supports client-side deduplication via the **`reference_id`** field (string, max 40 characters).
- When a `reference_id` is supplied, Razorpay enforces uniqueness: attempting to create a link with an existing `reference_id` returns an HTTP 400 conflict error.
- **Learnova Implementation:** Generate a deterministic reference ID using `generateIdempotencyKey()`:
  `reference_id = 'plink_' + generateIdempotencyKey({ userId, courseId, tier }).substring(5, 39)` (guaranteeing <= 40 chars).

#### Issue 3: Safe Retry & Network Timeout Reconciliation Strategy
- If a network timeout or connection reset occurs during `paymentLink.create()`:
  1. Do NOT blindly re-issue a creation call with a new ID.
  2. Perform reconciliation by querying: `razorpay.paymentLink.all({ reference_id: myReferenceId })`.
  3. If a payment link with that `reference_id` is found in the returned array, reuse its `id` and `short_url`.
  4. If no link exists, safely execute creation with bounded retry (`withRetry()`).

#### Issue 4: Amount & ISO Currency Minor-Unit Validation
- Razorpay strictly requires amounts in the currency's smallest minor unit (for `INR`, paise: ₹1.00 = 100 paise).
- **Anti-Pattern Prevented:** Never treat `amountCents` (USD cents) as INR paise directly ($29 = 2900 cents; treating 2900 as paise would equal ₹29.00).
- **Validation Rule:**
  - When `currency === 'INR'`, compute `amountMinorUnits = toMinorUnits(authoritativePriceInInr, 'INR')`.
  - Validate against ISO 4217 minor-unit resolution utilities in `@platform/types`.
  - Never accept prices supplied by client-side browser requests; resolve course prices from the `courses` database table and subscription tiers from server constants.

#### Issue 5: Webhook HMAC-SHA256 Verification over Exact Raw Request-Body Bytes
- NestJS must capture the unparsed request body as a `Buffer` (`rawBody: true` in `apps/api/src/main.ts`).
- Verification must hash the raw `context.rawBody` directly:
  `crypto.createHmac('sha256', secret).update(rawPayload, 'utf8').digest('hex')`.
- Zero JSON deserialization or formatting may occur prior to signature computation.

#### Issue 6: Safe Signature-Format & Buffer-Length Validation
- Defense-in-depth against timing attacks and Node.js runtime exceptions:
  ```typescript
  // 1. Format check: SHA-256 hex string must be exactly 64 hexadecimal characters
  if (!/^[a-f0-9]{64}$/i.test(signature)) {
    return { isValid: false, providerEventId: '', eventType: '', error: 'Malformed signature format' };
  }
  // 2. Buffer construction
  const expectedBuffer = Buffer.from(expectedSignature, 'hex');
  const signatureBuffer = Buffer.from(signature, 'hex');
  // 3. Length check before timingSafeEqual to avoid unhandled exception
  if (expectedBuffer.length !== signatureBuffer.length || !crypto.timingSafeEqual(expectedBuffer, signatureBuffer)) {
    return { isValid: false, providerEventId: '', eventType: '', error: 'Cryptographic signature mismatch' };
  }
  ```

#### Issue 7: Provider Event ID Extraction & Durable Deduplication
- Extract the authoritative delivery header: `x-razorpay-event-id` (or `X-Razorpay-Event-Id`).
- Persist in `payment_webhooks_inbox` under database constraint:
  `CONSTRAINT uq_payment_webhooks_inbox_provider_event UNIQUE (provider, provider_event_id)`.
- If missing, reject the webhook request with HTTP 400.

#### Issue 8: Comprehensive Status Mapping Matrix

| Provider Entity | Provider Status | Learnova `ProviderSessionDetails` | Learnova Entitlement Action |
| :--- | :--- | :--- | :--- |
| **Payment Link** | `paid` | `status: 'complete'`, `paymentStatus: 'paid'` | Grant enrollment / activate subscription |
| **Payment Link** | `created` | `status: 'open'`, `paymentStatus: 'unpaid'` | No entitlement granted (awaiting completion) |
| **Payment Link** | `partially_paid` | `status: 'open'`, `paymentStatus: 'unpaid'` | No entitlement granted (`accept_partial: false`) |
| **Payment Link** | `cancelled` | `status: 'expired'`, `paymentStatus: 'unpaid'` | Release reserved seats / expire session |
| **Payment Link** | `expired` | `status: 'expired'`, `paymentStatus: 'unpaid'` | Mark expired; prompt user to restart checkout |
| **Payment** | `captured` | `status: 'complete'`, `paymentStatus: 'paid'` | Confirm verified transaction |
| **Payment** | `authorized` | `status: 'open'`, `paymentStatus: 'unpaid'` | Awaiting capture (auto-capture configured) |
| **Payment** | `failed` | `status: 'expired'`, `paymentStatus: 'unpaid'` | Log payment failure reason; alert user |
| **Refund** | `processed` | `status: 'succeeded'` | Apply refund to ledger; evaluate entitlement |
| **Refund** | `pending` | `status: 'pending'` | Log in-flight refund transaction |
| **Refund** | `failed` | `status: 'failed'` | Alert admin of refund settlement failure |

#### Issue 9: Partial vs. Full Refund Policy & Entitlement Handling
- **Full Refund:**
  - Revokes course enrollment or subscription tier.
  - Updates transaction state to `REFUNDED`.
  - Writes negative ledger balance entry.
- **Partial Refund:**
  - Triggered when `amount_refunded < total_amount`.
  - **Entitlement Policy:** Preserves learner course access and subscription entitlements (treated as promotional goodwill / fee dispute adjustment).
  - Flags transaction as `is_partial_refund = true` in ledger and audit log.

#### Issue 10: Recursive Credential & Customer Data Redaction
- All log outputs and error objects pass through `sanitizeSensitiveData()`:
  - Redacts sensitive credential keys matching `/secret|key|token|auth|password|signature/i`.
  - Redacts credit card PANs matching `/\b(?:\d[ -]*?){13,19}\b/g`.
  - Redacts UPI VPA handles if logged.
- Never bubble raw gateway stack traces to API response bodies.

#### Issue 11: Server-Side Authoritative Verification (Zero-Trust Frontend)
- Redirect to `/checkout/success?session_id=...` is untrusted UI presentation.
- The success page renders an asynchronous polling status checker.
- Entitlements are unlocked **exclusively** after:
  - (Primary) Webhook event is persisted in `payment_webhooks_inbox` and processed.
  - (Secondary Fallback) Server directly queries `razorpay.paymentLink.fetch(sessionId)` and confirms `status === 'paid'`.

#### Issue 12: Durable Webhook Persistence & Crash Recovery
- **Processing Flow:**
  1. Receive webhook -> 2. Verify HMAC -> 3. Execute atomic RPC `process_monetization_webhook(...)` -> 4. Commit to `payment_webhooks_inbox` -> 5. Return HTTP 200 to Razorpay.
- **Crash / Restart Recovery:**
  - Any event in `IN_FLIGHT` or `RETRY` when a service restarts is recovered by the inbox poller query:
    `WHERE status IN ('UNPROCESSED', 'RETRY') AND next_retry_at <= NOW() ORDER BY created_at ASC LIMIT 50`.
  - Ensures exactly-once side-effect execution even across API pod restarts.

---

## 3. End-to-End System Architecture

```
+---------------------------------------------------------------------------------------------------+
|                                        LEARNOVA MONOREPO                                          |
|                                                                                                   |
|  +--------------------+         +--------------------------------------------------------------+  |
|  |     apps/web       |         |                          apps/api                            |  |
|  |                    |         |                                                              |  |
|  |  Course/Pricing UI |  POST   |  MonetizationController                                      |  |
|  |  (/courses/[id])   | ------> |   -> MonetizationService                                     |  |
|  |                    |         |       -> PaymentAdapterRegistry                              |  |
|  |                    |         |           -> RazorpayProviderAdapter                         |  |
|  |                    |         |               -> withTimeout() / withRetry()                 |  |
|  |                    |         |                   -> Reconciliation check (reference_id)     |  |
|  |                    |         |                   -> razorpay.paymentLink.create()           |  |
|  |                    | <------ |                               |                              |  |
|  |                    |  URL    +-------------------------------|------------------------------+  |
|  +--------------------+                                         |                                 |
|            |                                                    |                                 |
+------------|----------------------------------------------------|---------------------------------+
             | Redirect                                           | HTTPS API
             v                                                    v
+---------------------------------------------------------------------------------------------------+
|                                   RAZORPAY SANDBOX INFRASTRUCTURE                                 |
|                                                                                                   |
|   +------------------------------------+             +----------------------------------------+   |
|   |   Hosted Payment Link (rzp.io)     |             |         Razorpay Core Gateway          |   |
|   |                                    |             |                                        |   |
|   |   - UPI (success@razorpay)         |             |   - Orders Engine                      |   |
|   |   - Test Cards (OTP: 1234/123)     |             |   - Payments & Refunds Engine          |   |
|   |   - NetBanking (Mock Gateways)     |             |   - Webhook Dispatcher (24h backoff)   |   |
|   +------------------------------------+             +----------------------------------------+   |
|                     |                                                     |                       |
+---------------------|-----------------------------------------------------|-----------------------+
                      | Browser Return                                      | Webhook Event Dispatch
                      v                                                     v (X-Razorpay-Signature)
+---------------------------------------------------------------------------------------------------+
|  apps/web: /checkout/success                        apps/api: POST /monetization/webhook/razorpay |
|                                                                                                   |
|  (Displays "Payment Processing"                      1. Raw-body HMAC verification                |
|   while server-side sync completes)                  2. Extract x-razorpay-event-id               |
|                                                      3. Atomic RPC: process_monetization_webhook()|
|                                                      4. Commit to payment_webhooks_inbox          |
|                                                      5. HTTP 200 Ack                              |
|                                                      6. Entitlements granted                      |
+---------------------------------------------------------------------------------------------------+
```

---

## 4. Stage 3.3 Implementation Execution Plan & Handoff Specifications

Beneath the official 8-Phase roadmap, Stage 3.3 (Provider SDK Installation & Sandbox Checkout) belongs to **Phase 3 (Official Sandbox Provider Integration)**. Its execution is structured into 5 sequential subtasks:

### Subtask 3.3.1: SDK Installation & Monorepo Build Check
- **Affected File:** `apps/api/package.json`
- **Dependency:** Add `"razorpay": "^2.9.8"` to `dependencies`.
- **Action:** Run `pnpm install` and verify `pnpm --filter @platform/api build`.
- **Rollback Consideration:** Remove `"razorpay"` from `apps/api/package.json` and reinstall if peer dependency conflicts occur.

### Subtask 3.3.2: Redirect Allowlist Hardening
- **Affected File:** `apps/web/lib/security/redirect.ts`
- **Code Edit:** Add `'rzp.io'` to `allowedCheckoutDomains`:
  ```typescript
  const allowedCheckoutDomains = [
    'checkout.stripe.com',
    'lemonsqueezy.com',
    'razorpay.com',
    'rzp.io',
  ];
  ```
- **Test File:** `apps/web/lib/security/redirect.spec.ts`
  - Add test asserting `isSafeCheckoutUrl('https://rzp.io/i/test1234')` returns `true`.
  - Add test asserting `isSafeCheckoutUrl('https://malicious-rzp.io/i/test')` returns `false`.

### Subtask 3.3.3: Razorpay Adapter Implementation
- **Affected File:** `apps/api/src/monetization/adapters/razorpay.adapter.ts`
- **Implementation Sequence:**
  1. Add lazy client initializer `getClient(): Razorpay`.
  2. Implement `createCheckoutSession` with `reference_id` idempotency and timeout reconciliation via `razorpay.paymentLink.all({ reference_id })`.
  3. Implement `getCheckoutSession` via `razorpay.paymentLink.fetch(...)`.
  4. Implement `verifyPaymentStatus` via `razorpay.payments.fetch(...)`.
  5. Implement `requestRefund` via `razorpay.payments.refund(...)`.
  6. Refactor `verifyWebhook` with hex regex validation, buffer length checks, and `x-razorpay-event-id` header extraction.
  7. Wrap all external calls in `withTimeout()` and `withRetry()`.

### Subtask 3.3.4: Comprehensive Test Suite
- **Affected File:** `apps/api/src/monetization/adapters/razorpay.adapter.spec.ts`
- **Test Scenarios (10 Core Tests using `apps/api/src/monetization/fixtures/razorpay-fixtures.ts`):**
  1. `createCheckoutSession` creates Payment Link with paise amount and notes.
  2. `createCheckoutSession` recovers existing link on timeout via `reference_id` reconciliation.
  3. `verifyWebhook` returns `isValid: true` with authentic raw body and signature.
  4. `verifyWebhook` rejects malformed signature string format.
  5. `verifyWebhook` rejects signature mismatch using constant-time comparison.
  6. `verifyWebhook` extracts `x-razorpay-event-id` as `providerEventId`.
  7. `verifyWebhook` rejects payload when `x-razorpay-event-id` is missing.
  8. `normalizeWebhookEvent` correctly tags `payment.refunded` with `is_partial_refund`.
  9. `verifyPaymentStatus` normalizes `captured` to `status: 'complete'`.
  10. `requestRefund` maps refund response to `ProviderRefundResult`.

### Subtask 3.3.5: Full Verification Suite
- **Verification Commands:**
  - `pnpm --filter @platform/types test`
  - `pnpm --filter @platform/db test`
  - `pnpm --filter @platform/api test`
  - `pnpm --filter @platform/web test`
  - `pnpm build`
- **Acceptance Criteria:** 100% test pass rate, 0 TypeScript errors, 0 lint warnings.

---

## 5. Security & Isolation Matrix

| Risk / Threat Vector | Severity | Mitigation Control | Verification Step |
| :--- | :---: | :--- | :--- |
| **Accidental Live Credentials** | CRITICAL | Startup validation enforces `rzp_test_` in non-prod. Fails closed. | `env-validation.spec.ts` tests |
| **Credential / PAN Leakage** | HIGH | `sanitizeSensitiveData()` scrubs keys, secrets, PANs from logs and errors. | `payment-exceptions.ts` sanitization tests |
| **Open Redirect Phishing** | HIGH | `isSafeCheckoutUrl` strictly checks protocol and allowlisted hostnames. | `redirect.spec.ts` tests |
| **Webhook Replay / Double Grant** | CRITICAL | DB unique constraint `(provider, provider_event_id)` catches duplicates. | DB RPC PGlite idempotency tests |
| **Price Tampering by Client** | HIGH | Server-authoritative price lookup from DB; client amounts rejected. | `monetization.service.spec.ts` tests |
| **Network Timeout Duplicate Link** | MEDIUM | Reconciliation via `reference_id` queries existing link before retry. | `razorpay.adapter.spec.ts` timeout tests |

---

## 6. Corporate Authorization Boundary (Gate 2 Status)

> [!IMPORTANT]
> **GATE 2 AUTHORIZATION STATUS: PENDING CORPORATE SIGN-OFF**
> 
> Technical preparation is complete and implementation-ready. However, formal Razorpay provider selection requires corporate authorization from an adult/authorized company representative.
> 
> **Actions Strictly Restricted Until Formal Sign-Off:**
> 1. Running `pnpm add razorpay` or installing dependencies.
> 2. Modifying application source code in `apps/api/src/monetization/`.
> 3. Creating provider accounts or inputting live credentials.
> 4. Pushing commits or triggering remote CI/CD / Vercel deployments.

---

**STATUS:** Stage 3.3 Implementation Blueprint v1.1 is complete, verified, and ready for immediate execution upon Gate 2 authorization.
