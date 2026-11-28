# Learnova API Containerization Guide

This document describes the container architecture, build process, configuration parameters, runtime execution, and health verification for the Learnova API (`apps/api`).

---

## 1. Container Architecture Overview

The containerization is implemented via a multi-stage `apps/api/Dockerfile` optimized for security, minimal attack surface, reproducible builds, and high cache efficiency within the Turborepo monorepo:

1. **`base` Stage**: Built on `node:22-alpine` with `corepack` enabled to support pnpm 12.
2. **`pruner` Stage**: Uses Turborepo (`turbo prune @platform/api --out-dir=out`) to isolate the exact dependency graph and code needed for `@platform/api`, `@platform/types`, and `@platform/config`.
3. **`builder` Stage**: Installs dependencies strictly for the pruned monorepo subset with `pnpm install --frozen-lockfile`, compiles TypeScript artifacts (`tsc`), and invokes `pnpm --filter @platform/api --prod deploy /app/deploy-api` to generate an isolated bundle with only production runtime dependencies.
4. **`runner` Stage**: A minimal, security-hardened `node:22-alpine` runtime running as the unprivileged `node` user (`UID/GID 1000`). It contains no build tools, dev dependencies, or monorepo scaffolding.

---

## 2. Security Controls

- **Non-Root Execution**: Runs under the default unprivileged `node:node` system account (`UID:GID 1000:1000`). Root privileges are dropped before the application starts.
- **Minimal Image Surface**: Production image is based on Alpine Linux with only Node.js runtime and `wget` for health checks.
- **Secrets & Exclusion**: `.dockerignore` at both root and `apps/api` levels strictly excludes `.git`, `.env*`, keys, certificates, local test fixtures, and build caches (`node_modules`, `dist`, `.turbo`).
- **Fail-Fast Validation**: Production startup executes `validateProductionEnvironment()`, ensuring `SUPABASE_URL` is set and uses `https://` before serving traffic.
- **Graceful Shutdown**: `app.enableShutdownHooks()` is configured in `src/main.ts`. Direct process execution via `CMD ["node", "dist/main.js"]` ensures signals (`SIGTERM`, `SIGINT`) are delivered directly to PID 1 for clean connection draining and zero exit errors.

---

## 3. Configuration & Environment Variables

| Variable | Required | Default | Description |
|---|---|---|---|
| `NODE_ENV` | Optional | `production` | Execution environment (`production` enables strict validations) |
| `PORT` | Optional | `4000` | HTTP port the NestJS server listens on |
| `API_PREFIX` | Optional | `api/v1` | Base API prefix (the `/health` probe is excluded from prefixing) |
| `CORS_ORIGIN` | Optional | `http://localhost:3000` | Permitted CORS origin for browser clients |
| `SUPABASE_URL` | **Required** in Prod | - | Valid `https://` URL for Supabase backend |
| `SUPABASE_ANON_KEY` | Recommended | - | Supabase client anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Optional | - | Admin service role key (where privileged actions are required) |
| `JWT_SECRET` | Optional | - | Fallback JWT secret if using local verification |

---

## 4. Building the Image

From the root of the monorepo:

```bash
docker build -t platform-api:latest -f apps/api/Dockerfile .
```

---

## 5. Running the Container

### Local Development / Test Run

```bash
docker run -d \
  --name learnova-api \
  -p 4000:4000 \
  -e NODE_ENV=production \
  -e SUPABASE_URL="https://your-project.supabase.co" \
  -e SUPABASE_ANON_KEY="your-anon-key" \
  platform-api:latest
```

---

## 6. Health Probe & Status Verification

### Container Health Check
The Dockerfile includes an automated health probe:
```dockerfile
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:${PORT:-4000}/health || exit 1
```

Check health status from the host:
```bash
docker inspect --format="{{json .State.Health.Status}}" learnova-api
# Output: "healthy"
```

### Manual Probe
```bash
curl -i http://localhost:4000/health
```

Expected response payload (`200 OK`):
```json
{
  "status": "ok",
  "service": "platform-api",
  "version": "0.1.0",
  "timestamp": "2026-11-13T15:24:24.937Z",
  "uptimeSeconds": 10,
  "environment": "production",
  "details": {
    "memoryUsage": { ... },
    "nodeVersion": "v22.23.5",
    "platform": "linux"
  }
}
```

---

## 7. Graceful Shutdown Verification

To stop the container gracefully:
```bash
docker stop -t 10 learnova-api
```
Verify the container stopped with exit code 0:
```bash
docker inspect --format="{{.State.ExitCode}}" learnova-api
# Output: 0
```
