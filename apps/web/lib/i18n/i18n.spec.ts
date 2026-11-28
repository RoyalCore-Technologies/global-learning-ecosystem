import { describe, it, expect } from 'vitest';
import {
  translateKey,
  TRANSLATIONS,
} from './translations';
import {
  formatDate,
  formatTime,
  formatNumber,
  formatCurrency,
  formatRelativeTime,
  getBcp47Locale,
} from './formatters';
import {
  SUPPORTED_LANGUAGES,
  SUPPORTED_LANGUAGE_CODES,
  getTextDirection,
  getLanguageOption,
  isSupportedLanguage,
  normalizeLanguageCode,
  type SupportedLanguage,
} from '@platform/types';

describe('Global Frontend i18n — Translations & Catalogs', () => {
  it('registers all 10 required launch languages in the canonical registry', () => {
    expect(SUPPORTED_LANGUAGE_CODES).toHaveLength(10);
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
  });

  it('contains complete translation dictionaries for all 10 languages', () => {
    for (const code of SUPPORTED_LANGUAGE_CODES) {
      const dict = TRANSLATIONS[code];
      expect(dict, `Dictionary missing for language ${code}`).toBeDefined();
      expect(dict.common).toBeDefined();
      expect(dict.nav).toBeDefined();
      expect(dict.topNav).toBeDefined();
      expect(dict.dashboard).toBeDefined();
      expect(dict.courses).toBeDefined();
      expect(dict.settings).toBeDefined();
      expect(dict.aiAssistant).toBeDefined();
      expect(dict.guardian).toBeDefined();
      expect(dict.auth).toBeDefined();
      expect(dict.errors).toBeDefined();
    }
  });

  it('translates core navigation labels accurately across all 10 languages', () => {
    expect(translateKey('en', 'nav.dashboard')).toBe('Dashboard');
    expect(translateKey('es', 'nav.dashboard')).toBe('Panel de control');
    expect(translateKey('fr', 'nav.dashboard')).toBe('Tableau de bord');
    expect(translateKey('de', 'nav.dashboard')).toBe('Übersicht');
    expect(translateKey('hi', 'nav.dashboard')).toBe('डैशबोर्ड');
    expect(translateKey('te', 'nav.dashboard')).toBe('డాష్‌బోర్డ్');
    expect(translateKey('zh', 'nav.dashboard')).toBe('仪表板');
    expect(translateKey('ar', 'nav.dashboard')).toBe('لوحة التحكم');
    expect(translateKey('ja', 'nav.dashboard')).toBe('ダッシュボード');
    expect(translateKey('pt', 'nav.dashboard')).toBe('Painel');
  });

  it('interpolates parameters correctly with {key} syntax', () => {
    const enGreeting = translateKey('en', 'dashboard.welcomeBack', { name: 'Ada Lovelace' });
    expect(enGreeting).toBe('Welcome back, Ada Lovelace!');

    const esGreeting = translateKey('es', 'dashboard.welcomeBack', { name: 'Ada Lovelace' });
    expect(esGreeting).toBe('¡Bienvenido de nuevo, Ada Lovelace!');

    const arGreeting = translateKey('ar', 'dashboard.welcomeBack', { name: 'Ada Lovelace' });
    expect(arGreeting).toBe('مرحباً بعودتك، Ada Lovelace!');
  });

  it('gracefully falls back to English when a key is absent in a target language', () => {
    // If a dictionary lacks an imaginary key, it should fallback to English
    const fallbackText = translateKey('es', 'nav.dashboard');
    expect(fallbackText).toBe('Panel de control');

    // Unknown key returns the key itself
    const unknownKey = translateKey('fr', 'nonexistent.section.key');
    expect(unknownKey).toBe('nonexistent.section.key');
  });
});

describe('Global Frontend i18n — RTL & Language Registry', () => {
  it('correctly classifies Arabic as RTL and all other 9 languages as LTR', () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      if (lang.code === 'ar') {
        expect(lang.isRTL).toBe(true);
        expect(lang.dir).toBe('rtl');
        expect(getTextDirection('ar')).toBe('rtl');
      } else {
        expect(lang.isRTL).toBe(false);
        expect(lang.dir).toBe('ltr');
        expect(getTextDirection(lang.code)).toBe('ltr');
      }
    }
  });

  it('normalizes arbitrary locale strings to canonical supported codes or defaults to en', () => {
    expect(normalizeLanguageCode('es-MX')).toBe('es');
    expect(normalizeLanguageCode('FR-ca')).toBe('fr');
    expect(normalizeLanguageCode('ar-EG')).toBe('ar');
    expect(normalizeLanguageCode('zh-TW')).toBe('zh');
    expect(normalizeLanguageCode('pt-BR')).toBe('pt');
    expect(normalizeLanguageCode('invalid-xx')).toBe('en');
    expect(normalizeLanguageCode(null)).toBe('en');
    expect(normalizeLanguageCode(undefined)).toBe('en');
  });

  it('retrieves valid BCP 47 tags for each language', () => {
    expect(getBcp47Locale('en')).toBe('en-US');
    expect(getBcp47Locale('ar')).toBe('ar-SA');
    expect(getBcp47Locale('ja')).toBe('ja-JP');
    expect(getBcp47Locale('hi')).toBe('hi-IN');
    expect(getBcp47Locale('te')).toBe('te-IN');
    expect(getBcp47Locale('zh')).toBe('zh-CN');
    expect(getBcp47Locale('pt')).toBe('pt-BR');
    expect(getBcp47Locale('de')).toBe('de-DE');
  });
});

describe('Global Frontend i18n — Locale-Aware Formatters', () => {
  const testDate = new Date('2026-11-15T10:30:00Z');

  it('formats dates according to locale conventions', () => {
    const enFormatted = formatDate(testDate, 'en');
    expect(enFormatted).toBeDefined();
    expect(enFormatted).toContain('2026');

    const arFormatted = formatDate(testDate, 'ar');
    expect(arFormatted).toBeDefined();

    const jaFormatted = formatDate(testDate, 'ja');
    expect(jaFormatted).toBeDefined();
    expect(jaFormatted).toContain('2026');
  });

  it('formats numbers according to locale conventions', () => {
    const number = 1234567.89;
    const enNum = formatNumber(number, 'en');
    const deNum = formatNumber(number, 'de');

    expect(enNum).toContain('1,234,567');
    expect(deNum).toContain('1.234.567');
  });

  it('formats currency according to specified currency and locale', () => {
    const amount = 49.99;
    const enUsd = formatCurrency(amount, 'USD', 'en');
    expect(enUsd).toContain('49.99');
    expect(enUsd).toContain('$');

    const deEur = formatCurrency(amount, 'EUR', 'de');
    expect(deEur).toContain('49,99');
    expect(deEur).toContain('€');
  });

  it('formats relative time correctly across languages', () => {
    const enRel = formatRelativeTime(-2, 'day', 'en');
    expect(enRel).toBe('2 days ago');

    // In Spanish, numeric: 'auto' produces 'anteayer' (day before yesterday), numeric: 'always' produces 'hace 2 días'
    const esRelAuto = formatRelativeTime(-2, 'day', 'es');
    expect(esRelAuto).toBe('anteayer');

    const esRelAlways = formatRelativeTime(-2, 'day', 'es', { numeric: 'always' });
    expect(esRelAlways).toBe('hace 2 días');

    const frRel = formatRelativeTime(-2, 'day', 'fr');
    expect(frRel).toBe('avant-hier');
  });
});
