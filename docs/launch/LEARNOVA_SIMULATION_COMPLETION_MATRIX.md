# LEARNOVA — SIMULATION COMPLETION MATRIX
## Phase J.4 Real vs. Demo vs. Pending Functionality

**Document ID:** `LEARNOVA-SIM-COMPLETION-001`  
**Phase:** J.4 — Final Local Engineering Closure  
**Date:** November 27, 2026  

---

| Feature / Surface | Real / Verified Local | Explicitly Isolated Demo Mode | Pending Live Cloud / Backend |
|---|---|---|---|
| **User Data Export (`/api/user/export`)** | Supabase Auth (`getUser`), scoped DB queries, `503`/`500`/`401`, Upstash `/eval` rate limit, no prod bypass | `DEMO_STUDENT` / `DEMO_*` fixtures only when `demoActive` | Live Supabase & Upstash Redis (Gate B/C) |
| **Messages (`/messages`)** | `GET /api/v1/channels` via `apiClient`; non-demo send blocks & informs user | Simulated 1.2s peer reply & sessionStorage only when `isDemoModeActive()` | Live DM message persistence endpoint |
| **Admin (`/admin`)** | `GET/PATCH /api/v1/reports` via `apiClient`; `Role: Platform Admin (API)` badge; live pending flag count | `12,480` / `48` / `142` KPIs & `INITIAL_REPORTS` only when `isDemoModeActive()` | Live platform telemetry aggregation endpoint |
| **Settings (`/settings`)** | `GET/PATCH /api/v1/profiles/me` via `apiClient` | Local form state when `isDemoModeActive()` | Dedicated notification/AI preference persistence columns |
| **Malware Scanning (`malware-scanner.ts`)** | `HttpMalwareScannerAdapter` (Bearer auth, 5s timeout, `CLEAN`-only download gate) | `LocalMockMalwareScannerAdapter` | Deployed ClamAV / R2 worker (`MALWARE_SCANNER_URL`) |
| **Email / Storage / Telemetry** | `ResendEmailAdapter`, `R2StorageAdapter` (SigV4), `SentryTelemetryAdapter` (scrubbed) | `LocalMockEmailAdapter`, `LocalMockStorageAdapter`, disabled Sentry | Live Gate B credentials |
