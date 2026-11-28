# LEARNOVA — DEPENDENCY GRAPH

**Date:** 2026-11-28  

```mermaid
flowchart TD
  S0["Stage 0: Git Checkpoint & Master Roadmap (Local Complete / Push Offline)"] --> S1["Stage 1: Global Capability Audit & Local Gap Closure (Complete: 804 Tests)"]
  S1 --> S2["Stage 2: Networked CI Closure (BLK-01 Lockfile, BLK-09 ESLint, BLK-10 Chromium)"]
  S1 --> S3["Stage 3: Adult-Authorized Staging Infra (BLK-02 Supabase+PITR, BLK-03 Redis, BLK-05 Adapters)"]
  S2 --> S4["Stage 4: Live Integration Verification (Auth, DB/RLS, Storage, Email, Messaging, Sandbox Webhooks)"]
  S3 --> S4
  S4 --> S5["Stage 5: Browser Acceptance, Security & Recovery Drills (Playwright Staging E2E)"]
  S2 --> S5
  S5 --> S6["Stage 6: Independent Legal, Privacy & Safeguarding Sign-Off (BLK-07)"]
  S6 --> S7["Stage 7: Production Readiness & Controlled Pilot Launch"]
```
