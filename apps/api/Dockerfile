# ==============================================================================
# Base stage: Node.js 22 Alpine with Corepack enabled
# ==============================================================================
FROM node:22-alpine AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable

# ==============================================================================
# Pruner stage: Turbo prune subset for @platform/api
# ==============================================================================
FROM base AS pruner
WORKDIR /app

# Copy monorepo root and package sources
COPY . .

# Prune workspace down to API and its required internal dependencies
RUN npx turbo prune @platform/api --out-dir=out

# ==============================================================================
# Builder stage: Install scoped dependencies and build artifacts
# ==============================================================================
FROM base AS builder
WORKDIR /app

# Copy pruned workspace manifests and sources
COPY --from=pruner /app/out/ ./

# Install dependencies strictly for API and dependent packages using frozen lockfile
RUN pnpm install --frozen-lockfile

# Build internal packages and API
RUN pnpm --filter @platform/types run build && \
    pnpm --filter @platform/api run build

# Deploy isolated production bundle with only runtime dependencies
RUN pnpm --filter @platform/api --prod deploy /app/deploy-api

# Ensure the compiled dist directory is present in the deploy bundle
RUN cp -r /app/apps/api/dist /app/deploy-api/dist

# ==============================================================================
# Production runner stage: Secure, minimal, unprivileged container
# ==============================================================================
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=4000

# Install wget for lightweight container health check probe
RUN apk add --no-cache wget

# Create non-root system group and user if not already present
# (node:node with UID/GID 1000 exists in node:22-alpine)
RUN chown -R node:node /app

# Copy deployed runtime bundle with correct ownership
COPY --chown=node:node --from=builder /app/deploy-api /app

# Drop root privileges and switch to non-root user
USER node

# Expose default application port
EXPOSE 4000

# Container healthcheck targeting the unauthenticated /health endpoint
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:${PORT:-4000}/health || exit 1

# Execute Node.js directly (PID 1 receives SIGTERM and SIGINT for graceful shutdown)
CMD ["node", "dist/main.js"]
