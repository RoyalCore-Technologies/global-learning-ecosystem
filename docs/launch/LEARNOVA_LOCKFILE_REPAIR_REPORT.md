# LEARNOVA — LOCKFILE REPAIR REPORT (PHASE M.0)

**Date:** 2026-11-28  

- **Environment:** Node `v22.22.1`, pnpm `9.15.9` (matches `package.json` `"packageManager": "pnpm@9.15.9"` and `engines.node >=20.0.0`).
- **Registry Check:** `curl -sI --connect-timeout 5 https://registry.npmjs.org` returned empty output (network-offline).
- **Preservation:** `pnpm-lock.yaml` was **not** modified or force-installed.
- **Exact Next Commands (Networked Environment):**
  ```bash
  pnpm install --lockfile-only
  git diff --stat pnpm-lock.yaml
  pnpm install --frozen-lockfile
  pnpm install --frozen-lockfile   # second run to verify reproducibility
  ```
