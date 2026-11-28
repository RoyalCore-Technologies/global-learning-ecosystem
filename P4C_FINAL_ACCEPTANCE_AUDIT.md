# Learnova P4.C — Final Acceptance Audit Report

**Audit Mode:** Strictly Read-Only Independent Verification  
**Date:** 2026-11-15  
**Auditor:** Antigravity Independent Quality & Security Auditor  
**Audit Scope:** Learnova Milestone P4.C — Frontend Internationalization, RTL Layout & Settings  
**Verdict:** **PASS WITH ISSUES**  
**Recommendation:** Accept P4.C for structural foundation and proceed to target remediation before beginning P4.D.

---

## 1. Executive Summary & Verdict

Milestone **P4.C** was subjected to an independent, adversarial, read-only acceptance audit to verify actual implementation code, translations, layout behaviors, session isolation, and locale formatting.

### Verdict Rationale: **PASS WITH ISSUES**
- **Foundation Acceptance**: The core i18n architecture, canonical registry integration (`@platform/types`), 10-language catalog structure with 100% key parity, dynamic document-level RTL directionality (`<html dir="rtl" lang="ar">`), and decoupling between user interface language and course instructional language are solidly built, verified, and passing all 490 monorepo tests with clean Next.js 15 production builds.
- **Issues Identified**: 5 specific issues were uncovered in the actual implementation:
  1. *Session leakage*: User language preference in `localStorage` leaks across logouts and account switches because `I18nProvider` does not listen to Supabase auth events or sync from `profiles/me` on login.
  2. *Physical CSS in core component*: `apps/web/components/ui/input.tsx` enforces hardcoded physical classes (`text-left`, `left-3.5`, `right-3.5`, `pl-10`, `pr-10`) that break icon positioning in RTL mode.
  3. *Unconnected currency formatters*: `apps/web/lib/monetization.ts` hardcodes `'en-US'` locale, and `pricing/page.tsx` hardcodes `$` string formatting instead of consuming `formatCurrency()`.
  4. *Incomplete page-level translation consumption*: Key routes (`/dashboard`, `/creator`, `/pricing`, `/guardian`, `/auth/*`) retain hardcoded English JSX bodies despite dictionary keys existing.
  5. *Accessibility gaps in language switcher*: The `TopNavbar` language dropdown lacks ARIA semantics (`aria-expanded`, `aria-haspopup`) and keyboard navigation handlers.

---

## 2. Audit Area Findings

### Area 1: Translation Quality & Catalog Parity
**Inspection Target:** `apps/web/lib/i18n/translations/` (`types.ts`, `en.ts`, `es.ts`, `fr.ts`, `de.ts`, `hi.ts`, `te.ts`, `zh.ts`, `ar.ts`, `ja.ts`, `pt.ts`).

- **Key Parity**: 100% parity across all 10 language files (each file defines exactly 130 lines spanning `common`, `nav`, `topNav`, `dashboard`, `courses`, `settings`, `aiAssistant`, `guardian`, `auth`, `errors`).
- **Translation Fidelity**:
  - **Telugu (`te.ts`)**: Authentic, idiomatic Telugu phrasing. Validated examples: `భద్రపరచు` (Save), `రద్దు చేయి` (Cancel), `కోర్సు కాటలాగ్ & లెర్నింగ్ పాత్‌లు`, `పాఠం AI అభ్యాస సహాయకుడు`. Zero broken transliterations or English placeholders.
  - **Hindi (`hi.ts`)**: Natural Devanagari script. Validated examples: `वापसी पर स्वागत है, {name}!`, `पाठ्यक्रम कैटलॉग और शिक्षण मार्ग`, `पाठ AI शिक्षण साथी`. Standard Indian tech terminology (`डैशबोर्ड`, `साइन आउट`) used appropriately.
  - **Arabic (`ar.ts`)**: Classical Arabic with accurate bidirectional meaning. Validated examples: `لوحة التحكم` (Dashboard), `خلاصة المعرفة` (Knowledge Feed), `مساعد الذكاء الاصطناعي للدرس`. No corrupted glyphs or incorrect letter connections.
  - **Japanese (`ja.ts`)**: Natural Japanese with appropriate honorifics and technical terms. Validated examples: `おかえりなさい、{name} さん！`, `受講中のコース`, `レッスン AI コンパニオン`.
- **Completeness vs Parity Finding**:
  - While catalog key parity is 100%, **application consumption completeness is partial**.
  - Components consuming translations: `Sidebar`, `TopNavbar`, `AppShell`, `MobileBottomNav`, `/courses`, and `/profile/edit`.
  - Pages retaining hardcoded English text: `/dashboard`, `/explore`, `/communities`, `/creator`, `/pricing`, `/guardian`, `/auth/login`, `/auth/register`.

---

### Area 2: Application-Wide RTL Layout
**Inspection Target:** `apps/web/components/layout/`, `apps/web/components/ui/`, `apps/web/app/`.

- **Document Metadata**:
  `apps/web/lib/i18n/context.tsx` dynamically sets `document.documentElement.dir = 'rtl'` and `lang = 'ar'` when Arabic is active.
- **Layout Shell**:
  - `Sidebar` uses `border-e border-surface-border` (logical end border).
  - Navigation links correctly swap chevron directions (`isRTL ? <ChevronLeft /> : <ChevronRight />`).
  - Mobile drawer in `AppShell` correctly uses `border-e` and flex-start positioning.
- **Confirmed Defect (Physical CSS in UI Inputs)**:
  In `apps/web/components/ui/input.tsx`:
  ```tsx
  Line 17: <div className="w-full space-y-1.5 text-left">
  Line 25: <div className="absolute left-3.5 flex items-center pointer-events-none text-slate-400">
  Line 36: leftIcon && 'pl-10',
  Line 37: rightIcon && 'pr-10',
  Line 44: <div className="absolute right-3.5 flex items-center text-slate-400">
  ```
  **Impact**: Under `dir="rtl"`, the input wrapper forces text alignment to the physical left (`text-left`), and input icons remain physically pinned to `left-3.5` with physical left padding (`pl-10`), conflicting with right-to-left typing.
  **Required Remediation**: Replace with logical utilities `text-start`, `start-3.5`, `end-3.5`, `ps-10`, `pe-10`.
- **Directional Icon Audit**:
  Pagination controls in `apps/web/app/courses/page.tsx` use fixed `ChevronLeft` for Previous and `ChevronRight` for Next without checking `isRTL`. In RTL, the "Next" button should point left and "Previous" should point right.

---

### Area 3: Language Persistence & Session Isolation
**Inspection Target:** `apps/web/lib/i18n/context.tsx`, `apps/web/app/profile/edit/page.tsx`, `apps/api/src/profiles/`.

- **Persistence Mechanics**:
  - Unauthenticated users: stored in `localStorage` under key `learnova_preferred_language`.
  - Authenticated users: `PATCH /api/v1/profiles/me` updates `profiles.preferred_language` in PostgreSQL.
- **Confirmed Defect (Cross-Session Language Leakage)**:
  - `I18nProvider` initializes on client mount purely by reading `localStorage.getItem(STORAGE_KEY)`. It **never** invokes `GET /api/v1/profiles/me` on mount.
  - Scenario tested:
    1. User A logs in, sets preferred language to Arabic (`ar`), and logs out.
    2. `handleSignOut` in `sidebar.tsx` calls `supabase.auth.signOut()` and redirects to `/auth/login`, but leaves `learnova_preferred_language = 'ar'` in `localStorage`.
    3. User B (whose database preference is English or Japanese) logs in on the same browser.
    4. `I18nProvider` continues rendering the entire application in Arabic because it does not synchronize with User B's authenticated profile or listen to Supabase `onAuthStateChange`.
  **Required Remediation**:
  1. Add an `auth.onAuthStateChange` listener or mount check: on `SIGNED_IN`, load user's `preferred_language` from their profile and update state.
  2. On `SIGNED_OUT`, clear `localStorage.removeItem(STORAGE_KEY)` or reset to `DEFAULT_LANGUAGE` ('en').

---

### Area 4: Locale Formatting & Regional Conventions
**Inspection Target:** `apps/web/lib/i18n/formatters.ts`, `apps/web/lib/monetization.ts`, `apps/web/app/pricing/page.tsx`.

- **Formatter Implementation**:
  - `formatDate`, `formatTime`, `formatNumber`, `formatCurrency`, `formatRelativeTime` all map `SupportedLanguage` to canonical BCP 47 locales via `getLanguageOption(lang).bcp47`.
  - Invalid input handling is robust: `formatDate` returns `''` on `isNaN`, `formatNumber` returns `'0'` on `isNaN`, and `formatCurrency` returns `'$0.00'`.
- **Currency Decoupling**:
  - `formatCurrency` correctly accepts `currency: string = 'USD'` as an explicit parameter rather than deriving the currency code from the UI language (e.g. Japanese language does not force JPY).
- **Confirmed Defect (Hardcoded Monetization Locale)**:
  - In `apps/web/lib/monetization.ts#L36`:
    ```typescript
    export function formatMonetaryAmount(amountCents: number, currency: string = 'USD'): string {
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: currency.toUpperCase(),
        minimumFractionDigits: 2,
      }).format(amountCents / 100);
    }
    ```
    Locale is hardcoded to `'en-US'`, ignoring user language preferences.
  - In `apps/web/app/pricing/page.tsx#L55`:
    ```typescript
    priceFormatted: `$${(TIER_PRICING_CENTS.PRO_LEARNER / 100).toFixed(0)}`
    ```
    Hardcoded string concatenation with `$` bypasses `Intl` formatting completely.

---

### Area 5: Accessibility & Responsive Behavior
**Inspection Target:** `apps/web/components/layout/top-navbar.tsx`, `apps/web/app/profile/edit/page.tsx`.

- **Document Language Attribute**:
  `<html lang="..." dir="...">` is synchronized on mount and update. Screen readers accurately recognize language switches.
- **Confirmed Defect (TopNavbar Language Dropdown Accessibility)**:
  In `apps/web/components/layout/top-navbar.tsx`:
  - Globe trigger button lacks `aria-haspopup="listbox"` and `aria-expanded={langMenuOpen}`.
  - Dropdown container lacks `role="listbox"`, and language items lack `role="option"` / `aria-selected`.
  - Keyboard users cannot navigate options with Arrow keys or close the dropdown with the Escape key.
- **Profile Edit Language Selector**:
  Grid buttons in `apps/web/app/profile/edit/page.tsx` lack `role="radio"` and `aria-checked={isSelected}`.

---

### Area 6: Regression Verification (P4.A & P4.B)
**Inspection Target:** Monorepo test suites across `@platform/types`, `@platform/db`, `@platform/api`, `@platform/web`.

- **P4.A Regression Check**:
  - Registry in `packages/types/src/i18n.ts`: Validated.
  - Schema migrations in `packages/db/migrations/012_global_localization.sql`: Validated.
  - DB tests (`localization.spec.ts`): 9/9 passed.
  - Types tests (`i18n.spec.ts`): 6/6 passed.
- **P4.B Regression Check**:
  - Multilingual AI Safety (`ai-safety.service.ts`): Telugu native verbs (`విస్మరించు`), Devanagari Hindi verbs (`अनदेखा`, `भूल`), and fail-closed age handling remain intact.
  - API AI tests (`ai.service.spec.ts`): 28/28 passed.
- **Monorepo Test Suite**:
  All 53 test files and 490 tests passed (100% green). Zero regressions detected.

---

## 3. Confirmed Defects vs. Potential Risks

| Issue ID | Severity | Category | Description | Status |
| :--- | :---: | :---: | :--- | :---: |
| **DEFECT-P4C-01** | High | Session Security / UX | Language preference in `localStorage` leaks between user accounts across logouts/logins. `I18nProvider` does not sync from `profiles/me` on mount. | Confirmed Defect |
| **DEFECT-P4C-02** | Medium | RTL Layout / UI | `apps/web/components/ui/input.tsx` contains hardcoded `text-left`, `left-3.5`, `pl-10`, causing misaligned text and icons in Arabic RTL. | Confirmed Defect |
| **DEFECT-P4C-03** | Medium | i18n Formatting | `monetization.ts` hardcodes `'en-US'` locale; `pricing/page.tsx` hardcodes `$${...}` bypassing `formatCurrency`. | Confirmed Defect |
| **DEFECT-P4C-04** | Medium | Completeness | Key application routes (`/dashboard`, `/creator`, `/pricing`, `/guardian`, `/auth/*`) retain hardcoded English JSX bodies despite dictionary keys existing. | Confirmed Defect |
| **DEFECT-P4C-05** | Low | Accessibility | `TopNavbar` language switcher dropdown lacks ARIA semantics (`aria-expanded`, `aria-haspopup`) and Escape/Arrow keyboard handling. | Confirmed Defect |
| **RISK-P4C-01** | Low | Performance / FOID | Initial SSR HTML is `<html lang="en" dir="ltr">`; client-side hydration updates to `dir="rtl"`, causing a brief visual shift for Arabic users on initial page load. | Architectural Note |

---

## 4. Required Remediation Plan

To achieve full production-grade internationalization before P4.D:

1. **Remediate DEFECT-P4C-01 (Session Isolation & Profile Sync)**:
   - In `apps/web/lib/i18n/context.tsx`, listen to Supabase `onAuthStateChange`.
   - On `SIGNED_IN`, fetch user profile (`apiClient('profiles/me')`) and sync `preferred_language`.
   - On `SIGNED_OUT`, clear `localStorage.removeItem(STORAGE_KEY)` and reset to `DEFAULT_LANGUAGE` ('en').
2. **Remediate DEFECT-P4C-02 (Logical CSS in Input Component)**:
   - In `apps/web/components/ui/input.tsx`, replace `text-left` with `text-start`, `left-3.5` with `start-3.5`, `right-3.5` with `end-3.5`, `pl-10` with `ps-10`, and `pr-10` with `pe-10`.
3. **Remediate DEFECT-P4C-03 (Locale-Aware Monetization Formatting)**:
   - Update `formatMonetaryAmount` in `apps/web/lib/monetization.ts` to accept optional `language: SupportedLanguage` and use its BCP 47 locale.
   - Refactor `apps/web/app/pricing/page.tsx` to use `formatCurrency`.
4. **Remediate DEFECT-P4C-04 (Route-Level Translation Adoption)**:
   - Progressively integrate `useI18n()` into `/dashboard`, `/creator`, `/pricing`, `/guardian`, and `/auth/*`.
5. **Remediate DEFECT-P4C-05 (Dropdown Accessibility)**:
   - Add `aria-haspopup="listbox"`, `aria-expanded={langMenuOpen}`, `role="listbox"`, `role="option"`, and Escape key listener to `TopNavbar`.

---

## 5. Explicit Recommendation on Milestone P4.C Acceptance

**Recommendation:** **ACCEPT P4.C WITH DIRECTED REMEDIATION**

The architectural foundation of P4.C (canonical typing, database support, 10-language catalogs, RTL document attributes, and separation of UI vs. course content languages) is solid, verified, and free of blocking regressions. The 5 identified defects should be targeted in a focused remediation phase prior to advancing to Milestone P4.D.
