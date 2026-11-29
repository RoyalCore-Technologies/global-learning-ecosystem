import type { SupportedLanguage } from '@platform/types';
import type { TranslationDictionary } from './types';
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

/**
 * Resolves a nested key in an object (e.g. "nav.dashboard").
 */
function resolvePath(obj: unknown, path: string): string | undefined {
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
  return typeof current === 'string' ? current : undefined;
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
  const dictionary = TRANSLATIONS[language] || TRANSLATIONS.en;
  let text = resolvePath(dictionary, key);

  // Fallback to English if key is missing in target language
  if (text === undefined && language !== 'en') {
    text = resolvePath(TRANSLATIONS.en, key);
  }

  // If still not found, return key
  if (text === undefined) {
    return key;
  }

  // Parameter interpolation
  if (params && Object.keys(params).length > 0) {
    return text.replace(/\{(\w+)\}/g, (_, k) => {
      return params[k] !== undefined ? String(params[k]) : `{${k}}`;
    });
  }

  return text;
}
