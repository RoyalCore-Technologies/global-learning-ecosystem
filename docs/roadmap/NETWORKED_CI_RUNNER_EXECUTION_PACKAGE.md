# LEARNOVA — NETWORKED CI RUNNER EXECUTION PACKAGE

**Date:** 2026-11-29  

## 1. Runner Requirements
- **OS:** Linux (`ubuntu-latest` / Ubuntu 22.04+)
- **Node.js:** `>=20.0.0` (`v20` or `v22`; matches `package.json` `engines.node`)
- **Package Manager:** `pnpm@9.15.9` (pinned in `package.json` `"packageManager": "pnpm@9.15.9"`)
- **Connectivity:** Outbound HTTPS to `registry.npmjs.org` and `github.com` (for Chromium/deps)
- **Disk Space:** `>=10 GB` free for `node_modules`, build artifacts, and Playwright Chromium
- **Credentials:** Zero production credentials required for engineering checks; only `vars.PLAYWRIGHT_BASE_URL` + synthetic `E2E_*` test credentials for staging E2E

## 2. Dependency & Compatibility Rules
- Preserve pinned versions and `pnpm-workspace.yaml` security overrides (`@vitest/mocker`, `glob`, `js-yaml`, `minimatch`, `multer`, `postcss`, `tinypool`, `vitest`).
- Use `eslint@^8.57.0` + `eslint-config-next@15.5.28` for `.eslintrc.json` + `next@15.5.28` compatibility (smallest compatible change).
- Do not suppress `pnpm audit --prod --audit-level=high` findings without documented justification.
