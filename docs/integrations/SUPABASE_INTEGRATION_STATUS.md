# Supabase Integration Status & Security Verification

**Scope:** Authentication, Middleware Session Enforcement, Typed RLS Data Helpers, Storage Upload Paths, and Database Migrations (`001`–`013`).

---

## 1. Client & SSR Configuration Security

- **Browser Client (`apps/web/lib/supabase/client.ts`):**
  - Uses `@supabase/ssr` `createBrowserClient` with `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
  - Pre-existing fail-closed configuration helpers (`isSupabaseBrowserConfigured()`, `SupabaseConfigurationError`) preserved intact.
- **Server Client (`apps/web/lib/supabase/server.ts`):**
  - Uses `@supabase/ssr` `createServerClient` backed by request cookies.
  - `requireAuthUser()` remains strictly fail-closed (throws when unconfigured in production; tested in `apps/web/lib/supabase/fail-closed.spec.ts`).
  - `requireAuthOrDemoUser()` separates live auth checks from explicitly enabled local demo cookie access and preserves fail-closed production guarantees when `NEXT_PUBLIC_ENABLE_DEMO_MODE=false`.
- **Middleware (`apps/web/lib/supabase/middleware.ts`):**
  - Refreshes Supabase SSR sessions on matched routes (`apps/web/middleware.ts`), protects authenticated pages including `/communities/create`, `/admin`, `/creator`, `/settings`, `/messages`, and routes unauthenticated users cleanly to `/auth/login?next=...`.
  - Returns HTTP `503` when Supabase env vars are missing in production (`fail-closed.spec.ts` verified).
- **Zero Client Secret Leakage:**
  - Verified by workspace grep scan across `apps/web/app`, `apps/web/components`, and `apps/web/lib`: `SUPABASE_SERVICE_ROLE_KEY`, Stripe/Razorpay secrets, and live JWTs are **never** referenced in frontend bundles.

---

## 2. Typed, RLS-Aware Frontend Query & Storage Helpers

Implemented in `apps/web/lib/supabase/queries.ts` (uses only user-scoped anon/session `SupabaseClient`):

- `fetchProfileById(supabase, userId)` — reads public/self `profiles` projection.
- `updateOwnProfileSettings(supabase, userId, updates)` — RLS-scoped self update on `profiles`.
- `fetchPublishedCourses(supabase, limit)` — queries published rows in `courses`.
- `fetchPublicCommunities(supabase, limit)` — queries `communities`.
- `fetchUserNotifications(supabase, userId, limit)` — queries recipient-scoped `notifications`.
- `fetchUserConversations(supabase, limit)` & `fetchConversationMessages(supabase, conversationId, limit)` — uses `ConversationRecord` / `DirectMessageRecord` aligned with RLS policies.
- `uploadUserAvatar(supabase, userId, file)` — uploads avatars into the `avatars` storage bucket under `{userId}/avatar-<timestamp>.<ext>` matching user-folder RLS rules (`003_storage_buckets.sql`).

---

## 3. Auth Callback & Account Recovery Readiness

- **Callback Handler (`apps/web/app/auth/callback/route.ts`):**
  - Supports OAuth/PKCE `?code=` (`exchangeCodeForSession`) and email/recovery OTP `?token_hash=&type=` (`verifyOtp`).
  - Sanitizes `next` redirect targets via `sanitizeRedirectUrl` to prevent open-redirect vulnerabilities.
  - Preserves `?error=` forwarding to `/auth/login` when verification fails or is missing parameters.
- **Auth Context (`apps/web/lib/auth/auth-context.tsx`):**
  - Subscribes to `supabase.auth.onAuthStateChange`, loads user profile from backend `profiles/me`, fetches real unread notification count, provides isolated demo student identity only when `isDemoModeActive()` is true, and clears state cleanly on `signOut()`.

---

## 4. Database Schema & Live Execution Status

- **Schema Migrations Present (`packages/db/migrations/`):** `001_role_security_policy.sql` through `013_monetization_inbox_hardening.sql` (including rollback scripts for `011`, `012`, `013`).
- **Offline SQL / PGlite Verification:** `@platform/db` Vitest suite passes **11 files / 103 tests** verifying schema, RLS messaging, child safety, AI foundation, localization, and monetization inbox behavior.
- **Live Cloud Connectivity Status:** **Not executed in this environment** — live Supabase project URL/anon keys, remote migration application, email SMTP/Resend delivery, and Storage bucket ACL live tests require injecting staging/production environment credentials in Supabase/Vercel.
