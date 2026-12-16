# Learnova — P4 & P4.1 Internationalization, Multilingual & RTL Coverage Report

## 1. Canonical 10-Language Registry (`@platform/types`)

The canonical language registry lives in `packages/types/src/i18n.ts` (`SUPPORTED_LANGUAGES`) across 28 translation namespaces (including P4.2 secondary routes `bookmarks`, `checkout`, `postDetail`, `profileDetail` plus expanded `courses`, `communities`, `auth`, `guardian`, `safety`, `nav`, and `common`; all keys strictly verified for parity and interpolation placeholders across all 10 dictionaries):

| Code | Language | Native Label | Direction | BCP-47 | Completeness | Human Review Status |
|---|---|---|---|---|---|---|
| `en` | English | English | `ltr` | `en-US` | `complete` | `canonical` |
| `es` | Spanish | Español | `ltr` | `es-ES` | `provisional` | `provisional-needs-human-review` |
| `fr` | French | Français | `ltr` | `fr-FR` | `provisional` | `provisional-needs-human-review` |
| `de` | German | Deutsch | `ltr` | `de-DE` | `provisional` | `provisional-needs-human-review` |
| `hi` | Hindi | हिन्दी | `ltr` | `hi-IN` | `provisional` | `provisional-needs-human-review` |
| `te` | Telugu | తెలుగు | `ltr` | `te-IN` | `provisional` | `provisional-needs-human-review` |
| `zh` | Chinese | 中文 | `ltr` | `zh-CN` | `provisional` | `provisional-needs-human-review` |
| `ar` | Arabic | العربية | `rtl` | `ar-SA` | `provisional` | `provisional-needs-human-review` |
| `ja` | Japanese | 日本語 | `ltr` | `ja-JP` | `provisional` | `provisional-needs-human-review` |
| `pt` | Portuguese | Português | `ltr` | `pt-BR` | `provisional` | `provisional-needs-human-review` |

> **Important Disclosure:** All 9 non-English translation catalogs (`es`, `fr`, `de`, `hi`, `te`, `zh`, `ar`, `ja`, `pt`) remain explicitly marked `'provisional'` / `'provisional-needs-human-review'`. No external translation APIs were used, and native editorial + regional legal review is required before claiming production-certified translations.

## 2. Translation Runtime, Plurals, Lazy Loading & API Error Mapping

- **Type-Safe Nested Catalogs:** `apps/web/lib/i18n/translations/types.ts` defines the canonical `TranslationDictionary` schema across 28 namespaces (`common`, `nav`, `topNav`, `dashboard`, `courses`, `settings`, `aiAssistant`, `guardian`, `creator`, `pricing`, `auth`, `errors`, `shell`, `safety`, `moderation`, `messages`, `notifications`, `explore`, `communities`, `home`, `notFound`, `admin`, `apiErrors`, `bookmarks`, `checkout`, `postDetail`, `profileDetail`, and `plurals`).
- **On-Demand Locale Loading & Fallback:** `loadLocaleDictionary(language)` dynamically imports selected locale chunks with caching and an internal `try/catch` fallback to English (`en`) if chunk resolution fails or an unsupported runtime locale is passed.
- **CLDR Pluralization:** `selectPluralCategory(count, language)` and `translatePlural(language, key, count)` use `Intl.PluralRules(bcp47)` supporting English (`one`/`other`), Hindi/French/Portuguese, CJK (`other`), and Arabic all 6 CLDR categories (`zero`, `one`, `two`, `few`, `many`, `other`) in `apps/web/lib/i18n/translations/ar.ts`.
- **Development Missing-Key Diagnostics:** `translateKey` emits a one-time `console.warn` in `NODE_ENV === 'development'` for missing keys while falling back gracefully to English (`en`) and finally the raw key without crashing missing `{param}` placeholders.
- **Presentation-Layer API Error Mapping:** `translateApiError(language, errorCode, fallbackMessage)` translates structured `ApiError.code` values (`AGE_UNKNOWN`, `MINOR_RESTRICTED`, `GUARDIAN_CONSENT_REQUIRED`, `USER_BLOCKED`, `TARGET_UNAVAILABLE`, `PRIVATE_PROFILE`, `MONETIZATION_LOCKED_FOR_MINORS`, `GUARDIAN_CANNOT_ENABLE_PAYOUTS`, `RATE_LIMIT_EXCEEDED`, `ACCOUNT_BANNED`, `ACCOUNT_TOMBSTONED`, `UNKNOWN_ERROR`) across Messages, Explore, and Safety workflows without altering API security semantics.

## 3. RTL, Pre-Paint SSR/Hydration Safety, Fonts & Formatting

- **Zero-Flash Pre-Paint Init:** `apps/web/app/layout.tsx` executes a deterministic inline `localeInitScript` reading `learnova_preferred_language` before hydration to set `document.documentElement.lang` and `dir`, alongside a localized `<SkipToContentLink />` inside `I18nProvider` and storage-guarded `readStoredLanguageSafely()`.
- **Script Font Stacks & Bidi Isolation:** `apps/web/app/globals.css` configures font fallbacks (`Noto Sans Arabic`, `Noto Sans Devanagari`, `Noto Sans Telugu`, `Noto Sans SC`, `Noto Sans JP`), RTL comfortable line-height (`1.7`), and `unicode-bidi: isolate; direction: ltr;` on `code`, `pre`, and `[data-ltr="true"]` elements inside `[dir="rtl"]`. User-generated English/mixed content in RTL contexts uses `dir="auto"` (`messages`, `courses`, `explore`, `communities`) and `<bdi>` inside `LanguageSwitcher`.
- **Logical CSS & Directional Icons:** Shell and page layouts use logical properties (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`, `text-end`) with `rtl:rotate-180` on directional navigation chevrons/arrows.
- **Shared Language Switcher:** `apps/web/components/layout/language-switcher.tsx` implements WAI-ARIA `listbox`/`option` semantics, roving `tabIndex`, keyboard navigation (`ArrowDown`/`ArrowUp`/`Home`/`End`/`Escape`/`Tab`/`Enter`/`Space`), focus restoration (`triggerButtonRef.current?.focus()`), native + English labels, and unsaved form-state preservation across both `PublicHeader` and `TopNavbar`.
- **Locale Formatting & Minor-Unit Fidelity:** `apps/web/lib/monetization.ts` (`formatMonetaryAmount`) uses ISO 4217 `fromMinorUnits` and `getCurrencyDecimals` from `@platform/types` (supporting 0-decimal `JPY`/`KRW`, 2-decimal `USD`/`EUR`, 3-decimal `BHD`/`KWD`, and negative ledger adjustments) with explicit currency codes, zero speculative FX, and localized `formatDate` / `formatTime` / `formatDateTime` / `formatPercentage` across courses, creator studio, profiles, posts, communities, AI history, notifications, and admin probes.

## 4. Backend Multilingual Unicode Search & Content Language Boundaries

- **Unicode Search Fix:** `PostsService.getFeed`, `CommunitiesService.getCommunities`, `ChannelsService.getChannels`, and `CoursesService.getCourses` sanitize via `/[^\p{L}\p{M}\p{N}\s-]/gu`, preserving Arabic, Devanagari (including matras), Telugu (including vowel marks), CJK, accented Latin letters, digits, hyphens, and whitespace while stripping PostgREST/SQL filter operators (`,`, `.`, `(`, `)`, `%`, `_`, `;`).
- **Content Language Handling:** `courses.language` supports database filtering (`GET /courses?language=...`); `posts` and `communities` preserve original user-generated content untouched without automatic translation.

## 5. Remaining External Review & Acceptance Blockers

1. **Native Editorial & Legal Counsel Review:** All 9 non-English translation catalogs remain provisional and require qualified native-speaker editing plus regional legal verification (COPPA, GDPR-K, UK AADC, DPDP) prior to regional launch.
2. **CI Browser Font Provisioning & Host Notes:** `.github/workflows/staging.yml` (`playwright-staging-e2e`) provisions `fonts-noto-core` and `fonts-noto-cjk` for Arabic, Devanagari, Telugu, Simplified Chinese, and Japanese headless Chromium rendering on Ubuntu CI runners. Bare developer Linux containers lacking system Noto fonts should install `sudo apt-get install -y fonts-noto-core fonts-noto-cjk`; real screen-reader QA (NVDA/JAWS/VoiceOver) and WCAG certification remain external gates.
3. **Provisional Coverage Scope:** Core and secondary routes (`bookmarks`, `auth/forgot-password`, `auth/reset-password`, `auth/verify-email`, `checkout/*`, `communities/create`, `communities/[slug]`, `courses`, `courses/[id]`, `posts/[slug]`, `profile/[username]`, `profile/safety`, `guardian/consent/redeem`, sidebar navigation) now use localized translation keys across all 10 provisional dictionaries while preserving original user-generated content untouched. Non-English text across all 9 locales awaits qualified native-speaker and legal review before production promotion.
