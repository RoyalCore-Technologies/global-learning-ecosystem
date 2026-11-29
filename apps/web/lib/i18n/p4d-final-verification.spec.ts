import { describe, it, expect } from 'vitest';
import {
  SUPPORTED_LANGUAGES,
  SUPPORTED_LANGUAGE_CODES,
  DEFAULT_LANGUAGE,
  normalizeLanguageCode,
  getLanguageOption,
  getTextDirection,
  type SupportedLanguage,
} from '@platform/types';
import {
  TRANSLATIONS,
  translateKey,
  formatNumber,
  formatDate,
  formatTime,
  formatRelativeTime,
  getBcp47Locale,
} from './index';
import { formatMonetaryAmount } from '../monetization';

describe('Milestone P4.D: Final Multilingual & Regional Verification Suite', () => {
  describe('1. Ten-Language Registry & Completeness Verification', () => {
    it('verifies all 10 canonical launch languages are registered with valid BCP 47 metadata', () => {
      expect(SUPPORTED_LANGUAGE_CODES).toHaveLength(10);
      expect(SUPPORTED_LANGUAGES).toHaveLength(10);

      const expectedLanguages: Record<SupportedLanguage, { dir: string; isRTL: boolean; bcp47: string }> = {
        en: { dir: 'ltr', isRTL: false, bcp47: 'en-US' },
        es: { dir: 'ltr', isRTL: false, bcp47: 'es-ES' },
        fr: { dir: 'ltr', isRTL: false, bcp47: 'fr-FR' },
        de: { dir: 'ltr', isRTL: false, bcp47: 'de-DE' },
        hi: { dir: 'ltr', isRTL: false, bcp47: 'hi-IN' },
        te: { dir: 'ltr', isRTL: false, bcp47: 'te-IN' },
        zh: { dir: 'ltr', isRTL: false, bcp47: 'zh-CN' },
        ar: { dir: 'rtl', isRTL: true, bcp47: 'ar-SA' },
        ja: { dir: 'ltr', isRTL: false, bcp47: 'ja-JP' },
        pt: { dir: 'ltr', isRTL: false, bcp47: 'pt-BR' },
      };

      for (const [code, meta] of Object.entries(expectedLanguages)) {
        const option = getLanguageOption(code);
        expect(option.code).toBe(code);
        expect(option.dir).toBe(meta.dir);
        expect(option.isRTL).toBe(meta.isRTL);
        expect(option.bcp47).toBe(meta.bcp47);
        expect(option.nativeLabel.length).toBeGreaterThan(0);
        expect(option.label.length).toBeGreaterThan(0);
      }
    });

    it('verifies dynamic string interpolation across all 10 languages', () => {
      for (const lang of SUPPORTED_LANGUAGE_CODES) {
        const greeting = translateKey(lang, 'dashboard.welcomeBack', { name: 'Hypatia' });
        expect(greeting).toContain('Hypatia');
        expect(greeting).not.toContain('{name}');
      }
    });

    it('gracefully handles missing keys and unknown languages without throwing exceptions', () => {
      // Non-existent key falls back to key itself
      const missingKey = translateKey('en', 'nonexistent.section.key');
      expect(missingKey).toBe('nonexistent.section.key');

      // Unknown language falls back to English dictionary
      const fallbackLang = translateKey('xx' as unknown as Parameters<typeof translateKey>[0], 'common.save');
      expect(fallbackLang).toBe(TRANSLATIONS.en.common.save);
    });

    it('safely normalizes language tags including uppercase, regional subtags, and invalid inputs', () => {
      expect(normalizeLanguageCode('ES-MX')).toBe('es');
      expect(normalizeLanguageCode('pt-br')).toBe('pt');
      expect(normalizeLanguageCode('ZH_CN')).toBe('zh');
      expect(normalizeLanguageCode('   HI   ')).toBe('hi');
      expect(normalizeLanguageCode('te-IN')).toBe('te');
      expect(normalizeLanguageCode('ar-EG')).toBe('ar');
      expect(normalizeLanguageCode('invalid-tag')).toBe(DEFAULT_LANGUAGE);
      expect(normalizeLanguageCode(null)).toBe(DEFAULT_LANGUAGE);
      expect(normalizeLanguageCode(undefined)).toBe(DEFAULT_LANGUAGE);
      expect(normalizeLanguageCode('')).toBe(DEFAULT_LANGUAGE);
    });
  });

  describe('2. Language & Course Content Independence', () => {
    it('verifies course content languages operate independently from interface language', () => {
      // Interface language: Arabic ('ar')
      const uiLang: SupportedLanguage = 'ar';
      expect(getTextDirection(uiLang)).toBe('rtl');

      // Course published in Telugu ('te')
      const courseContentLang: SupportedLanguage = 'te';
      expect(getTextDirection(courseContentLang)).toBe('ltr');
      expect(getBcp47Locale(courseContentLang)).toBe('te-IN');

      // The platform provides distinct notices in every language affirming independence
      for (const lang of SUPPORTED_LANGUAGE_CODES) {
        const notice = TRANSLATIONS[lang].courses.independentLanguageNotice;
        expect(notice.length).toBeGreaterThan(10);

        const settingsNote = TRANSLATIONS[lang].settings.courseLanguageNote;
        expect(settingsNote.length).toBeGreaterThan(10);
      }
    });
  });

  describe('3. Regional & Internationalized Formatting', () => {
    it('formats currency correctly across all 10 language locales without currency mutation', () => {
      for (const lang of SUPPORTED_LANGUAGE_CODES) {
        // Standard $29 tier
        const formatted = formatMonetaryAmount(2900, 'USD', lang);
        expect(formatted).toBeTruthy();
        // Arabic locale uses Eastern Arabic numerals (٢٩), others use Western digits (29)
        if (lang === 'ar') {
          expect(formatted).toMatch(/(29|٢٩)/);
        } else {
          expect(formatted).toContain('29');
        }
        expect(formatted).not.toContain('EUR');
        expect(formatted).not.toContain('INR');

        // Zero amount
        const zero = formatMonetaryAmount(0, 'USD', lang);
        expect(zero).toBeTruthy();

        // High volume amount: $125,000.50
        const large = formatMonetaryAmount(12500050, 'USD', lang);
        expect(large).toBeTruthy();
      }
    });

    it('formats localized decimal numbers according to BCP 47 locale conventions', () => {
      const num = 1234567.89;

      // English US: uses comma for thousands, period for decimals
      const enFormatted = formatNumber(num, 'en', { minimumFractionDigits: 2 });
      expect(enFormatted).toBe('1,234,567.89');

      // German DE: uses period for thousands, comma for decimals
      const deFormatted = formatNumber(num, 'de', { minimumFractionDigits: 2 });
      expect(deFormatted).toContain('1.234.567,89');

      // French FR: uses narrow non-breaking space (\u202f) for thousands, comma for decimals
      const frFormatted = formatNumber(num, 'fr', { minimumFractionDigits: 2 });
      expect(frFormatted).toMatch(/1[\s\u202f]234[\s\u202f]567,89/);
    });

    it('formats localized dates and timestamps safely across all 10 locales', () => {
      const timestamp = new Date('2026-11-15T12:00:00Z');

      for (const lang of SUPPORTED_LANGUAGE_CODES) {
        const dateStr = formatDate(timestamp, lang, { year: 'numeric', month: 'short', day: 'numeric' });
        expect(dateStr.length).toBeGreaterThan(0);

        const timeStr = formatTime(timestamp, lang);
        expect(timeStr.length).toBeGreaterThan(0);
      }
    });

    it('formats relative time safely across all 10 locales', () => {
      for (const lang of SUPPORTED_LANGUAGE_CODES) {
        const yesterday = formatRelativeTime(-1, 'day', lang);
        expect(yesterday.length).toBeGreaterThan(0);

        const twoHoursAgo = formatRelativeTime(-2, 'hour', lang);
        expect(twoHoursAgo.length).toBeGreaterThan(0);
      }
    });
  });

  describe('4. Bidirectional Layout Rules & Accessibility', () => {
    it('verifies strict RTL designation for Arabic and LTR for all 9 other languages', () => {
      expect(getTextDirection('ar')).toBe('rtl');

      const ltrLanguages: SupportedLanguage[] = ['en', 'es', 'fr', 'de', 'hi', 'te', 'zh', 'ja', 'pt'];
      for (const lang of ltrLanguages) {
        expect(getTextDirection(lang)).toBe('ltr');
      }
    });

    it('confirms critical accessibility strings exist across all 10 catalogs', () => {
      for (const lang of SUPPORTED_LANGUAGE_CODES) {
        const dict = TRANSLATIONS[lang];
        expect(dict.topNav.searchAriaLabel.length).toBeGreaterThan(0);
        expect(dict.topNav.toggleMenu.length).toBeGreaterThan(0);
        expect(dict.topNav.switchLanguage.length).toBeGreaterThan(0);
        expect(dict.common.close.length).toBeGreaterThan(0);
        expect(dict.common.loading.length).toBeGreaterThan(0);
      }
    });
  });
});
