# LEARNOVA — DEPENDENCY INTEGRITY & LOCKFILE DIAGNOSTIC REPORT
## Phase I.1 Lockfile Audit, Reproducibility & Audit Status

**Document ID:** `LEARNOVA-DEPENDENCY-INTEGRITY-001`  
**Phase:** I.1 — Lockfile Integrity Repair & Dependency Verification  
**Date:** November 27, 2026  
**Lockfile Status:** **NOT REPAIRED — BLOCKED BY PNPM VERSION MISMATCH & OFFLINE REGISTRY**  

---

## 1. Exact Structural Diagnosis of `pnpm-lock.yaml`

Inspection of `pnpm-lock.yaml` (4,166 lines, unmodified at `babc51c`) revealed **three compounding structural & configuration issues**:

1. **Multi-Document YAML Stream (Lines 1–157 vs. 158–4166):**
   - `package.json` pins `"packageManager": "pnpm@12.16.1"` (`engines.pnpm: ">=9.0.0"`).
   - Lines 1–157 contain a `pnpm@12.16.1` `packageManagerDependencies` preamble YAML document (`---` at line 1), followed by a second YAML document (`---` at line 158, `lockfileVersion: '9.0'`).
   - Local `pnpm@9.15.9` (and `.github/workflows/staging.yml`, which sets `pnpm/action-setup@v3` `version: 9`) rejects this 2-document stream with:
     `ERR_PNPM_BROKEN_LOCKFILE: expected a single document in the stream, but found more`.
2. **Lockfile `overrides:` & Specifier Mismatch:**
   - Isolated testing in `/tmp/pnpm-verify` (stripping lines 1–157) with `pnpm@9.15.9 --frozen-lockfile --ignore-scripts --offline` failed with:
     `ERR_PNPM_LOCKFILE_CONFIG_MISMATCH: The current "overrides" configuration doesn't match the value found in the lockfile` (lines 165–173).
   - Stripping both lines 1–157 and lines 165–173 in `/tmp/pnpm-verify` failed with:
     `ERR_PNPM_OUTDATED_LOCKFILE: specifiers in the lockfile ({"vitest":"^4.1.11", ...}) don't match specs in package.json ({"vitest":"^3.0.7", ...})` in `packages/types/package.json`.
3. **Environment Blockers Preventing Safe Local Regeneration:**
   - `corepack pnpm --version` (for `pnpm@12.16.1`) failed with `MODULE_NOT_FOUND` (`Cannot find module '/home/noush/.cache/node/corepack/pnpm/12.16.1/bin/pnpm.cjs'`).
   - `pnpm install --lockfile-only` failed due to outbound network timeout to `registry.npmjs.org` (`ETIMEDOUT`).
   - `pnpm install --lockfile-only --offline` failed with `ERR_PNPM_NO_OFFLINE_META: Failed to resolve prettier@3.9.10 in package mirror`.

---

## 2. `pnpm audit --prod` Result

- **Command:** `pnpm audit --prod`
- **Result:** **FAILED (`ERR_PNPM_BROKEN_LOCKFILE`)** because `pnpm@9.15.9` cannot parse the 2-document `pnpm-lock.yaml` stream. Remaining production dependency vulnerabilities **could not be evaluated** until the lockfile is regenerated or run under `pnpm@12.16.1`.

---

## 3. Exact Remediation Required (Online Environment)

1. **Align pnpm Version:** Either update `.github/workflows/staging.yml` (`version: 12` / Corepack) to match `package.json`'s `"packageManager": "pnpm@12.16.1"`, **OR** align `package.json` to `pnpm@9.15.9`.
2. **Regenerate Lockfile Online:** In a network-connected environment using the chosen pnpm version, run:
   ```bash
   pnpm install --lockfile-only
   pnpm install --frozen-lockfile
   pnpm audit --prod
   ```
3. **Reproducibility Verdict:** `pnpm-lock.yaml` was left **unmodified** in Git to avoid corrupting package resolutions. **Do NOT enable `--frozen-lockfile` CI until Step 2 succeeds.**
