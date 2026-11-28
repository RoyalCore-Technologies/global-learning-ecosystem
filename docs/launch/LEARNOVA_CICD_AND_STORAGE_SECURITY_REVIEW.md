# LEARNOVA — CI/CD, HOSTING & STORAGE SECURITY AUDIT
**Document ID:** `LEARNOVA-SEC-CICD-STORAGE-001`  
**Phase:** G.1 Fast Independent Verification  
**Audited Artifacts:**  
- `.github/workflows/staging.yml`
- `.github/workflows/api-container.yml`
- `.env.staging.template`
- `scripts/staging-smoke-test.sh`
- Media upload architecture & Cloudflare R2 integration  
**Security Classification:** Confidential / DevOps & Infrastructure Audit  
**Date:** November 2026

---

## 1. EXECUTIVE SUMMARY & SECURITY AUDIT

A technical security audit of Learnova's deployment automation, environment templates, storage architecture, and CI/CD pipelines was conducted to verify that:
1. No automated workflow can inadvertently trigger an unapproved cloud deployment or leak repository secrets.
2. Deployment workflows enforce least-privilege permissions, branch protections, and explicit environment approval gates.
3. Storage architectures prevent direct file uploads to compute instances, enforce strict presigned URL expirations, and design an asynchronous malware scanning pipeline.
4. All environment templates are free of real credentials and contain only sanitized placeholders.

---

## 2. CI/CD WORKFLOWS & LEAST-PRIVILEGE AUDIT

### 2.1 Staging Pipeline Security (`.github/workflows/staging.yml`)

```yaml
# Permission Scope Audit
permissions:
  contents: read # Explicit read-only access to repository code
```

- **Trigger Controls:**
  - Automated triggers restricted exclusively to the `staging` branch and manual operator dispatch (`workflow_dispatch`).
  - Pull requests and commits on feature branches **cannot** trigger staging deployments.
- **Environment Gate & Approval Boundary:**
  - The deployment job references GitHub Environment `environment: staging`.
  - In accordance with Phase G.1 rules, the deployment step is configured as a dry-run pre-flight check. It logs explicit reminders that live cloud deployment requires platform owner authorization on the Approval Register.
- **Secret Isolation:**
  - Zero hardcoded tokens or secrets exist in the workflow file.
  - Test suites run with mock and demo variables (`NEXT_PUBLIC_ENABLE_DEMO_MODE=false`).

### 2.2 Container CI Pipeline (`.github/workflows/api-container.yml`)
- Builds the NestJS API Docker image and runs a localized container health probe on port 4000.
- `push: false` ensures the built image is not published to public registries without authorization.

---

## 3. STORAGE BUCKET POLICIES & UPLOAD SECURITY

### 3.1 Presigned URL Upload Architecture (Cloudflare R2)
Learnova prohibits direct multipart file uploads to application servers to prevent memory exhaustion, disk filling, and remote code execution vulnerabilities.

```
[ Student / Educator Client ]
              |
              | 1. Request Upload Authorization: POST /api/storage/presigned-url
              |    Payload: { filename, contentType, fileSize, bucketType }
              v
    [ NestJS API Gateway ]
    - Verifies user authentication & role permissions
    - Validates MIME type against strict allowlist
    - Validates fileSize against strict category caps
    - Generates Cloudflare R2 Presigned PUT URL (15-Minute Expiration)
    - Records upload intent in DB: `status = PENDING_SCAN`
              |
              | 2. Returns: { presignedUrl, objectKey, expiresAt }
              v
[ Student / Educator Client ]
              |
              | 3. Direct Binary PUT to Cloudflare R2
              v
   [ Cloudflare R2 Storage ]
```

### 3.2 Content-Type & Size Boundary Enforcement

| Bucket Category | Target Use Case | Enforced MIME-Type Allowlist | Maximum File Size Cap | Authorized Roles |
| :--- | :--- | :--- | :---: | :---: |
| **`learnova-staging-avatars`** | User Profile Avatars | `image/jpeg`, `image/png`, `image/webp` | **2 MB** | All Authenticated Users |
| **`learnova-staging-courses`** | Course Syllabi & Notes | `application/pdf` | **25 MB** | Verified Educators |
| **`learnova-staging-courses`** | Lecture Video Clips | `video/mp4`, `video/webm` | **500 MB** | Verified Educators |
| **`learnova-staging-submissions`**| Student Assignments | `application/pdf`, `application/zip` (code) | **25 MB** | Enrolled Students |

### 3.3 Asynchronous Malware Scanning Integration Design
To prevent infected PDFs or malicious executables disguised as ZIP assignments from circulating:
1. **Object Creation Trigger:** Cloudflare R2 emits an `ObjectCreated` event via webhook / Cloudflare Worker.
2. **Scanning Queue:** The event is queued for an isolated worker running ClamAV virus scanning definitions and PDF JavaScript inspectors.
3. **Quarantine or Release:**
   - **Clean Binary:** Worker updates database record to `status = VERIFIED`. File becomes readable via public/signed URL.
   - **Infected Binary:** File is immediately purged from R2; Child Safety Officer is alerted; user account receives an administrative security strike.

---

## 4. ENVIRONMENT TEMPLATES & SMOKE TEST VERIFICATION

### 4.1 Sanitized Template Inspection (`.env.staging.template`)
- Audited all 45 environment variable keys across Frontend, Backend, Database, Auth, Storage, AI, Email, Redis, Sentry, and Stripe.
- Verified **100% of values are sanitized placeholders** (`sanitized_staging_*`, `https://staging-project-id.supabase.co`).
- Confirmed zero exposure of private keys or live connection strings.

### 4.2 Staging Smoke Test Script (`scripts/staging-smoke-test.sh`)
- Authored with defensive Bash flags (`set -euo pipefail`).
- Supports explicit `DRY_RUN=true` mode for CI pipeline verification without requiring network connectivity.
- Executes 6 deterministic checks:
  1. Frontend Liveness Probe (`GET /api/health`)
  2. API Readiness Probe (`GET /health`)
  3. Web Manifest Validation (`GET /manifest.webmanifest`)
  4. Data Export Fail-Closed Security (`GET /api/user/export` returns HTTP 401)
  5. Course Catalog Route Accessibility (`GET /courses`)
  6. Socratic AI Assistant Endpoint Check (`GET /ai-assistant`)
- Verified dry-run execution: **Passed with exit code 0**.

---

## 5. AUDIT STATUS & OPERATIONAL REALITY

> [!NOTE]
> **Operational Status:**
> - The CI/CD workflows, smoke test scripts, and storage security designs are **VERIFIED IN DRY-RUN / LOCAL MODE**.
> - These templates have **NEVER been executed against live external cloud infrastructure**, as cloud account creation is held pending platform owner authorization on the Approval Register.
