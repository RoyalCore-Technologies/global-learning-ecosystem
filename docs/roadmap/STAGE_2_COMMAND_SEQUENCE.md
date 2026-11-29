# LEARNOVA — STAGE 2 COMMAND SEQUENCE

**Date:** 2026-11-29  

Execute in order on an approved network-enabled Linux runner:

```bash
# 1. Checkout intended branch & commit
git checkout main && git rev-parse HEAD

# 2. Activate pinned pnpm version
corepack enable && corepack prepare pnpm@9.15.9 --activate && pnpm --version

# 3. Backup & repair multi-document pnpm-lock.yaml
cp pnpm-lock.yaml pnpm-lock.yaml.bak
pnpm install --lockfile-only

# 4. Frozen-lockfile install (run twice to verify reproducibility)
pnpm install --frozen-lockfile
pnpm install --frozen-lockfile

# 5. Production dependency audit
pnpm audit --prod --audit-level=high

# 6. Install Next.js 15 compatible ESLint in @platform/web
pnpm --filter @platform/web add -D eslint@^8.57.0 eslint-config-next@15.5.28

# 7. Run monorepo lint
pnpm lint

# 8. Install Playwright & Chromium
pnpm add -Dw @playwright/test
pnpm exec playwright install --with-deps chromium

# 9. Run browser acceptance against approved staging target (never production)
PLAYWRIGHT_BASE_URL=https://staging.example.invalid pnpm exec playwright test

# 10. Full monorepo tests
pnpm test

# 11. TypeScript checks (API, Web, DB)
pnpm --filter @platform/api exec tsc --noEmit
pnpm --filter @platform/web exec tsc --noEmit
pnpm --filter @platform/db exec tsc --noEmit

# 12. Production builds (demo mode disabled)
pnpm --filter @platform/api build
NEXT_PUBLIC_ENABLE_DEMO_MODE=false pnpm --filter @platform/web build

# 13. Upload CI logs & playwright-report/ + test-results/ artifacts (no secrets)
```
