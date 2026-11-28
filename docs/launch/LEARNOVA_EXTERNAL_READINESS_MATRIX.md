# LEARNOVA — EXTERNAL READINESS MATRIX
## Phase K.0 Master Blocker Reconciliation & Launch Readiness

**Document ID:** `LEARNOVA-EXT-READINESS-001`  
**Phase:** K.0 — External Readiness & Staging Activation Preparation  
**Date:** November 28, 2026  

---

| Blocker ID | Severity & Status | Actual Source Evidence | Responsible Party | Prerequisites | Exact Completion Criteria | Local vs. External |
|---|---|---|---|---|---|---|
| **BLK-01** | **CRITICAL — OPEN** | `package.json` (`pnpm@9.15.9`) & `.github/workflows/staging.yml` (`version: 9`) aligned, but `pnpm-lock.yaml` retains `babc51c` 2-doc `pnpm@12.16.1` stream; `registry.npmjs.org` unreachable (`OFFLINE`) | Engineering Operator (Online Env) | Network access to `registry.npmjs.org` | `pnpm install --lockfile-only`, `pnpm install --frozen-lockfile`, and `pnpm audit --prod` all exit `0` | **Requires Online Env** |
| **BLK-02** | **CRITICAL — OPEN** | Zero cloud accounts, billing caps, live keys, or remote `supabase db push` executed | Responsible Adult Account Holder & Platform Owner | Signed `LEARNOVA_GATE_B_OWNER_APPROVAL_PACKET_FINAL.md` | Gate B–D provisioned in `ap-south-1` with hard billing caps; live smoke test passes 6/6 | **External Authorization** |
| **BLK-03** | **CRITICAL — OPEN** | 44/44 technical safety tests pass, but no legal counsel sign-off exists | Qualified Legal & Safeguarding Counsel | Review of `011_child_safety_and_privacy.sql`, consent flows, telemetry | Written legal sign-off on India DPDP Act 2023 (<18), COPPA (<13), and UK AADC before real minors join | **External Professional** |
| **BLK-05** | **HIGH — OPEN** | `malware-scanner.ts` (`HttpMalwareScannerAdapter` + `MALWARE_SCANNER_TOKEN`) ready; no live ClamAV/R2 worker deployed | Cloud Operator | Gate B container/worker hosting | Live scanner endpoint deployed, `MALWARE_SCANNER_URL` & `TOKEN` set, `CLEAN`/`INFECTED` verified live | **External Deployment** |
| **BLK-06** | **MEDIUM — OPEN** | `.eslintrc.json` configured; system `/usr/bin/eslint` is `6.4.0`; `eslint >= 7` not in offline `node_modules` | Engineering Operator (Online Env) | Online `pnpm install` (BLK-01) | `pnpm --filter @platform/web lint` exits `0` non-interactively in CI & local | **Requires Online Env** |
| **BLK-07** | **MEDIUM — OPEN** | `NO_LOCAL_BROWSER` in WSL; 14-journey contracts pass (`user-journeys.spec.ts`) | QA / Engineering Operator | Online Playwright install + Gate D live staging | All 14 interactive browser journeys pass on live staging with zero console/server errors | **Requires Online + Gate D** |
| **BLK-08** | **MEDIUM — OPEN** | `admin/page.tsx` Overview KPIs & `messages/page.tsx` DM send show explicit pending notices in non-demo mode | Engineering Operator | Backend telemetry & DM send endpoints | Wire Admin telemetry & DM send persistence when product scope requires them | **Local + Backend** |
