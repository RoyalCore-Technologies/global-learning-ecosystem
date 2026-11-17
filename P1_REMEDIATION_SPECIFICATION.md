# Learnova — P1 Remediation Specification
## Live Provider Payment & Webhook Credentialing

**Document version:** 1.2.0 (Durable Webhook Acknowledgement & Database Boundary Clarifications Applied)  
**Document status:** Proposed Technical Specification (Awaiting Formal Stakeholder Sign-Off)  
**Milestone:** P1 — Live Provider Payment & Webhook Credentialing  
**Current status:** PARTIALLY COMPLETE  
**Scope:** Planning and Technical Specification Only (Strictly No Code Changes or Dependency Installation in this Phase)  
**Author:** Senior Systems Architect & FinTech Security Specialist  
**Date:** 2026-11-15  

---

## Document Revision History

| Version | Date | Author | Summary of Changes |
| :--- | :---: | :--- | :--- |
| **1.0.0** | 2026-11-15 | Senior Systems Architect | Initial proposed remediation specification covering provider abstraction, SDK evaluation, sandbox checkout, webhook hardening, and acceptance criteria. |
| **1.1.0** | 2026-11-15 | Senior Systems Architect | **Targeted Corrections:**<br>1. Clarified Stripe India account eligibility, distinguishing international export cards from domestic Indian rails (UPI/NetBanking).<br>2. Established formal Provider Selection Approval Gate before implementation.<br>3. Corrected provider webhook specifications against official documentation (eliminated hypothetical timestamp headers for Lemon Squeezy & Razorpay).<br>4. Added Durable Webhook Event-Inbox / Queue processing pattern.<br>5. Mandated single database transaction atomicity for webhook mutations (outbox/inbox).<br>6. Replaced naive timestamp ordering with FSM permitted state transitions and authoritative state retrieval.<br>7. Upgraded configuration validation to dynamically validate enabled providers without hardcoding Stripe.<br>8. Replaced `any` with `unknown` and validated DTOs; introduced ISO 4217 currency minor-unit handling.<br>9. Hardened reconciliation with distributed locking, bounded retries, and rate-limit handling.<br>10. Upgraded sensitive data defense from blacklisting to explicit payload allowlisting.<br>11. Added official provider documentation citations. |
| **1.2.0** | 2026-11-15 | Senior Systems Architect | **Final Architectural Clarifications:**<br>1. Explicitly mandated the 8-step durable webhook ingestion sequence in Section 4.4 (HTTP 200 strictly issued only after successful database commit of the inbox record; non-2xx returned on persistence failures).<br>2. Documented consumer crash recovery and operator dead-letter queue (DLQ) inspection/replay procedures.<br>3. In Section 4.5, established explicit boundaries between local PostgreSQL transactions and external provider network calls (prohibited holding database transactions open across network calls; mandated outbox, idempotency keys, and reconciliation for recovery).<br>4. Reaffirmed staged provider strategy (Stripe, Lemon Squeezy, Razorpay) pending corporate representative approval. |

---

## 1. Objective

The objective of Milestone **P1** is to elevate Learnova's existing payment architecture from an in-memory simulation into a robust, secure, provider-independent payment integration that supports genuine provider sandbox transactions, resilient multi-gateway webhook processing, and automated entitlement reconciliation.

This remediation maintains strict provider neutrality, prevents vendor lock-in, eliminates insecure fallback configurations, and preserves the verified security foundations established in prior milestones.

---

## 2. Existing Implementation to Preserve

The audit (`P1_P2_COMPLETION_AND_EVIDENCE_AUDIT.md`) verified that core architectural and cryptographic foundations are fully implemented and passing tests. **These components must be preserved without regression:**

1. **Multi-Provider Adapter Registry:**
   - [`PaymentProviderAdapter`](file:////wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/apps/api/src/monetization/adapters/payment-provider.adapter.ts) contract and [`PaymentAdapterRegistry`](file:////wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/apps/api/src/monetization/adapters/payment-adapter.registry.ts) dependency injection.
2. **Cryptographic Signature Verification:**
   - Raw body HMAC-SHA256 signature verification using native `crypto.timingSafeEqual` in `stripe.adapter.ts`, `lemon-squeezy.adapter.ts`, and `razorpay.adapter.ts`.
3. **Database-Level Webhook Idempotency:**
   - Table `payment_webhook_events` with unique constraint `uq_payment_webhook_provider_event (provider, provider_event_id)` defined in [`010_monetization_webhooks.sql`](file:////wsl.localhost/Ubuntu/home/noush/global-learning-ecosystem/packages/db/migrations/010_monetization_webhooks.sql#L12-L24).
4. **Server-Authoritative Entitlement Synchronization:**
   - Direct synchronization of `user_entitlements` table from verified server routines; client claims are never trusted.
5. **Grace-Period & Partial-Refund Logic:**
   - Entitlements preserved until period end on `cancel_at_period_end`; partial refunds preserve access, full refunds immediately revoke access to `FREE`.
6. **Automated Test Baseline:**
   - 53 passing unit and simulation tests in `apps/api/src/monetization` (`monetization.service.spec.ts`, `monetization.controller.spec.ts`, `monetization.e2e-simulation.spec.ts`) and 10+ tests across `packages/db` and `apps/web`.

---

## 3. Gateway Eligibility & Business Reality Analysis

### 3.1 Stripe India Regulatory & Eligibility Nuances
While Stripe is the proposed Stage 1 candidate for international platform subscription tiers, its availability is **not guaranteed** and is subject to strict regulatory conditions:
- **Invite-Only / Regulatory Status in India:** Stripe India currently operates under selective onboarding (invite-only) and requires verified legal entity registration, export merchant categorization under Reserve Bank of India (RBI) Online Payment Gateway Service Provider (OPGSP) / Payment Aggregator Cross-Border (PA-CB) guidelines, and Indian IEC (Import Export Code) validation.
- **Payment Method Limitations:** Stripe India accounts primarily support **international card transactions** (Visa, Mastercard, Amex in foreign currencies). Stripe does **not** natively provide domestic Indian payment rails such as UPI (Unified Payments Interface), RuPay debit cards, or domestic NetBanking.
- **Domestic vs. International Split:** A platform incorporated in India serving domestic Indian students requires an Indian domestic payment aggregator (e.g., Razorpay, Cashfree, or PayU) to accept UPI and local cards. Stripe alone cannot serve domestic Indian payments without international card activation.

### 3.2 Formal Provider Selection Approval Gate
Before implementing any live or sandbox provider code:
1. An **authorized adult and corporate legal representative** must review Learnova's corporate incorporation, tax jurisdiction, and bank domicile.
2. The representative must verify whether Stripe India access is granted, or whether an overseas parent/subsidiary entity exists.
3. If Stripe India access is delayed or unavailable, the approval gate can pivot Stage 1 to **Razorpay** (for domestic Indian incorporation) or **Lemon Squeezy** (acting as Merchant of Record, removing local entity registration barriers).
4. **Provider selection is a formal gate requiring documented sign-off before Phase 1 implementation begins.**

### 3.3 Proposed Staged Rollout Strategy

```
┌────────────────────────────────────────────────────────────────────────┐
│ GATEWAY SELECTION APPROVAL GATE                                        │
│ (Authorized Representative signs off on Corporate Entity & Provider)   │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
         ┌──────────────────────────┴──────────────────────────┐
         ▼                                                     ▼
┌──────────────────────────────────┐        ┌──────────────────────────────────┐
│ Primary Candidate: Stripe        │        │ Alternative: Razorpay / Lemon Sq │
│ (Stage 1: International Global)  │        │ (If Stripe onboarding delayed)   │
└────────────────┬─────────────────┘        └────────────────┬─────────────────┘
                 │                                           │
                 ▼                                           ▼
┌────────────────────────────────────────────────────────────────────────┐
│ Stage 2: Lemon Squeezy (Merchant of Record / EU VAT Compliance)        │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│ Stage 3: Razorpay (India Domestic UPI, RuPay & NetBanking Rails)       │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 4. Required Remediation Specifications

### P1.1 — Provider Integration Architecture

The existing `PaymentProviderAdapter` interface currently focuses primarily on inbound webhook ingestion. It must be expanded into a bidirectional interface supporting outbound sandbox API operations while maintaining strict encapsulation.

```
┌────────────────────────────────────────────────────────────────────────┐
│                        MonetizationService                             │
│       (Orchestrates business logic, ledgers, entitlements, audit)      │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │ Calls provider-independent interface
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│                      PaymentProviderAdapter                            │
│  - createCheckoutSession(params) -> CheckoutSessionResponse            │
│  - getCheckoutSession(sessionId) -> ProviderSessionDetails             │
│  - verifyPaymentStatus(paymentId) -> ProviderPaymentStatus             │
│  - requestRefund(params) -> ProviderRefundResult                       │
│  - verifyWebhook(context) -> WebhookVerificationResult                 │
│  - normalizeWebhookEvent(rawPayload: unknown) -> PaymentWebhookPayload │
│  - validateConfiguration() -> ProviderHealthResult                     │
└──────────────┬────────────────────┬────────────────────┬───────────────┘
               │                    │                    │
               ▼                    ▼                    ▼
     ┌──────────────────┐ ┌──────────────────┐ ┌──────────────────┐
     │  StripeAdapter   │ │LemonSqueezyAdaptr│ │ RazorpayAdapter  │
     │  (Stripe NodeSDK)│ │ (Lemon REST/SDK) │ │ (Razorpay NodeSDK│
     └──────────────────┘ └──────────────────┘ └──────────────────┘
```

#### Expanded Interface Contract (`payment-provider.adapter.ts`):

```typescript
export interface CreateCheckoutSessionParams {
  userId: string;
  userEmail?: string;
  amountMinorUnits: number; // In currency-specific minor units (cents, paise, yen)
  currency: string;         // ISO 4217 code (USD, INR, JPY, EUR)
  productName: string;
  successUrl: string;
  cancelUrl: string;
  metadata: Record<string, string>;
  mode?: 'subscription' | 'payment';
}

export interface ProviderSessionDetails {
  sessionId: string;
  provider: PaymentProvider;
  status: 'open' | 'complete' | 'expired';
  paymentStatus: 'paid' | 'unpaid' | 'no_payment_required';
  customerEmail?: string;
  amountTotalMinorUnits: number;
  currency: string;
  metadata: Record<string, string>;
}

export interface RequestRefundParams {
  transactionId: string;
  amountMinorUnits?: number; // Omitted for full refund
  reason?: 'duplicate' | 'fraudulent' | 'requested_by_customer';
  metadata?: Record<string, string>;
}

export interface ProviderRefundResult {
  refundId: string;
  status: 'succeeded' | 'pending' | 'failed';
  amountMinorUnits: number;
  currency: string;
}

export interface ProviderHealthResult {
  isConfigured: boolean;
  mode: 'sandbox' | 'production' | 'unconfigured';
  supportedCurrencies: string[];
  issues: string[];
}

export interface PaymentProviderAdapter {
  readonly provider: PaymentProvider;
  
  createCheckoutSession(params: CreateCheckoutSessionParams): Promise<CheckoutSessionResponse>;
  getCheckoutSession(sessionId: string): Promise<ProviderSessionDetails>;
  verifyPaymentStatus(paymentIdentifier: string): Promise<ProviderSessionDetails>;
  requestRefund(params: RequestRefundParams): Promise<ProviderRefundResult>;
  verifyWebhook(context: WebhookVerificationContext): Promise<WebhookVerificationResult>;
  normalizeWebhookEvent(rawEvent: unknown): PaymentWebhookPayload;
  validateConfiguration(): ProviderHealthResult;
}
```

**Architecture Boundary Rule:** Provider SDK imports (`stripe`, `razorpay`, etc.), API clients, and provider error codes must never leak outside of the `adapters/` directory. `MonetizationService` interacts strictly through the unified adapter contract.

---

### P1.2 — Currency Minor-Unit Handling (ISO 4217)

Financial calculations must **never assume every currency has two decimal places**. Different currencies use different exponents:

| ISO 4217 Currency | Minor Unit Name | Decimal Places | Example ($1.00 or equivalent) |
| :---: | :---: | :---: | :---: |
| **USD, EUR, GBP, INR, CAD, AUD** | Cents / Paise / Pence | 2 | `100` minor units = 1.00 USD / 1.00 INR |
| **JPY, KRW, VND, CLP, PYG** | Zero-decimal currencies | 0 | `1` minor unit = 1 JPY / 1 KRW |
| **BHD, KWD, OMR, TND** | Three-decimal currencies (Fils) | 3 | `1000` minor units = 1.000 BHD |

#### Canonical Currency Minor-Unit Utility:
```typescript
const ZERO_DECIMAL_CURRENCIES = new Set(['JPY', 'KRW', 'VND', 'CLP', 'PYG', 'BIF', 'DJF', 'GNF', 'KMF', 'RWF', 'UGX']);
const THREE_DECIMAL_CURRENCIES = new Set(['BHD', 'KWD', 'OMR', 'TND', 'JOD', 'IQD', 'LYD']);

export function getCurrencyDecimals(currency: string): number {
  const code = currency.toUpperCase();
  if (ZERO_DECIMAL_CURRENCIES.has(code)) return 0;
  if (THREE_DECIMAL_CURRENCIES.has(code)) return 3;
  return 2; // Default for USD, EUR, INR, GBP, etc.
}

export function toMinorUnits(amountDecimal: number, currency: string): number {
  const decimals = getCurrencyDecimals(currency);
  return Math.round(amountDecimal * Math.pow(10, decimals));
}

export function fromMinorUnits(amountMinor: number, currency: string): number {
  const decimals = getCurrencyDecimals(currency);
  return amountMinor / Math.pow(10, decimals);
}
```

---

### P1.3 — Official Webhook Verification & Delivery Specifications

Technical claims must strictly reflect official provider documentation:

| Provider | Signature Header | Signed Payload Construct | Verification Algorithm | Replay Defense Mechanism | Official Documentation |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Stripe** | `stripe-signature` | `${timestamp}.${rawBody}` | HMAC-SHA256 with `crypto.timingSafeEqual` | Enforces timestamp `t=` in header within 300s window | [Stripe Webhook Signatures](https://docs.stripe.com/webhooks/signatures) |
| **Lemon Squeezy** | `x-signature` | `${rawBody}` | HMAC-SHA256 with `crypto.timingSafeEqual` | Database idempotency on `provider_event_id` (Lemon Squeezy does not provide timestamp headers) | [Lemon Squeezy Webhooks](https://docs.lemonsqueezy.com/help/webhooks) |
| **Razorpay** | `x-razorpay-signature` | `${rawBody}` | HMAC-SHA256 with `crypto.timingSafeEqual` | Database idempotency on `(provider, provider_event_id)` (Razorpay does not provide timestamp headers) | [Razorpay Webhooks](https://razorpay.com/docs/webhooks/) |

#### Clarifications & Corrections:
1. **No Undocumented Headers:** Previous assumptions regarding `x-delivery-time` (Lemon Squeezy) and `x-razorpay-event-time` (Razorpay) were non-standard. The system will **not** require fictional headers.
2. **Three-Layer Security Model:**
   - **Layer 1: Cryptographic Authentication** — Verifies HMAC signature over byte-for-byte raw request body. Rejects forged requests.
   - **Layer 2: Replay Window Defense** — For providers with timestamp headers (Stripe), rejects signatures older than 300 seconds.
   - **Layer 3: Idempotency Deduplication** — For all providers, logs unique event IDs in `payment_webhook_events`. Duplicates return HTTP 200 without executing side effects.

---

### P1.4 — Durable Webhook Event-Inbox & Mandatory Acknowledgement Sequence

To prevent provider timeouts, duplicate billing, and partial database corruption, webhooks follow the **Transactional Inbox Pattern**.

#### Mandatory 8-Step Processing Sequence:

```mermaid
sequenceDiagram
    autonumber
    actor Gateway as Payment Gateway (Stripe/Razorpay/LemonSq)
    participant Ingest as Webhook Ingestion Controller
    participant DB as PostgreSQL (Inbox Table)
    participant Consumer as Asynchronous Worker / Queue Consumer
    participant Ledger as Monetization Ledger & Entitlements

    Gateway->>Ingest: POST /webhooks/:provider (rawBody, signatureHeader)
    Note over Ingest: 1. Receive unparsed raw body<br/>2. Cryptographic HMAC & timestamp verification<br/>3. Validate event structure & provider event ID
    
    alt Signature or Structure Invalid
        Ingest-->>Gateway: HTTP 400 Bad Request (Reject immediately)
    else Signature Valid
        Ingest->>DB: 4. Persist to payment_webhook_events (status: 'RECEIVED', payload: allowlisted)
        alt Unique Constraint Violation (Duplicate Event)
            DB-->>Ingest: Error 23505 (Unique violation)
            Ingest-->>Gateway: HTTP 200 OK { status: 'DUPLICATE' } (Acknowledge without side effects)
        else Database Persistence Fails (e.g. Disconnect)
            DB-->>Ingest: Error (Connection failure)
            Ingest-->>Gateway: HTTP 500 / 503 Service Unavailable (Trigger provider retry)
        else Persistence Succeeded
            Ingest->>DB: 5. Commit inbox transaction
            DB-->>Ingest: Transaction Committed
            Ingest-->>Gateway: 6. Return HTTP 200 OK { received: true }
        end
    end

    par Asynchronous Processing
        Consumer->>DB: 7. Polls/Dequeues unhandled event ('RECEIVED' / 'RETRY_PENDING')
        Consumer->>Ledger: Executes business logic (Ledger, Subscriptions, Entitlements)
        alt Processing Succeeds
            Consumer->>DB: Updates status: 'SUCCESS', processed_at: now
        else Processing Fails (Transient Error)
            Consumer->>DB: 8. Increments retry_count, status: 'RETRY_PENDING', next_retry_at: exponential backoff
        else Exceeds 5 Max Retries
            Consumer->>DB: 8. Marks status: 'DEAD_LETTER', logs forensic error, triggers alert
        end
    end
```

#### Detailed Execution Steps:
1. **Step 1 — Raw Request Receipt:** Capture byte-for-byte unmodified request body directly from Node.js incoming request stream.
2. **Step 2 — Cryptographic Authentication:** Validate HMAC signature using native `crypto.timingSafeEqual` and enforce timestamp replay protection (where supported by gateway).
3. **Step 3 — Structural Validation:** Parse and validate provider event schema using strongly typed DTOs (`unknown` schema parse), extracting canonical provider event identifier.
4. **Step 4 — Durable Inbox Persistence:** Insert the event into `payment_webhook_events` with `status = 'RECEIVED'`, storing the allowlisted payload. Protected by `CONSTRAINT uq_payment_webhook_provider_event UNIQUE (provider, provider_event_id)`.
5. **Step 5 — Successful Transaction Commit:** Explicitly commit the database insert transaction to ensure durable persistence on disk.
6. **Step 6 — Conditional Acknowledgement:** **Return HTTP 200 to the provider gateway strictly AFTER the database commit succeeds.**
7. **Step 7 — Asynchronous Consumption:** Background worker/consumer dequeues unhandled events from the inbox and executes business domain logic.
8. **Step 8 — Bounded Retries & DLQ:** Apply bounded exponential backoff (e.g. 1m, 5m, 15m, 1h, 4h). If an event fails after 5 consecutive attempts, transition status to `DEAD_LETTER` and emit an operational alert.

#### Critical Ingestion Rules:
- **Rule 1: Never Acknowledge Prematurely:** Never return HTTP 200 before the event is durably committed to PostgreSQL.
- **Rule 2: Reject Invalid Signatures:** Invalid signatures return HTTP 400 immediately; they are never written to the inbox.
- **Rule 3: Non-2xx on Persistence Failures:** If database insertion fails (e.g. pool exhaustion, transient disconnect), return HTTP 500/503 so the provider gateway retains the event and retries delivery.
- **Rule 4: Zero Duplicate Side Effects:** Duplicate deliveries caught by the unique constraint return HTTP 200 `DUPLICATE` without triggering financial mutations or duplicate entitlement grants.
- **Rule 5: Crash Resilience:** If the application or worker crashes during processing, uncompleted events remain in `status = 'RECEIVED'` or `'RETRY_PENDING'`. Upon restart, the consumer queries unhandled events and resumes processing automatically.
- **Rule 6: Operator Dead-Letter Inspection & Replay:** Operators can inspect dead-lettered payloads via authenticated administrator endpoints (`GET /api/v1/admin/monetization/inbox/dead-letter`). Once underlying data issues are resolved, operators trigger safe replay via `POST /api/v1/admin/monetization/inbox/:eventId/replay`, generating tamper-proof entries in `system_audit_logs`.

---

### P1.5 — Database Transaction Boundaries vs. External Network Calls

To prevent database connection starvation, prolonged table locks, and cascading timeouts, the system enforces a strict boundary between local PostgreSQL transactions and external provider network calls:

```
┌────────────────────────────────────────────────────────────────────────┐
│ EXTERNAL NETWORK CALL BOUNDARY (Strictly OUTSIDE Database Transaction)  │
│                                                                        │
│ 1. Call Stripe / Razorpay / Lemon Squeezy API (HTTPS)                 │
│ 2. Receive Provider Response or Handle Network Timeout                 │
│ 3. Extract Authoritative External Identifiers & Verification Tokens   │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│ LOCAL POSTGRESQL TRANSACTION BOUNDARY (BEGIN ... COMMIT)               │
│                                                                        │
│ BEGIN;                                                                 │
│   - Insert / Update payment_transactions                              │
│   - Upsert subscriptions record                                        │
│   - Upsert user_entitlements record                                    │
│   - Update payment_webhook_events status = 'SUCCESS'                   │
│ COMMIT;                                                                │
└────────────────────────────────────────────────────────────────────────┘
```

#### Mandatory Architectural Boundaries:
1. **Local Atomicity Only:** PostgreSQL transactions guarantee atomicity strictly for Learnova's internal database state. All 4 internal updates (transaction ledger, subscription state, user entitlement, and webhook status) commit together or roll back together.
2. **Never Hold Database Transactions Across Network Calls:** Under no circumstances may an application thread open a database transaction (`BEGIN`), execute an outbound HTTP request to a payment provider, and then commit (`COMMIT`). Network latency (100ms–10s) or provider outages will exhaust database connection pools and degrade the entire platform.
3. **Outbox & State Machine Recovery:** To bridge external API calls and database commits safely:
   - Outbound requests supply an authoritative **Idempotency Key** (`Idempotency-Key: learnova_tx_<uuid>`).
   - If an external call succeeds but the local database crashes before commit, the periodic `PaymentReconciliationService` queries the provider gateway using the idempotency key and aligns internal state cleanly.

---

### P1.6 — Event Ordering & State Machine Protection

Relying solely on comparing timestamps between provider and server can fail due to microsecond drift or identical timestamps. The system enforces an explicit **Finite State Machine (FSM)**:

```mermaid
stateDiagram-v2
    [*] --> FREE: Initial User State
    FREE --> ACTIVE: subscription.created (Verified Payment)
    ACTIVE --> PAST_DUE: payment.failed (Invoice Failed)
    PAST_DUE --> ACTIVE: payment.succeeded (Invoice Cleared)
    ACTIVE --> ACTIVE_GRACE: subscription.updated (cancel_at_period_end = true)
    ACTIVE_GRACE --> CANCELED: Period Elapses / subscription.deleted
    ACTIVE --> CANCELED: subscription.deleted (Immediate Cancellation)
    ACTIVE --> REVOKED: payment.refunded (Full Refund) / charge.dispute.lost
    PAST_DUE --> CANCELED: subscription.deleted (Exhausted Retries)
    CANCELED --> ACTIVE: Explicit NEW subscription.created Only
    REVOKED --> ACTIVE: Explicit NEW subscription.created Only
```

#### State Transition Rules:
1. **Forbidden Downgrade Reversals:** Once a subscription is marked `CANCELED`, `REVOKED`, or `REFUNDED`, a late-arriving `subscription.updated` event from an earlier timestamp **cannot** resurrect the active subscription.
2. **Authoritative API State Retrieval:** If an event arrives out of sequence or contains ambiguous status, the consumer makes a direct outbound call (`adapter.getCheckoutSession()` or `adapter.verifyPaymentStatus()`) **prior to opening the database transaction** to query the provider's live API before applying mutations.

---

### P1.7 — Sensitive Data Allowlisting & PCI-DSS Protection

Rather than relying on heuristic blacklisting (e.g. filtering words matching "card" or "cvv"), Learnova enforces **Explicit Field Allowlisting**:

```typescript
export interface AllowlistedWebhookPayload {
  provider_event_id: string;
  event_type: string;
  timestamp: string;
  object_ids: {
    customer_id?: string;
    subscription_id?: string;
    transaction_id?: string;
    invoice_id?: string;
  };
  financial: {
    amount_minor_units?: number;
    currency?: string;
    status?: string;
    is_partial_refund?: boolean;
  };
  metadata: {
    user_id?: string;
    tier?: string;
    course_id?: string;
  };
}
```

#### Strictly Discarded / Forbidden Fields:
- Full credit card PANs, expiration dates, CVVs, PINs.
- Customer personal residential billing addresses and IP addresses.
- Provider private API keys or webhook secrets.
- Payment method authorization tokens.

---

### P1.8 — Dynamic Startup Configuration Validation

The application must **dynamically validate credentials only for enabled providers**, avoiding hardcoded assumptions:

```typescript
export function validatePaymentEnvironment(): void {
  const mode = process.env.PAYMENT_MODE || 'sandbox';
  const nodeEnv = process.env.NODE_ENV || 'development';
  const activeProviders = (process.env.ACTIVE_PAYMENT_PROVIDERS || 'STRIPE')
    .split(',')
    .map(p => p.trim().toUpperCase());

  if (nodeEnv === 'production') {
    if (mode === 'mock') {
      throw new Error('FATAL CONFIGURATION ERROR: PAYMENT_MODE=mock is strictly prohibited in production.');
    }

    for (const provider of activeProviders) {
      if (provider === 'STRIPE') {
        const secretKey = process.env.STRIPE_SECRET_KEY;
        const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

        if (!secretKey || secretKey.includes('placeholder') || secretKey.startsWith('sk_test_')) {
          throw new Error('FATAL CONFIGURATION ERROR: Valid production STRIPE_SECRET_KEY required.');
        }
        if (!webhookSecret || webhookSecret.includes('placeholder')) {
          throw new Error('FATAL CONFIGURATION ERROR: Valid production STRIPE_WEBHOOK_SECRET required.');
        }
      }

      if (provider === 'LEMON_SQUEEZY') {
        const apiKey = process.env.LEMON_SQUEEZY_API_KEY;
        const webhookSecret = process.env.LEMON_SQUEEZY_WEBHOOK_SECRET;
        if (!apiKey || apiKey.includes('placeholder') || !webhookSecret || webhookSecret.includes('placeholder')) {
          throw new Error('FATAL CONFIGURATION ERROR: Valid production Lemon Squeezy credentials required.');
        }
      }

      if (provider === 'RAZORPAY') {
        const keyId = process.env.RAZORPAY_KEY_ID;
        const keySecret = process.env.RAZORPAY_KEY_SECRET;
        const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
        if (!keyId || keyId.startsWith('rzp_test_') || !keySecret || !webhookSecret) {
          throw new Error('FATAL CONFIGURATION ERROR: Valid production Razorpay credentials required.');
        }
      }
    }
  }
}
```

**Security Safeguard:** Startup error messages describe missing configuration keys but **never log or display secret values**.

---

### P1.9 — Robust Ledger Reconciliation Service

The `PaymentReconciliationService` resolves discrepancies between Learnova's internal ledger and provider records:

1. **Distributed Lock:** Uses a PostgreSQL transaction-level advisory lock (`pg_advisory_xact_lock(hashtext('payment_reconciliation'))`) to prevent concurrent workers from running duplicate reconciliation sweeps.
2. **Bounded Rate Limiting:** Queries provider APIs with bounded concurrency (max 5 requests/sec) and honors HTTP 429 `Retry-After` headers.
3. **Idempotent Reconciliation:** Running the reconciliation process multiple times produces identical state without re-granting entitlements or double-counting transactions.
4. **Cardinal Rule:** **No automatic entitlement grants on unverified or ambiguous states.** If a provider returns `pending` or unrecognized statuses, the transaction remains flagged for administrative inspection.

---

## 5. Acceptance Criteria

Milestone **P1** cannot be marked **VERIFIED COMPLETE** until all 12 criteria are satisfied:

- [ ] **AC-P1-01:** At least one approved provider integration (Stripe, pending eligibility sign-off) is implemented using its official SDK.
- [ ] **AC-P1-02:** `createCheckoutSession()` creates genuine provider-hosted sandbox checkout sessions rather than synthetic mock URLs.
- [ ] **AC-P1-03:** A learner can complete a complete sandbox transaction using test card numbers on the provider's hosted page.
- [ ] **AC-P1-04:** Genuine provider sandbox webhooks are received, cryptographically verified, and processed by Learnova.
- [ ] **AC-P1-05:** Duplicate and replayed webhooks are safely identified and rejected without side effects.
- [ ] **AC-P1-06:** User entitlements (`user_entitlements`) are synchronized strictly upon verified server-side webhook processing.
- [ ] **AC-P1-07:** Full and partial refund workflows are tested and verify correct entitlement revocation/retention.
- [ ] **AC-P1-08:** All hardcoded fallback secrets (`whsec_mock_*`) are eliminated from provider adapters.
- [ ] **AC-P1-09:** Dynamic production startup environment validation (`validatePaymentEnvironment()`) halts execution if production credentials are absent or insecure for enabled gateways.
- [ ] **AC-P1-10:** Open-redirect protections on return URLs are verified with comprehensive security tests.
- [ ] **AC-P1-11:** 100% of existing monorepo unit and integration tests (including the 53 monetization tests) pass with zero failures.
- [ ] **AC-P1-12:** Production build (`turbo run build`) compiles cleanly with zero TypeScript errors or lint warnings.

---

## 6. Dependencies and Authorization Boundaries

### Required Human & Organizational Prerequisites:
1. **Authorized Representative Review:** Formal review of provider eligibility (Stripe India vs. Razorpay vs. Lemon Squeezy) by an authorized corporate legal representative.
2. **Provider Account Credentials:** Provisioning test API keys and sandbox webhook endpoints within official provider developer consoles.

### Strict Boundary Controls:
- **NO Live Payments:** Real monetary transactions remain strictly forbidden.
- **NO Production Credentials:** Real financial credentials, bank accounts, or live API keys must never be stored in the codebase or committed to Git.
- **NO Code Implementation During Spec Phase:** This document constitutes the approved technical architecture. Implementation will commence only under explicit follow-up authorization.

---

## 7. Official Documentation References

1. **Stripe Developer Documentation:**
   - Webhooks Overview: `https://docs.stripe.com/webhooks`
   - Signature Verification: `https://docs.stripe.com/webhooks/signatures`
   - Checkout Sessions API: `https://docs.stripe.com/api/checkout/sessions`
   - Stripe India Account Guidelines: `https://stripe.com/docs/india-accept-international-payments`
2. **Lemon Squeezy Documentation:**
   - Webhooks Guide: `https://docs.lemonsqueezy.com/help/webhooks`
   - API Reference: `https://docs.lemonsqueezy.com/api`
3. **Razorpay Documentation:**
   - Webhook Ingestion & Signatures: `https://razorpay.com/docs/webhooks/`
   - Standard Checkout Integration: `https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/`
4. **International Standards:**
   - ISO 4217 Currency Codes & Minor Unit Definitions: `https://www.iso.org/iso-4217-currency-codes.html`
   - PCI-DSS v4.0 Self-Assessment Questionnaire A (SAQ-A): `https://www.pcisecuritystandards.org/`

---

## 8. Summary of Document Changes

| Section Modified | Nature of Change |
| :--- | :--- |
| **Revision History** | Added v1.2.0 entry detailing 8-step durable acknowledgement sequence and database/network transaction boundaries. |
| **Section 3** | Reaffirmed staged provider strategy (Stripe, Lemon Squeezy, Razorpay) subject to corporate representative eligibility verification. |
| **Section 4.4** | Formally defined the mandatory 8-step durable webhook ingestion sequence. Established rules: never acknowledge HTTP 200 before commit; return HTTP 500/503 on persistence failure; consumer crash auto-recovery; operator DLQ inspection and replay protocol. |
| **Section 4.5** | Added explicit separation between local PostgreSQL database transactions and external provider network calls. Prohibited holding open database transactions during outbound network requests. Mandated idempotency keys and reconciliation for network/commit recovery. |
| **Section 4.6** | Reaffirmed FSM permitted state transitions and out-of-order protection. |

---

**Status:** Final Clarified Technical Specification Completed & Submitted for Review.  
*In accordance with instructions, no application source code has been altered and no package dependencies have been installed.*
