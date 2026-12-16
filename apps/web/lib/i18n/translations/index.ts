import type { SupportedLanguage } from '@platform/types';
import type { TranslationDictionary } from './types';
import { selectPluralCategory } from '../formatters';
import { en } from './en';
import { es } from './es';
import { fr } from './fr';
import { de } from './de';
import { hi } from './hi';
import { te } from './te';
import { zh } from './zh';
import { ar } from './ar';
import { ja } from './ja';
import { pt } from './pt';

export type { TranslationDictionary };
export { en, es, fr, de, hi, te, zh, ar, ja, pt };

export const TRANSLATIONS: Record<SupportedLanguage, TranslationDictionary> = {
  en,
  es,
  fr,
  de,
  hi,
  te,
  zh,
  ar,
  ja,
  pt,
};

const loadedLocaleCache = new Map<SupportedLanguage, TranslationDictionary>([['en', en]]);
const warnedMissingKeys = new Set<string>();

function warnMissingKeyOnce(language: string, key: string): void {
  if (typeof process !== 'undefined' && process.env?.NODE_ENV === 'development') {
    const cacheKey = `${language}:${key}`;
    if (!warnedMissingKeys.has(cacheKey)) {
      warnedMissingKeys.add(cacheKey);
      console.warn(`[i18n] Missing translation key "${key}" for locale "${language}"`);
    }
  }
}

/**
 * Dynamically loads a single locale chunk on demand for client runtime efficiency.
 * Falls back safely to cached English dictionary if chunk loading fails.
 */
export async function loadLocaleDictionary(
  language: SupportedLanguage
): Promise<TranslationDictionary> {
  const cached = loadedLocaleCache.get(language);
  if (cached) return cached;

  let loaded: TranslationDictionary = en;
  try {
    switch (language) {
      case 'ar':
        loaded = (await import('./ar')).ar;
        break;
      case 'es':
        loaded = (await import('./es')).es;
        break;
      case 'fr':
        loaded = (await import('./fr')).fr;
        break;
      case 'de':
        loaded = (await import('./de')).de;
        break;
      case 'hi':
        loaded = (await import('./hi')).hi;
        break;
      case 'te':
        loaded = (await import('./te')).te;
        break;
      case 'zh':
        loaded = (await import('./zh')).zh;
        break;
      case 'ja':
        loaded = (await import('./ja')).ja;
        break;
      case 'pt':
        loaded = (await import('./pt')).pt;
        break;
      case 'en':
      default:
        loaded = en;
        break;
    }
  } catch (err) {
    if (typeof process !== 'undefined' && process.env?.NODE_ENV === 'development') {
      console.warn(`[i18n] Failed to load locale chunk "${language}", falling back to en`, err);
    }
    return en;
  }
  loadedLocaleCache.set(language, loaded);
  return loaded;
}

/**
 * Resolves a nested value (string or plural map) by dotted path.
 */
function resolveNode(obj: unknown, path: string): unknown {
  if (!obj || typeof obj !== 'object') return undefined;
  const parts = path.split('.');
  let current: unknown = obj;
  for (const part of parts) {
    if (current && typeof current === 'object' && part in current) {
      current = (current as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return current;
}

function interpolateParams(
  template: string,
  params?: Record<string, string | number>
): string {
  if (!params || Object.keys(params).length === 0) {
    return template;
  }
  return template.replace(/\{(\w+)\}/g, (_, k) =>
    params[k] !== undefined ? String(params[k]) : `{${k}}`
  );
}

/**
 * Translates a key for a given language, interpolating params like `{name}`.
 * Strictly falls back to English if the translation or specific key is missing.
 */
export function translateKey(
  language: SupportedLanguage,
  key: string,
  params?: Record<string, string | number>
): string {
  const dictionary = loadedLocaleCache.get(language) || TRANSLATIONS[language] || TRANSLATIONS.en;
  const raw = resolveNode(dictionary, key);
  let text = typeof raw === 'string' ? raw : undefined;

  if (text === undefined && language !== 'en') {
    warnMissingKeyOnce(language, key);
    const enRaw = resolveNode(TRANSLATIONS.en, key);
    text = typeof enRaw === 'string' ? enRaw : undefined;
  }

  if (text === undefined) {
    warnMissingKeyOnce(language, key);
    return key;
  }

  return interpolateParams(text, params);
}

/**
 * Translates CLDR plural forms (`zero`, `one`, `two`, `few`, `many`, `other`)
 * using Intl.PluralRules for accurate Arabic, English, Hindi, Telugu, and CJK pluralization.
 */
export function translatePlural(
  language: SupportedLanguage,
  key: string,
  count: number,
  params?: Record<string, string | number>
): string {
  const dictionary = loadedLocaleCache.get(language) || TRANSLATIONS[language] || TRANSLATIONS.en;
  const node =
    (resolveNode(dictionary, key) as Record<string, string> | undefined) ||
    (resolveNode(TRANSLATIONS.en, key) as Record<string, string> | undefined);

  if (!node || typeof node !== 'object') {
    warnMissingKeyOnce(language, key);
    return String(count);
  }

  const category = selectPluralCategory(count, language);
  const template =
    node[category] ||
    (count === 0 && node.zero) ||
    node.other ||
    node.one ||
    (resolveNode(TRANSLATIONS.en, `${key}.other`) as string) ||
    String(count);

  return interpolateParams(template, { count, ...(params || {}) });
}

/**
 * Translates machine-readable backend API error codes cleanly at the presentation layer
 * without altering API contracts.
 */
export function translateApiError(
  language: SupportedLanguage,
  errorCode?: string | null,
  fallbackMessage?: string | null
): string {
  const dictionary = loadedLocaleCache.get(language) || TRANSLATIONS[language] || TRANSLATIONS.en;
  if (errorCode) {
    const normalized = errorCode.trim().toUpperCase();
    const mapped =
      dictionary.apiErrors?.[normalized as keyof TranslationDictionary['apiErrors']] ||
      TRANSLATIONS.en.apiErrors?.[normalized as keyof TranslationDictionary['apiErrors']];
    if (mapped) {
      return mapped;
    }
  }
  if (fallbackMessage && fallbackMessage.trim().length > 0 && language === 'en') {
    return fallbackMessage;
  }
  return dictionary.apiErrors?.UNKNOWN_ERROR || TRANSLATIONS.en.apiErrors.UNKNOWN_ERROR;
}
