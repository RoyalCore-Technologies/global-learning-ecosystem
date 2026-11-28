import { describe, it, expect } from 'vitest';
import {
  DEFAULT_LANGUAGE,
  SUPPORTED_LANGUAGES,
  SUPPORTED_LANGUAGE_CODES,
  AI_SUPPORTED_LANGUAGES,
  BCP47_LANGUAGE_TAG_REGEX,
  isSupportedLanguage,
  normalizeLanguageCode,
  getLanguageOption,
  getTextDirection,
  type SupportedLanguage,
} from './i18n.js';

describe('@platform/types — Global Localization & Multilingual Registry', () => {
  it('defines English as the authoritative platform default language', () => {
    expect(DEFAULT_LANGUAGE).toBe('en');
    expect(normalizeLanguageCode(null)).toBe('en');
    expect(normalizeLanguageCode(undefined)).toBe('en');
    expect(normalizeLanguageCode('')).toBe('en');
    expect(normalizeLanguageCode('unknown-xx')).toBe('en');
  });

  it('declares exactly 10 supported launch languages with valid metadata', () => {
    expect(SUPPORTED_LANGUAGES).toHaveLength(10);
    expect(SUPPORTED_LANGUAGE_CODES).toEqual([
      'en',
      'es',
      'fr',
      'de',
      'hi',
      'te',
      'zh',
      'ar',
      'ja',
      'pt',
    ]);

    for (const lang of SUPPORTED_LANGUAGES) {
      expect(typeof lang.code).toBe('string');
      expect(typeof lang.label).toBe('string');
      expect(typeof lang.nativeLabel).toBe('string');
      expect(['ltr', 'rtl']).toContain(lang.dir);
      expect(typeof lang.bcp47).toBe('string');
      expect(BCP47_LANGUAGE_TAG_REGEX.test(lang.bcp47)).toBe(true);
      expect(typeof lang.isRTL).toBe('boolean');
    }
  });

  it('correctly isolates Arabic as the only RTL language among the launch set', () => {
    const arabic = getLanguageOption('ar');
    expect(arabic.dir).toBe('rtl');
    expect(arabic.isRTL).toBe(true);
    expect(arabic.nativeLabel).toBe('العربية');
    expect(getTextDirection('ar')).toBe('rtl');
    expect(getTextDirection('ar-SA')).toBe('rtl');

    const nonRtlCodes: SupportedLanguage[] = ['en', 'es', 'fr', 'de', 'hi', 'te', 'zh', 'ja', 'pt'];
    for (const code of nonRtlCodes) {
      expect(getLanguageOption(code).dir).toBe('ltr');
      expect(getLanguageOption(code).isRTL).toBe(false);
      expect(getTextDirection(code)).toBe('ltr');
    }
  });

  it('validates BCP 47 tags with BCP47_LANGUAGE_TAG_REGEX', () => {
    expect(BCP47_LANGUAGE_TAG_REGEX.test('en')).toBe(true);
    expect(BCP47_LANGUAGE_TAG_REGEX.test('es-ES')).toBe(true);
    expect(BCP47_LANGUAGE_TAG_REGEX.test('zh-CN')).toBe(true);
    expect(BCP47_LANGUAGE_TAG_REGEX.test('pt-BR')).toBe(true);
    expect(BCP47_LANGUAGE_TAG_REGEX.test('ar-EG')).toBe(true);

    expect(BCP47_LANGUAGE_TAG_REGEX.test('')).toBe(false);
    expect(BCP47_LANGUAGE_TAG_REGEX.test('123')).toBe(false);
    expect(BCP47_LANGUAGE_TAG_REGEX.test('en_US')).toBe(false); // underscore is not standard BCP 47 hyphen
    expect(BCP47_LANGUAGE_TAG_REGEX.test('english-long-invalid')).toBe(false);
  });

  it('isSupportedLanguage validates supported codes with region tags and case-insensitivity', () => {
    expect(isSupportedLanguage('en')).toBe(true);
    expect(isSupportedLanguage('ES')).toBe(true);
    expect(isSupportedLanguage('es-MX')).toBe(true);
    expect(isSupportedLanguage('pt-BR')).toBe(true);
    expect(isSupportedLanguage('te-IN')).toBe(true);
    expect(isSupportedLanguage('hi-IN')).toBe(true);

    expect(isSupportedLanguage('ru')).toBe(false);
    expect(isSupportedLanguage('ko')).toBe(false);
    expect(isSupportedLanguage(123)).toBe(false);
    expect(isSupportedLanguage(null)).toBe(false);
  });

  it('preserves AI_SUPPORTED_LANGUAGES alias for seamless AI companion compatibility', () => {
    expect(AI_SUPPORTED_LANGUAGES).toBe(SUPPORTED_LANGUAGES);
    expect(AI_SUPPORTED_LANGUAGES).toHaveLength(10);
  });
});
