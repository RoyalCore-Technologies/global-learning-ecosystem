# LEARNOVA — SIMULATION REMOVAL MATRIX
## Phase J.3 Production vs. Demo & Simulated Workflow Status

**Document ID:** `LEARNOVA-SIM-REMOVAL-001`  
**Phase:** J.3 — Critical Production Blocker Remediation  
**Date:** November 27, 2026  

---

| Area | File | Previous Behavior | Phase J.3 Status |
|---|---|---|---|
| **User Data Export** | `apps/web/app/api/user/export/route.ts` | Returned `'authenticated-user'` + `DEMO_*` fixtures for non-demo `Bearer` callers | **REAL SUPABASE QUERIES** (Demo strictly isolated to `demoActive`) |
| **Messages Page** | `apps/web/app/messages/page.tsx` | Simulated 1.2s peer reply and mutated local state on send | **HARDENED** (`GET /api/v1/channels` wired; non-demo send explicitly reports persistence unavailable instead of simulating success) |
| **Admin Page** | `apps/web/app/admin/page.tsx` | Hardcoded `(Simulated)` badge + local-only reports | **PARTIAL** (`GET/PATCH /api/v1/reports` wired + live badge; Overview static KPI cards remain demo-style) |
| **Settings Page** | `apps/web/app/settings/page.tsx` | Local-only save banner | **WIRED** (`GET/PATCH /api/v1/profiles/me`) |
| **Malware Scanner** | `apps/api/src/adapters/malware-scanner.ts` | Interface only | **READY FOR WORKER** (`HttpMalwareScannerAdapter` with Bearer auth + 5s timeout + `CLEAN` gate; no live scanner deployed) |
