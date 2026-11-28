# LEARNOVA — NETWORKED CI READINESS PLAN (PHASE L.0)

**Date:** 2026-11-28  
**Sources:** `package.json`, `pnpm-workspace.yaml`, `.github/workflows/staging.yml`, `.github/workflows/api-container.yml`

---

## 1. Package Manager & Workspace Alignment

- `package.json`: `"packageManager": "pnpm@9.15.9"`, `"engines": { "node": ">=20.0.0", "pnpm": ">=9.0.0" }`.
- Local `pnpm`: `9.15.9` (aligned).
- `.github/workflows/staging.yml`: `pnpm/action-setup@v3` (`version: 9`), `actions/setup-node@v4` (`node-version: 20`).
- Offline Status: `https://registry.npmjs.org` is unreachable locally; `pnpm-lock.yaml` is preserved untouched.

---

## 2. Reproducible Online CI Command Sequence

Execute in a network-connected CI runner or host with `pnpm@9.15.9`:

```bash
# 1. Repair & verify lockfile (if needed on first online run)
pnpm install --lockfile-only
git diff --stat pnpm-lock.yaml

# 2. Frozen install & production dependency audit
pnpm install --frozen-lockfile
pnpm audit --prod

# 3. Lint, type checks, tests, and builds
pnpm lint
pnpm --filter @platform/api exec tsc --noEmit
pnpm --filter @platform/web exec tsc --noEmit
pnpm --filter @platform/db exec tsc --noEmit
pnpm test
pnpm --filter @platform/api build
NEXT_PUBLIC_ENABLE_DEMO_MODE=false pnpm --filter @platform/web build
```

### Recommended Enhancement to `.github/workflows/staging.yml`
Add `pnpm audit --prod`, `pnpm --filter @platform/db exec tsc --noEmit`, `pnpm --filter @platform/api build`, and Playwright browser acceptance (against staging URL) to `validate-and-test`.
