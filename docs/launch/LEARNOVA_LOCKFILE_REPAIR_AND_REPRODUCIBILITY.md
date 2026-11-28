# LEARNOVA — LOCKFILE REPAIR AND REPRODUCIBILITY (PHASE N.0)

**Date:** 2026-11-28  
**Status:** **`BLOCKED` (Network Offline — `pnpm-lock.yaml` Preserved Untouched)**

---

## 1. Structural Diagnosis

- **File:** `pnpm-lock.yaml` (`4,166` lines)
- **Defect:**
  - Line `1`: `---` / Line `2`: `lockfileVersion: '9.0'`
  - Line `158`: `---` / Line `159`: `lockfileVersion: '9.0'`
- **Observed pnpm Error (`pnpm audit --prod`):**
  `ERR_PNPM_BROKEN_LOCKFILE The lockfile at "/home/noush/global-learning-ecosystem/pnpm-lock.yaml" is broken: expected a single document in the stream, but found more`

## 2. Safe Repair Procedure (Networked Runner Only)

```bash
cp pnpm-lock.yaml pnpm-lock.yaml.bak
pnpm install --lockfile-only
pnpm install --frozen-lockfile
pnpm install --frozen-lockfile   # second run to confirm determinism
```
