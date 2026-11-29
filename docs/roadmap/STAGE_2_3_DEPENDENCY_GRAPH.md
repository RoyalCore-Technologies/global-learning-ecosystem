# LEARNOVA — STAGE 2 & STAGE 3 DEPENDENCY GRAPH

**Date:** 2026-11-29  

```mermaid
flowchart TD
  S0["Stage 0: Git Checkpoint (923afa2) & Master Roadmap (Push Blocked Offline)"] --> S2["Stage 2: Networked CI Closure (Lockfile, Audit, ESLint, Chromium, Builds)"]
  S0 --> S3["Stage 3: Adult-Authorized Staging Infra (Supabase+PITR, 001-013, Redis, Resend, R2, Sentry, AV, Sandbox Payments)"]
  S2 --> S4["Stage 4: Live Integration Verification (Auth, DB/RLS, Storage, Email, Messaging, AI, Sandbox Webhooks)"]
  S3 --> S4
  S4 --> S5["Stage 5: Staging Browser Acceptance, Security & Recovery Drills"]
  S5 --> S6["Stage 6: Independent Legal, Privacy & Child-Safeguarding Approval (BLK-07)"]
  S6 --> S7["Stage 7: Production Readiness & Controlled Pilot Launch"]
```
