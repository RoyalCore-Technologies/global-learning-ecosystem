# LEARNOVA — MINOR SAFETY & UNDER-18 PROTECTION FINAL REVIEW
## Phase H.0 Preflight Technical and Architectural Evaluation

**Milestone:** Phase H.0 — Final Staging Activation Preflight  
**Date:** November 26, 2026  
**Auditor:** Antigravity Autonomous Preflight Audit System  
**Scope:** Database RLS, PostgreSQL Triggers, NestJS API Guards, Multi-Jurisdictional Age Brackets, and Guardian Consent Workflows  
**Verification Status:** Verified Locally (44 / 44 Minor-Safety Tests Passing)  

---

## 1. Executive Summary & Legal Dual-Threshold Harmonization

Modern digital safety regulations enforce divergent legal definitions for minor protection:
1. **India Digital Personal Data Protection (DPDP) Act 2023 (Section 9):**  
   Defines a **child** as an individual who has **not completed eighteen (18) years of age**. Requires verifiable consent of the parent or lawful guardian before processing personal data. Explicitly prohibits:
   - Behavioral monitoring or tracking of children.
   - Targeted advertising directed at children.
   - Any processing likely to cause a detrimental effect on the well-being of a child.
2. **United States Children's Online Privacy Protection Act (COPPA):**  
   Restricts collection and processing of personal data for children **under 13 years of age** without verifiable parental consent.
3. **United Kingdom Age-Appropriate Design Code (Children's Code) & EU GDPR Art. 8:**  
   Defines children as all individuals under 18, mandating high-privacy default settings by default, age-appropriate design, and restricted profiling.

### Learnova Dual-Threshold Architecture Matrix

| Age Bracket | Age Threshold | Legal Scope | Profile Visibility | Direct Messaging Permitted | AI Assistant Safety Tier |
|---|---|---|---|---|---|
| `CHILD` | Age < 13 | COPPA & DPDP Act 2023 | Forced Private (`is_private = true`) | `GUARDIAN_APPROVED` only | Strict Child Mode, zero external search, filtered explanations |
| `TEEN` | 13 <= Age < 18 | DPDP Act 2023 & UK AADC | Forced Private (`is_private = true`) | `VERIFIED_EDUCATORS_WITH_NEXUS` or `MUTUAL_CONNECTIONS` | Standard Academic Tier, safety filters active |
| `ADULT` | Age >= 18 | General Platform Terms | User-Configurable (`is_private` default false) | Configurable (`EVERYONE`, `MUTUAL_CONNECTIONS`, `NOBODY`) | Full Tier, academic moderation active |
| `UNKNOWN` | Undeclared / Unverified | Fail-Closed Baseline | Forced Private (`is_private = true`) | `NOBODY` (All direct messaging disabled) | Restricted Tier, age declaration prompt active |

> [!IMPORTANT]
> **Legal Boundary Disclaimer:**  
> Passing automated technical test suites verifies that software engineering controls operate according to their technical specification. It **does not constitute statutory legal advice or certification** of full compliance with the India DPDP Act 2023, US COPPA, or UK AADC. Formal legal counsel review must sign off on operational consent procedures, offline guardian verification workflows, and incident reporting mechanisms prior to live public launch.

---

## 2. Technical Safeguards & Enforcement Inventory

### 2.1 Database Trigger Protection (`packages/db/migrations/011_child_safety_and_privacy.sql`)

1. **Fail-Closed Conservative Age Anchor (`calculate_conservative_age`):**
   - Implemented as a `STABLE STRICT` PostgreSQL function.
   - Evaluates the user's declared birth month against the **final day of that month** (`make_date(year, month, 1) + interval '1 month - 1 day'`).
   - Prevents premature age elevation before the month has fully concluded.
   - Clamps upper and lower bounds: rejects birth years prior to 1900 or in the future as `NULL` (failing closed to `UNKNOWN`).
2. **Automatic Minor Privacy Enforcement (`trg_minor_privacy_defaults`):**
   - Fires `BEFORE INSERT OR UPDATE OF age_bracket` on `public.profiles`.
   - If `age_bracket IN ('CHILD', 'UNKNOWN')`, unconditionally forces `is_private = true` and `messaging_permission = 'GUARDIAN_APPROVED'` (or `'NOBODY'`).
   - If `age_bracket = 'TEEN'`, forces `is_private = true` and demotes any attempt to set messaging permission to `'EVERYONE'` down to `'VERIFIED_EDUCATORS_WITH_NEXUS'`.
3. **Anti-Tampering Trigger (`trg_prevent_child_safety_tampering`):**
   - Intercepts updates executed by authenticated non-admin users (`request.jwt.claims->>'role' = 'authenticated'`).
   - Raises PostgreSQL exception `42501` (Access Denied) if a user attempts to alter their own `age_bracket`.
   - Raises exception `42501` if an existing minor (`CHILD`, `TEEN`, or `UNKNOWN`) attempts to unset `is_private = false`.
   - Raises exception `42501` if an `UNKNOWN` account attempts to enable direct messaging.

### 2.2 Adult-to-Minor Contact Boundaries (`can_send_direct_message_internal`)

Direct messaging between users is gated at the database engine level:
```sql
IF v_recipient_bracket = 'CHILD' THEN
  IF v_recipient_permission = 'GUARDIAN_APPROVED' THEN
    IF v_recipient_guardian IS NOT NULL AND p_sender_id = v_recipient_guardian THEN
      RETURN true;
    END IF;
    IF EXISTS (
      SELECT 1 FROM public.guardian_approved_contacts
      WHERE child_id = p_recipient_id AND approved_user_id = p_sender_id
    ) THEN
      RETURN true;
    END IF;
    RETURN false;
  END IF;
  RETURN false;
END IF;
```
- **Arbitrary Adult Rejection:** Any adult who is not explicitly recorded in `guardian_approved_contacts` is blocked from sending a direct message to a `CHILD`.
- **Educational Nexus for Teens:** For `TEEN` recipients with `VERIFIED_EDUCATORS_WITH_NEXUS`, the educator must have an active enrollment nexus (`has_active_educational_nexus` = co-enrolled in an active course or community). Non-educator adults cannot initiate contact.
- **Mutual Blocks:** If either party has blocked the other in `public.user_blocks`, all messaging fails immediately.

### 2.3 Guardian Consent Token Lifecycle & 72-Hour TTL

1. **Cryptographic Token Hash Storage:**  
   When a minor requests guardian consent, `SafetyService.requestGuardianConsent()` generates a high-entropy 32-byte hexadecimal token (`crypto.randomBytes(32)`).
   - Only the SHA-256 hash (`char_length = 64`) is stored in `public.guardian_consents.token_hash`.
   - The raw token is **never returned** in the API response to the minor (preventing local self-redemption).
   - The invitation is queued for out-of-band delivery to the guardian's verified email.
2. **72-Hour Hard Expiration Window:**  
   The consent token is configured with a strict 72-hour time-to-live (`expires_at = now() + 72 hours`). Expired tokens are rejected by the database RPC `redeem_guardian_consent_token` with an explicit error.
3. **Atomic Redemption & Role Validation:**  
   The redemption RPC validates that the authenticated redeeming account's email matches `guardian_email`, links `guardian_id` in `public.profile_safety_settings`, elevates `age_assurance_level` to `'GUARDIAN_VERIFIED'`, and marks the token `'ACTIVE'`.
4. **Complete Revocation Cascade (`revoke_guardian_consent`):**  
   If a parent or guardian revokes consent, the database RPC atomically:
   - Sets status to `'REVOKED'` and timestamps `revoked_at`.
   - Nullifies `guardian_id` in `public.profile_safety_settings` and resets `age_assurance_level` to `'NONE'`.
   - Re-locks minor permissions (`is_private = true`, `messaging_permission = 'NOBODY'`).

### 2.4 Separation of Duties: Child Safety Officer Guard

General platform administrators have access to platform analytics and configuration, but **do not possess automatic authorization to inspect child safety incident queues or unredacted minor communications**.
- Guard: `ChildSafetyOfficerGuard` (`apps/api/src/moderation/guards/child-safety-officer.guard.ts`).
- Requirement: Inspects `public.profile_safety_settings.is_child_safety_officer`.
- Result: Any administrator without this explicit security flag receives HTTP 403 Forbidden:
  > *"Access Denied: Dedicated Child Safety Officer credentials required. General administrator authority is insufficient."*

---

## 3. Automated Test Evidence Summary

| Test Suite | File Location | Tests | Status | Scope Tested |
|---|---|---|---|---|
| **Minor Safety Preflight Regression** | `apps/api/src/safety/minor-safety-regression.spec.ts` | 12 | **PASS** | Dual-threshold classification, private defaults for all < 18, contact rejection, 72h expiry, CSO guard separation |
| **Safety Service Unit Tests** | `apps/api/src/safety/safety.service.spec.ts` | 16 | **PASS** | Conservative age math, self-elevation prevention, token generation confidentiality, contact scope checks |
| **Child Safety Database RLS** | `packages/db/src/child-safety.spec.ts` | 16 | **PASS** | Real PGlite PostgreSQL execution, RLS policies, trigger exceptions, tombstone cascades, enum rollbacks |
| **Total Minor Safety Tests** | Monorepo Consolidated | **44** | **100% PASS** | Zero failures across database, API, and guard layers |

---

## 4. Age-Band Requirements & Exceptions Requiring Legal Review

Prior to public deployment, the designated Learnova Legal Counsel should evaluate:

1. **Parental Verification Standards under DPDP Act 2023 Rules:**  
   Confirm whether "Email-Plus" confirmation (sending a confirmation link to the guardian followed by delayed verification) complies with the upcoming Central Government notified rules under Section 9, or if Government ID / DigiLocker / Aadhaar verification will be mandatory.
2. **Age Assurance Friction vs Accessibility:**  
   Assess whether self-declaration at registration with guardian escalation is compliant for educational pilot cohorts, or if third-party age verification tokens must be integrated upfront.
3. **Institutional Delegation (In Loco Parentis):**  
   Verify whether accredited school administrators can legally grant consent on behalf of student cohorts for classroom learning modules under Indian law.
4. **Cross-Border Privacy Transfers:**  
   Ensure that parental consent records and minor telemetry stored in the AWS Mumbai (`ap-south-1`) region satisfy local data residency requirements.

---

## 5. Preflight Readiness Determination

- **Engineering Safeguards:** Complete, verified, and hardened.
- **Fail-Closed Guarantees:** Active across all database triggers, RLS policies, and API guards.
- **Preflight Verdict:** **PASS (READY FOR STAGING ACTIVATION)**.
