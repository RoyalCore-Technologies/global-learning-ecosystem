# Learnova — Post-Launch Operational Alert Definitions & SLOs

**Scope:** Section 22 (Post-Launch Operations). External alert routing (Sentry, PagerDuty, Cloud/DB alerts) remains **`BLOCKED` / Pending Provider Activation** until staging/production projects are provisioned by the owner.

---

## 1. Service-Level Objectives (SLOs)
| Signal | Target | Measurement Source |
| :--- | :--- | :--- |
| **Web Availability** | `99.9%` | `GET /api/health` (`200`) |
| **API Readiness** | `99.9%` | `GET /health/ready` (`200` DB + Redis) |
| **API Latency (`p95`)** | `< 500ms` | Edge / API gateway access metrics |
| **Database RPO / RTO** | `<= 5m` / `<= 60m` | Supabase Pro WAL PITR |

---

## 2. Alert Definitions
| Alert ID | Condition | Severity | Immediate Action |
| :--- | :--- | :---: | :--- |
| `ALERT-API-READY-DOWN` | `/health/ready` returns `503` for `> 2m` | `P0` | Check Supabase & Upstash connectivity; pause worker if DB outage |
| `ALERT-RATE-LIMIT-FAILCLOSED` | HTTP `503` spike from `DistributedThrottlerStorage` | `P1` | Inspect Upstash Redis latency/quota; rotate token if auth error |
| `ALERT-QUEUE-EMAIL-DLQ` | `email_outbox_jobs` `DEAD_LETTERED` count increases | `P2` | Inspect redacted `last_error`; verify Resend domain/key |
| `ALERT-MEDIA-SCAN-ERR` | `media_retry_jobs` `SCAN_ERROR` > 5 in `10m` | `P1` | Check ClamAV `/health`; never bypass `CLEAN` gate |
| `ALERT-MEDIA-INFECTED` | Any `INFECTED` / `QUARANTINED` verdict | `P1` | Verify download blocked; purge object; review uploader |
| `ALERT-CHILD-SAFETY-ESC` | `CHILD`/`TEEN` safety violation or high-severity report | `P0` | Escalate to `CHILD_SAFETY_OFFICER_EMAILS`; preserve audit trail |
| `ALERT-WEBHOOK-DLQ` | `payment_webhook_events` `DEAD_LETTER` > 0 | `P1` | Inspect idempotency key & replay safely after fix |
| `ALERT-COST-QUOTA` | Gemini/Upstash/R2/Vercel usage > `80%` monthly cap | `P2` | Verify AI per-user daily caps (`20` free / `100` pro) |
