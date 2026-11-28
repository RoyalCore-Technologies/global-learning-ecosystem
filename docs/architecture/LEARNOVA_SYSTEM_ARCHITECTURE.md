# LEARNOVA — SYSTEM ARCHITECTURE & INTEGRATION SPECIFICATION
**Version:** 2.0.0  
**Pattern:** Modular Monolith with Shared Turborepo Monorepo Architecture

---

## 1. Monorepo Structure & Package Topology
```
global-learning-ecosystem/
├── apps/
│   ├── web/        # Next.js 14 App Router Frontend (React 18, Tailwind, Lucide, KaTeX)
│   └── api/        # NestJS 10 Backend Modular Microservices & REST API
├── packages/
│   ├── types/      # Shared TypeScript Domain DTOs, Enums, Interfaces, i18n
│   ├── db/         # Supabase PostgreSQL, PGlite Sandbox, Schema Migrations
│   ├── ui/         # Core Brand Shared UI Component Library
│   └── config/     # Monorepo Tailwind, ESLint, TypeScript Configurations
└── docs/           # System Specifications, Design Tokens, Security Audits
```

---

## 2. Data Flow & Execution Boundaries

```mermaid
flowchart LR
    subgraph Client ["Client Layer (apps/web)"]
        Browser["Next.js 14 App Router"]
        DemoSvc["Demo Resolver (Offline Mode)"]
        Browser --> DemoSvc
    end

    subgraph API ["Application Server (apps/api)"]
        NestApp["NestJS Core Modules"]
        AuthGuard["JWT / Role Guards"]
        SafetySvc["Child Safety & Content Moderation"]
        NestApp --> AuthGuard
        NestApp --> SafetySvc
    end

    subgraph Data ["Data & Storage Layer"]
        PG["PostgreSQL (Supabase)"]
        PGlite["PGlite In-Memory (Offline/CI)"]
    end

    Browser -- "apiClient (Bearer Token)" --> NestApp
    NestApp --> PG
    DemoSvc -. "Zero Network Roundtrips" .-> PGlite
```

---

## 3. Cognitive Engine (AI Learning Assistant)
- **Model Agnostic**: Abstracted through `AcademicAiProvider`.
- **Socratic Instruction**: Configured with system prompts that mandate inquiry-driven pedagogical scaffolding.
- **Prompt Shielding**: Detects and neutralizes prompt-injection attempts and homework-cheating patterns.
- **Source Verification**: Hard distinction between LLM cognitive reasoning and verified textbook/academic citations.
