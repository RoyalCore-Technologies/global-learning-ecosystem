# Learnova Frontend & Full-Screen Audit Report

**Scope:** `apps/web` (`@platform/web`, Next.js 15.5.29 App Router) & `packages/ui` (`@platform/ui`)  
**Verification Baseline:** TypeScript strict check (`tsc --noEmit`), Next.js ESLint (`next lint`), Vitest suite across monorepo, and production build with demo mode disabled (`NEXT_PUBLIC_ENABLE_DEMO_MODE=false`).

---

## 1. Systemic Defects Resolved

1. **Dark-Only Hardcoding Replaced with Light-First System:**
   - Enabled `darkMode: 'class'` in `apps/web/tailwind.config.ts` and moved `ThemeProvider` (`apps/web/lib/theme/theme-context.tsx`) default and SSR fallback to `'light'`.
   - Eliminated hardcoded `#080c14`, `text-white`, `text-slate-*`, and `bg-slate-900` surface classes across app routes and shared primitives, preserving intentional dark framing solely inside the 16:9 video canvas on `/courses/[id]`.
2. **Broken Navigation & Placeholder Controls Fixed:**
   - Replaced hardcoded sidebar user identity (`Alex Rivera` placeholder and hardcoded `"3"` unread count) with live `useAuth()` session/profile state and real notification unread count (`apps/web/lib/auth/auth-context.tsx`, `apps/web/components/layout/sidebar.tsx`).
   - Fixed broken `?compose=true` vs `?compose=1` query mismatch between `TopNavbar` and `/explore`.
   - Replaced native browser `alert()` / `confirm()` dialogs with accessible `<ToastProvider>` / `useToast()` notifications and `<ConfirmDialog />` modals in `/communities/[slug]`, `/courses/[id]`, and `/creator`.
3. **Demo vs. Live Production Data Isolation:**
   - Fixed `/notifications` bug where unauthenticated/empty live responses fell back to `DEMO_NOTIFICATIONS` even outside demo mode.
   - Isolated `/dashboard`, `/admin`, `/settings`, `/messages`, `/bookmarks`, and `/api/user/export` so demo fixtures render only when demo mode is explicitly active and enabled (`NEXT_PUBLIC_ENABLE_DEMO_MODE !== 'false'`).
   - Replaced static fake `12ms` / `99.98%` system health cards in `/admin` with live probes against `/api/health` and `/backend-api/api/v1/health`.

---

## 2. Authentication & Route Protection Inventory

- **New / Upgraded Auth Flows:**
  - `/auth/login` (`apps/web/app/auth/login/page.tsx`): Reads `?error=`, `?reset=`, `?verified=` params, includes resend-confirmation action, supports `next=` safe redirect sanitization.
  - `/auth/register` (`apps/web/app/auth/register/page.tsx`): Password confirmation check, role selection buttons, light-first layout.
  - `/auth/forgot-password` (`apps/web/app/auth/forgot-password/page.tsx`): Dispatches Supabase password reset email redirecting to `/auth/callback?next=/auth/reset-password`.
  - `/auth/reset-password` (`apps/web/app/auth/reset-password/page.tsx`): Updates active recovery session password via `supabase.auth.updateUser`.
  - `/auth/verify-email` (`apps/web/app/auth/verify-email/page.tsx`): Displays verification instructions and resends signup confirmation link.
  - `/auth/callback` (`apps/web/app/auth/callback/route.ts`): Handles both PKCE `?code=` exchange and OTP `?token_hash=&type=` verification with error forwarding.
- **Server-Side Protected Route Layouts (`requireAuthOrDemoUser` / `updateSession`):**
  - Enforced across `/dashboard`, `/courses`, `/creator`, `/ai-assistant`, `/messages`, `/notifications`, `/bookmarks`, `/settings`, `/guardian`, `/admin`, `/profile/edit`, `/profile/safety`, and `/communities/create`.

---

## 3. Screen-by-Screen Upgrade Summary

| Route Area | Key Enhancements Implemented |
| :--- | :--- |
| `/` (Landing), `/demo`, `/pricing`, `/not-found` | Light-first academic hero & `PublicHeader`, pricing skeleton states + Free Open Scholar tier |
| `/dashboard` | Wired enrollments (`me/enrollments`), live communities join (`communities?limit=3`), and post spotlight (`posts?limit=1`) replacing fake velocity/educator blocks |
| `/explore`, `/bookmarks`, `/posts/[slug]` | `?compose=1` integration, error retry, `CodeBlock` rendering, child reply deletion |
| `/notifications`, `/settings`, `/profile/*` | Wired `notifications/preferences` GET/PATCH, wired privacy erasure (`safety/privacy-requests`) via `ConfirmDialog`, browser session summary, `inAppSystem` toggle |
| `/communities`, `/communities/create`, `/communities/[slug]` | Wired creation wizard `POST communities`, switched report dialog to `<ReportModal />`, replaced `alert`/`confirm` |
| `/messages` | Responsive desktop/mobile thread toggle and `currentUserId` dependency fix |
| `/courses`, `/courses/[id]`, `/creator`, `/ai-assistant` | Added shared `<Pagination />`, mobile Sessions `<Drawer />` in AI Assistant, keyboard shortcut button guard & `videoRef` toggle on course player, double-fetch hook fix, course slug input & metadata Edit modal (`PATCH courses/:id`) in Creator Studio |
| `/checkout/success`, `/checkout/cancel` | Stops webhook polling once `hasActiveAccess` becomes true; displays `verificationChecked` status cleanly |
| `/admin`, `/guardian`, `/guardian/consent/redeem` | Live health probe indicators, `EmptyState` for empty moderation queues, light-first contrast |

---

## 4. Verification Results (Latest Run)

- `pnpm --filter @platform/web exec tsc --noEmit`: Passed (0 errors).
- `pnpm --filter @platform/web lint`: Passed (0 errors; only pre-existing unused-var warnings in untouched `.spec.ts` files and pre-existing `lib/i18n/context.tsx`).
- `pnpm test` (`turbo run test` — 6 packages):
  - `@platform/db`: 11 test files, 103 tests passed
  - `@platform/types`: 5 test files, 37 tests passed
  - `@platform/api`: 29 test files, 387 tests passed
  - `@platform/web`: 46 test files, 278 tests passed
  - Total: **91 test files, 805 tests passed, 0 failures**.
- `NEXT_PUBLIC_ENABLE_DEMO_MODE=false pnpm --filter @platform/web build`: Passed (exit code 0, all App Router routes compiled and 19/19 static pages generated).
- **Environment Limitation (Honest Status):** Full live Playwright/Chromium browser UI acceptance against a live Supabase project was not executed in this workspace (no live browser binary or live Supabase project credentials present).
