/**
 * @platform/types — Global Localization & Multilingual Registry
 * Canonical source of truth for platform languages, text directions, and BCP 47 tags.
 */

export type SupportedLanguage =
  | 'en'
  | 'es'
  | 'fr'
  | 'de'
  | 'hi'
  | 'te'
  | 'zh'
  | 'ar'
  | 'ja'
  | 'pt';

export type TextDirection = 'ltr' | 'rtl';

/**
 * Standard BCP 47 language tag validation regex.
 * Accepts primary language subtag (2-3 letters) and optional script/region subtags (e.g. en, es-ES, zh-CN, pt-BR).
 */
export const BCP47_LANGUAGE_TAG_REGEX = /^[a-z]{2,3}(-[A-Za-z0-9]+)*$/;

export type TranslationCompleteness = 'complete' | 'provisional';
export type TranslationReviewStatus = 'canonical' | 'provisional-needs-human-review';

export interface LocaleFormattingConfig {
  numberLocale: string;
  currencyDisplay: 'symbol' | 'narrowSymbol' | 'code';
  dateStyle: 'short' | 'medium' | 'long';
  numeralSystem: 'latn' | 'arab';
}

export interface LanguageOption {
  code: SupportedLanguage;
  label: string;
  nativeLabel: string;
  dir: TextDirection;
  bcp47: string;
  isRTL: boolean;
  fallbackLocale: SupportedLanguage;
  completeness: TranslationCompleteness;
  humanReviewStatus: TranslationReviewStatus;
  formatting: LocaleFormattingConfig;
}

/**
 * Authoritative platform default language for first-time or unauthenticated users.
 */
export const DEFAULT_LANGUAGE: SupportedLanguage = 'en';

/**
 * Canonical registry of all 10 supported launch languages.
 * Non-English UI catalogs are marked provisional until editorial sign-off per region.
 */
export const SUPPORTED_LANGUAGES: readonly LanguageOption[] = [
  {
    code: 'en',
    label: 'English',
    nativeLabel: 'English',
    dir: 'ltr',
    bcp47: 'en-US',
    isRTL: false,
    fallbackLocale: 'en',
    completeness: 'complete',
    humanReviewStatus: 'canonical',
    formatting: { numberLocale: 'en-US', currencyDisplay: 'symbol', dateStyle: 'medium', numeralSystem: 'latn' },
  },
  {
    code: 'es',
    label: 'Spanish',
    nativeLabel: 'Español',
    dir: 'ltr',
    bcp47: 'es-ES',
    isRTL: false,
    fallbackLocale: 'en',
    completeness: 'provisional',
    humanReviewStatus: 'provisional-needs-human-review',
    formatting: { numberLocale: 'es-ES', currencyDisplay: 'symbol', dateStyle: 'medium', numeralSystem: 'latn' },
  },
  {
    code: 'fr',
    label: 'French',
    nativeLabel: 'Français',
    dir: 'ltr',
    bcp47: 'fr-FR',
    isRTL: false,
    fallbackLocale: 'en',
    completeness: 'provisional',
    humanReviewStatus: 'provisional-needs-human-review',
    formatting: { numberLocale: 'fr-FR', currencyDisplay: 'symbol', dateStyle: 'medium', numeralSystem: 'latn' },
  },
  {
    code: 'de',
    label: 'German',
    nativeLabel: 'Deutsch',
    dir: 'ltr',
    bcp47: 'de-DE',
    isRTL: false,
    fallbackLocale: 'en',
    completeness: 'provisional',
    humanReviewStatus: 'provisional-needs-human-review',
    formatting: { numberLocale: 'de-DE', currencyDisplay: 'symbol', dateStyle: 'medium', numeralSystem: 'latn' },
  },
  {
    code: 'hi',
    label: 'Hindi',
    nativeLabel: 'हिन्दी',
    dir: 'ltr',
    bcp47: 'hi-IN',
    isRTL: false,
    fallbackLocale: 'en',
    completeness: 'provisional',
    humanReviewStatus: 'provisional-needs-human-review',
    formatting: { numberLocale: 'hi-IN', currencyDisplay: 'symbol', dateStyle: 'medium', numeralSystem: 'latn' },
  },
  {
    code: 'te',
    label: 'Telugu',
    nativeLabel: 'తెలుగు',
    dir: 'ltr',
    bcp47: 'te-IN',
    isRTL: false,
    fallbackLocale: 'en',
    completeness: 'provisional',
    humanReviewStatus: 'provisional-needs-human-review',
    formatting: { numberLocale: 'te-IN', currencyDisplay: 'symbol', dateStyle: 'medium', numeralSystem: 'latn' },
  },
  {
    code: 'zh',
    label: 'Chinese',
    nativeLabel: '中文',
    dir: 'ltr',
    bcp47: 'zh-CN',
    isRTL: false,
    fallbackLocale: 'en',
    completeness: 'provisional',
    humanReviewStatus: 'provisional-needs-human-review',
    formatting: { numberLocale: 'zh-CN', currencyDisplay: 'symbol', dateStyle: 'medium', numeralSystem: 'latn' },
  },
  {
    code: 'ar',
    label: 'Arabic',
    nativeLabel: 'العربية',
    dir: 'rtl',
    bcp47: 'ar-SA',
    isRTL: true,
    fallbackLocale: 'en',
    completeness: 'provisional',
    humanReviewStatus: 'provisional-needs-human-review',
    formatting: { numberLocale: 'ar-SA', currencyDisplay: 'symbol', dateStyle: 'medium', numeralSystem: 'arab' },
  },
  {
    code: 'ja',
    label: 'Japanese',
    nativeLabel: '日本語',
    dir: 'ltr',
    bcp47: 'ja-JP',
    isRTL: false,
    fallbackLocale: 'en',
    completeness: 'provisional',
    humanReviewStatus: 'provisional-needs-human-review',
    formatting: { numberLocale: 'ja-JP', currencyDisplay: 'symbol', dateStyle: 'medium', numeralSystem: 'latn' },
  },
  {
    code: 'pt',
    label: 'Portuguese',
    nativeLabel: 'Português',
    dir: 'ltr',
    bcp47: 'pt-BR',
    isRTL: false,
    fallbackLocale: 'en',
    completeness: 'provisional',
    humanReviewStatus: 'provisional-needs-human-review',
    formatting: { numberLocale: 'pt-BR', currencyDisplay: 'symbol', dateStyle: 'medium', numeralSystem: 'latn' },
  },
] as const;

export function getLocaleRegistrySummary() {
  return SUPPORTED_LANGUAGES.map((l) => ({
    code: l.code,
    nativeLabel: l.nativeLabel,
    dir: l.dir,
    bcp47: l.bcp47,
    fallbackLocale: l.fallbackLocale,
    completeness: l.completeness,
    humanReviewStatus: l.humanReviewStatus,
  }));
}

export const SUPPORTED_LANGUAGE_CODES: readonly SupportedLanguage[] = SUPPORTED_LANGUAGES.map(
  (lang) => lang.code
);

/**
 * Backwards compatibility alias for AI companion imports.
 */
export const AI_SUPPORTED_LANGUAGES = SUPPORTED_LANGUAGES;

/**
 * Type guard to check if a string is a supported language.
 */
export function isSupportedLanguage(code: unknown): code is SupportedLanguage {
  if (typeof code !== 'string') return false;
  const normalized = code.trim().toLowerCase().split(/[-_]/)[0];
  return (SUPPORTED_LANGUAGE_CODES as readonly string[]).includes(normalized);
}

/**
 * Normalizes an arbitrary language tag (e.g. "es-MX", "FR", "unknown") to a canonical SupportedLanguage.
 * Falls back to DEFAULT_LANGUAGE ('en') if unrecognized.
 */
export function normalizeLanguageCode(code?: string | null): SupportedLanguage {
  if (!code) return DEFAULT_LANGUAGE;
  const normalized = code.trim().toLowerCase().split(/[-_]/)[0];
  return isSupportedLanguage(normalized) ? (normalized as SupportedLanguage) : DEFAULT_LANGUAGE;
}

/**
 * Retrieves the full language option metadata for a given language code.
 */
export function getLanguageOption(code?: string | null): LanguageOption {
  const normalized = normalizeLanguageCode(code);
  return (
    SUPPORTED_LANGUAGES.find((l) => l.code === normalized) ||
    SUPPORTED_LANGUAGES[0]
  );
}

/**
 * Returns 'rtl' for right-to-left languages (e.g. Arabic) or 'ltr' for all others.
 */
export function getTextDirection(code?: string | null): TextDirection {
  return getLanguageOption(code).dir;
}
