# LEARNOVA — SECURITY OPERATIONS & INCIDENT RESPONSE PLAYBOOK
**Document ID:** `LEARNOVA-SEC-OPS-001`  
**Phase:** G Controlled Staging Preparation  
**Standards Alignment:** OWASP Top 10 (2021), OWASP ASVS Level 2, COPPA, DPDP Act 2023, GDPR, FERPA  
**Security Classification:** Highly Confidential / Operational Security  
**Date:** November 2026

---

## 1. OWASP TOP 10 & ASVS LEVEL 2 COMPLIANCE AUDIT

| OWASP Vulnerability | Threat Vector in Education Platforms | Learnova Mitigation & Control Evidence | Audit Status |
| :--- | :--- | :--- | :---: |
| **A01: Broken Access Control** | Unauthorized student viewing draft exams, grading, or minor student profiles. | Enforced at database level via 100% PostgreSQL Row-Level Security (RLS) policies; NestJS guards (`AdminGuard`, `InstructorGuard`, `ChildSafetyOfficerGuard`). | **VERIFIED** |
| **A02: Cryptographic Failures** | Data in transit interception; exposed passwords or session secrets. | Enforced TLS 1.3 across all endpoints; passwords managed by Supabase GoTrue (Argon2id/bcrypt); zero private keys in client code; SHA-256 export checksums. | **VERIFIED** |
| **A03: Injection (SQL / Prompt)** | SQL injection or LLM prompt injection bypassing pedagogical filters. | Parameterized queries via PostgREST/Kysely; multi-stage LLM input sanitizer in `AiSafetyService` with multi-lingual injection pattern blocking. | **VERIFIED** |
| **A04: Insecure Design** | Unrestricted adult-minor messaging or exam answer dumps. | Socratic dialogue enforcement (no direct answer dumping); guardian consent token gate required for minor accounts under 13. | **VERIFIED** |
| **A05: Security Misconfiguration** | Unrestricted debug routes, stack trace leakage, missing security headers. | Next.js and NestJS security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, strict CSP); demo mode disabled in staging. | **VERIFIED** |
| **A06: Vulnerable Components** | Outdated NPM dependencies with known CVEs. | Monorepo dependencies managed with frozen pnpm lockfiles; automated Dependabot and audit checks. | **VERIFIED** |
| **A07: Identification & Auth** | Credential stuffing, session hijacking, brute-force attacks. | PKCE OAuth flows; rate-limiting at reverse proxy layer; Supabase secure HTTP-only cookies; fail-closed SSR authentication. | **VERIFIED** |
| **A08: Software & Data Integrity**| Untrusted CI/CD pipelines, tampering with academic transcripts. | Automated GitHub Actions with signed commits; SHA-256 academic transcript hashing; immutable certificate records. | **VERIFIED** |
| **A09: Logging & Monitoring** | Undetected intrusion, lack of audit trails for moderation actions. | Forensic snapshot logging in database; Sentry crash reporting; structured JSON audit logs for data exports and strikes. | **VERIFIED** |
| **A10: Server-Side Request Forgery** | Attacker prompting AI or media fetcher to scan internal infrastructure. | Cloudflare R2 presigned URLs generated client-side; no server-side arbitrary URL fetching without strict domain allowlists. | **VERIFIED** |

---

## 2. MINOR PRIVACY, COPPA & CHILD SAFETY OPERATIONS

### 2.1 Verifiable Parental Consent & Token Architecture
Under COPPA (16 CFR Part 312) and India DPDP Act 2023 Section 9:
1. **Minor Account Identification:** Any user registering with an age under 13 (or under 18 in specific jurisdictional regions) is flagged as a `Minor`.
2. **Restricted Initial State:** Until verifiable guardian consent is redeemed, the minor profile is placed in a read-only academic sandbox:
   - Cannot publish public posts or comments.
   - Cannot initiate or receive direct messages from non-guardian accounts.
   - Profile is omitted from public member directories and search indexes.
3. **Consent Token Redemption Flow (`/guardian/consent/redeem`):**
   - The parent or legal guardian receives a cryptographically secure, single-use token via verified email.
   - The token expires within 72 hours and requires guardian identity confirmation.
   - Redemption unlocks controlled learning participation under active guardian oversight.

### 2.2 Adult / Minor Interaction Boundaries
- Adults cannot initiate direct messaging with minor accounts unless the adult is an explicitly verified course instructor for an active enrollment.
- All messaging transacted by minor accounts is subject to automated regex safety filters and is auditable by the linked guardian via the Guardian Portal (`/guardian`).

---

## 3. THREE-TIER FORENSIC MODERATION & ESCALATION

```
[ Tier 1: Real-Time Automated Filter ]
- Automated keyword, regex, and PII detection across all user posts and comments.
- Severe toxicity or self-harm triggers immediate content quarantine (`is_quarantined = true`).
                   │
                   ▼
[ Tier 2: Human Moderation Triage Queue ]
- Accessible strictly to users with `ADMIN` role via `/admin`.
- Actions: Dismiss (false positive), Hide Content, Issue Warning Strike, Suspend Account.
                   │
                   ▼ (If Minor Safety, Grooming, or Severe Threat Detected)
[ Tier 3: Designated Child Safety Officer ]
- Guarded by `ChildSafetyOfficerGuard`.
- Actions:
  1. Capture immutable cryptographic forensic snapshot of conversation & IP history.
  2. Immediate permanent ban across all linked accounts.
  3. Mandatory legal notification to authorities (NCMEC / local cybercrime units).
```

---

## 4. INCIDENT RESPONSE PLAYBOOK

### 4.1 Severity Classification Matrix

| Severity Level | Definition & Examples | Response Target | Escalation Lead |
| :---: | :--- | :---: | :--- |
| **P0 — Critical** | Minor safety compromise, active data breach, master secret leakage, full service outage. | **< 15 minutes** | Lead Security Engineer & Child Safety Officer |
| **P1 — High** | RLS policy bypass, database performance degradation, authentication failure. | **< 1 hour** | Technical Lead & Backend Engineer |
| **P2 — Medium** | Non-safety moderation backlog surge, transient AI provider timeout, rate limit anomalies. | **< 4 hours** | On-Call Engineer |
| **P3 — Low** | Minor UI layout defects, translation typos, non-blocking telemetry warnings. | Next Business Day | Frontend Engineer |

### 4.2 P0 Emergency Incident Execution Workflow

1. **Step 1: Immediate Containment (T+0 to T+15m):**
   - If user data or child safety is actively compromised, trigger emergency kill-switch:
     ```bash
     # Divert traffic to static maintenance page via Cloudflare Edge
     curl -X PATCH "https://api.cloudflare.com/client/v4/zones/$ZONE_ID/settings/under_attack_mode" -d '{"value":"on"}'
     ```
   - Rotate compromised service role keys or database credentials immediately.
2. **Step 2: Forensics & Eradication (T+15m to T+2h):**
   - Inspect PostgreSQL connection logs and Sentry traces to isolate attack vector.
   - Identify affected user records using immutable audit log tables (`privacy_audit_log`, `forensic_snapshots`).
   - Patch vulnerability and verify via unit/integration regression suite.
3. **Step 3: Recovery & Verification (T+2h to T+4h):**
   - Deploy verified patch to staging; run complete smoke test suite.
   - Restore database from PITR snapshot if data corruption occurred.
   - Re-enable Cloudflare normal routing.
4. **Step 4: Statutory Notification & Post-Mortem (T+4h to T+72h):**
   - In the event of confirmed personal data loss, submit regulatory breach notifications within **72 hours** as mandated by GDPR Article 33 and DPDP Act 2023 Section 8(6).
   - Publish internal Blameless Post-Mortem documenting root cause, timeline, and corrective engineering actions.

---

## 5. SECURITY REMEDIATION REGISTER (TRACKED ACTIONS)

| ID | Finding / Component | Risk Level | Mitigation Status | Target Milestone |
| :--- | :--- | :---: | :--- | :---: |
| **SEC-01** | Export endpoint DoS vulnerability | Medium | **RESOLVED:** Implemented in-memory sliding window rate limiter (5 req/hr) + 429 handler. | Phase G |
| **SEC-02** | Minor direct messaging exposure | High | **RESOLVED:** Enforced database-level guardian consent token prerequisite for minor DM. | Phase G |
| **SEC-03** | AI prompt injection & answer dumping | Medium | **RESOLVED:** `AiSafetyService` multi-lingual pattern filtering & Socratic pedagogical bounds. | Phase G |
| **SEC-04** | Client-side credential leakage | High | **RESOLVED:** All private keys server-side only; verified zero leaked tokens in client bundles. | Phase G |
| **SEC-05** | Media upload malware risk | Medium | **PLANNED:** Implement async ClamAV / GuardDuty scanning pipeline on R2 object creation. | Staging Prep |
