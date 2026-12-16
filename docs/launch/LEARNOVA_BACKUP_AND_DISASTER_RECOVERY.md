# Learnova — Backup & Disaster Recovery Plan

## 1. Recovery Objectives (Target)
- **RPO (Recovery Point Objective):** `<= 5 minutes` (requires Supabase Pro Point-in-Time Recovery / WAL archiving).
- **RTO (Recovery Time Objective):** `<= 60 minutes` for database restore + API/Web traffic cutover.

## 2. Backup Scope
- **Supabase PostgreSQL:** Continuous PITR + daily automated snapshots (must be enabled on Pro/production; Free tier has no PITR).
- **Cloudflare R2:** Bucket versioning + cross-region replication or scheduled object backup for course media and avatars.
- **Secrets & Config:** Versioned in platform secret managers; never stored in Git.

## 3. Operational Incident Response Runbooks
| Incident | Immediate Containment | Recovery Action |
| :--- | :--- | :--- |
| **Account Compromise** | Revoke Supabase sessions (`auth.admin.signOut`), ban/suspend profile (`is_banned=true`), rotate JWT secret if systemic. | Audit `system_audit_logs`, verify `FounderGuard` integrity, notify affected user. |
| **Data Exposure** | Rotate compromised keys (`SUPABASE_SERVICE_ROLE_KEY`, R2 keys), disable affected endpoint/route if needed. | Audit access logs, preserve evidence, follow legal breach notification timeline. |
| **Malware Upload** | Confirm `scanStatus` is `INFECTED` -> `QUARANTINED`; verify `createPresignedDownloadUrl` blocked download. | Purge quarantined object from R2, review uploader account, audit scanner health. |
| **Payment Webhook Failure** | Inspect `payment_webhook_events` (`RETRY_PENDING` / `DEAD_LETTER`); worker `WebhookInboxWorkerService` retries with exponential backoff. | Fix root cause, replay dead-lettered events safely via idempotency keys, run reconciliation. |
| **Database Outage** | `/health/ready` returns `503`; pause background workers (`ENABLE_WEBHOOK_WORKER=false`, `ENABLE_BACKGROUND_QUEUES=false`). | Restore via Supabase PITR to clean pre-incident timestamp; verify `001`–`019` state before resuming traffic. |
| **Email / Worker Outage** | `email_outbox_jobs` / `media_retry_jobs` remain durable in PostgreSQL `019` tables; stale leases auto-expire. | Restart worker container (`dist/worker.js`); verify `SKIP LOCKED` claims resume cleanly. |
| **Abuse / Child-Safety Escalation** | Suspend/ban offending user, revoke guardian consent if compromised, preserve moderation evidence. | Escalate to designated Child Safety Officer (`CHILD_SAFETY_OFFICER_EMAILS`); log immutable audit record. |

## 4. Restore Drill Requirement
Execute a full PITR restore test on the **staging** Supabase project (`VERIFIED IN STAGING`) before any public production launch.
