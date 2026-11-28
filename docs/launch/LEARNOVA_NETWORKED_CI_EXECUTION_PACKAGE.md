# LEARNOVA — NETWORKED CI EXECUTION PACKAGE (PHASE N.2)

**Date:** 2026-11-28  
**Target:** Authorized Network-Enabled Runner (`ubuntu-latest` / Node `>=20` / `pnpm@9.15.9`)

| Step | Command | Purpose | Expected Result | Failure Interpretation & Recovery | Modifies Repo Files? |
| :---: | :--- | :--- | :--- | :--- | :---: |
| 1 | `node -v && pnpm --version` | Verify Node `>=20` and `pnpm@9.15.9` | `v20+` and `9.15.9` | Corepack/setup-node mismatch → `corepack prepare pnpm@9.15.9 --activate` | No |
| 2 | `pnpm m ls --depth -1` | Validate workspace manifests | All 6 workspace packages listed | Bad `package.json` / `pnpm-workspace.yaml` → fix syntax | No |
| 3 | `cp pnpm-lock.yaml pnpm-lock.yaml.bak && pnpm install --lockfile-only` | Repair broken multi-doc `pnpm-lock.yaml` | Single-doc `lockfileVersion: '9.0'` | Registry error → check proxy/DNS; restore `.bak` | **Yes (`pnpm-lock.yaml`)** |
| 4 | `pnpm install --frozen-lockfile` | Reproducible dependency install | Exits `0` cleanly | Lockfile drift → re-run step 3 | No |
| 5 | `pnpm audit --prod --audit-level=high` | Production CVE scan | `0` high/critical or documented advisories | Vulnerable transitive dep → `pnpm-workspace.yaml` override + step 3–4 | No |
| 6 | `pnpm --filter @platform/web add -D eslint@^8.57.0 eslint-config-next@15.5.28` | Add Next 15 compatible ESLint | DevDeps added + lockfile updated | Peer conflict → verify `next@15.5.28` | **Yes (`apps/web/package.json`, `pnpm-lock.yaml`)** |
| 7 | `pnpm lint` | Run monorepo lint | Exits `0` (warnings documented) | Lint errors → fix code without disabling security rules | No |
| 8 | `pnpm add -Dw @playwright/test && pnpm exec playwright install --with-deps chromium` | Install Chromium for E2E | Browser binary ready | Missing OS libs → ensure `--with-deps` | **Yes (`package.json`, `pnpm-lock.yaml`)** |
| 9 | `PLAYWRIGHT_BASE_URL=<staging_url> pnpm exec playwright test` | Run desktop & mobile E2E | All staging tests pass | Inspect `playwright-report/` & `test-results/` | No |
| 10 | `pnpm test && pnpm --filter @platform/api exec tsc --noEmit && pnpm --filter @platform/web exec tsc --noEmit && pnpm --filter @platform/db exec tsc --noEmit && pnpm --filter @platform/api build && NEXT_PUBLIC_ENABLE_DEMO_MODE=false pnpm --filter @platform/web build` | Final full CI verification | Exits `0` (`803+` tests) | Fix failing suite/typecheck before staging deploy | No |
