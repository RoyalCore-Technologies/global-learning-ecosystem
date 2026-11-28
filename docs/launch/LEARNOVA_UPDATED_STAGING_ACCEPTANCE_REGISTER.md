# LEARNOVA — UPDATED STAGING ACCEPTANCE REGISTER (PHASE K.2)

**Date:** 2026-11-28  

| Acceptance Scenario | Local Mocked / PGlite Verification | Live Staging Verification Status |
| :--- | :--- | :--- |
| Two authorized users in one conversation | **Passed** (`messaging-rls.spec.ts`, `messages.service.spec.ts`, `messages.spec.ts`) | **Pending Live Supabase** |
| User outside conversation blocked | **Passed** (`messaging-rls.spec.ts`, `messages.service.spec.ts`) | **Pending Live Supabase** |
| Unauthorized requests (`401`/`403`) | **Passed** (`messages.spec.ts`, `admin.spec.ts`) | **Pending Live Supabase** |
| Minor-safety restrictions (`can_post_in_conversation`) | **Passed** (`messaging-rls.spec.ts`, `messages.service.spec.ts`) | **Pending Live Supabase** |
| Message history pagination & ordering | **Passed** (`messaging-rls.spec.ts`, `messages.service.ts` `joined_at DESC` / `created_at ASC`) | **Pending Live Supabase** |
| Message persistence & retrieval | **Passed** (`messaging-rls.spec.ts`, `messages.service.spec.ts`) | **Pending Live Supabase** |
| Admin & non-admin telemetry access | **Passed** (`moderation.controller.spec.ts`, `admin.spec.ts`) | **Pending Live Supabase** |
| Database errors & unavailable telemetry | **Passed** (`moderation.controller.spec.ts`, `messages.service.spec.ts`) | **Pending Live Supabase** |
| `pnpm-lock.yaml`, `--frozen-lockfile`, `pnpm lint`, Playwright E2E | **Blocked Offline** (`registry.npmjs.org` unreachable, `NO_ESLINT_INSTALLED`, `NO_LOCAL_BROWSER`) | **Pending Networked CI / Staging Runner** |
