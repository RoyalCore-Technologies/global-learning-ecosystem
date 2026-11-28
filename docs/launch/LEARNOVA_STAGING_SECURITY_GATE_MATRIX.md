# LEARNOVA — STAGING SECURITY GATE MATRIX (PHASE L.0)

**Date:** 2026-11-28  

| Gate / Blocker | Current Status | Owner / Approval Required | Features Unavailable Until Legal/Safeguarding Review (`BLK-07`) |
| :--- | :--- | :--- | :--- |
| **BLK-01** (`pnpm-lock.yaml` / `--frozen-lockfile`) | Open (Offline) | Engineering (Networked CI) | Production builds / reproducible releases |
| **BLK-02** (Live Supabase & Migrations `001`–`013`) | Open (External) | Adult Cloud Account Holder | All live authenticated user data |
| **BLK-03** (Redis Production Rate-Limiting) | Open (External) | Adult Cloud Account Holder | Public API exposure |
| **BLK-04** (Authenticated Export) | Closed Locally | Engineering Staging E2E | Public GDPR/COPPA data export |
| **BLK-05** (Resend, R2, Sentry, Malware, Payments) | Open (External) | Adult Cloud Account Holder | Live emails, file uploads, paid subscriptions |
| **BLK-06** (Child Safety & Guardian Consent) | Closed Locally | Engineering Staging E2E + Safeguarding | Minor onboarding & minor-adult messaging |
| **BLK-07** (Legal, Privacy & Safeguarding Sign-Off) | **Open (Governance)** | **Legal / Compliance / Safeguarding Owner** | **Public launch, minor accounts, paid tiers, user-generated uploads** |
| **BLK-08** (Messaging & Admin Telemetry) | Closed Locally | Engineering Staging E2E | Live messaging & admin ops dashboard |
| **BLK-09** (`pnpm lint`) | Open (Offline) | Engineering (Networked CI) | CI merge gate |
| **BLK-10** (Playwright Browser E2E) | Open (Offline) | Engineering (CI / Staging Runner) | Staging sign-off |

*Note: Technical controls implemented in code and PGlite tests do not constitute legal or regulatory compliance certification.*
