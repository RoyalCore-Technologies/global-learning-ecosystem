# LEARNOVA — CORE LEARNING WORKFLOW AUDIT (PHASE N.3)

**Date:** 2026-11-28  

- **Courses & Modules (`courses/`, `modules.controller.ts`, `lessons.controller.ts`):** CRUD and discovery endpoints guarded by `JwtAuthGuard` and `InstructorGuard` (`25` unit tests passing in `courses.service.spec.ts`).
- **Enrollments & Progress (`enrollments/`, `me-enrollments.controller.ts`, `lesson-progress.controller.ts`):** Progress updates and enrollment queries (`15` unit tests passing in `enrollments.service.spec.ts`; `6` PGlite tests in `learning-foundation.spec.ts`).
- **AI Learning Assistance (`ai/`, `app/ai-assistant/`):** Supports live LLM (`GEMINI_API_KEY` / `AI_PROVIDER_API_KEY`) with deterministic local academic engine fallback when unconfigured or timed out (`28` tests in `ai.service.spec.ts`).
- **External Gap:** Live Supabase queries and live LLM API calls remain unverified until staging activation.
