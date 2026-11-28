import { describe, it, expect } from 'vitest';
import {
  SUPPORTED_LANGUAGES,
  SUPPORTED_LANGUAGE_CODES,
  getTextDirection,
  getLanguageOption,
  type SupportedLanguage,
} from '@platform/types';
import { TRANSLATIONS, translateKey } from '../../lib/i18n/translations';

describe('Layout & UI Internationalization (Milestone P4.C)', () => {
  it('supplies full localized navigation items for Sidebar across all 10 languages', () => {
    const requiredNavKeys = [
      'nav.dashboard',
      'nav.explore',
      'nav.courses',
      'nav.communities',
      'nav.aiAssistant',
      'nav.creator',
      'nav.messages',
      'nav.bookmarks',
      'nav.signOut',
      'nav.ecosystems',
    ];

    for (const code of SUPPORTED_LANGUAGE_CODES) {
      for (const key of requiredNavKeys) {
        const text = translateKey(code, key);
        expect(text, `Key ${key} in ${code} must not equal raw key`).not.toBe(key);
        expect(text.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('supplies localized TopNavbar labels and placeholders across all 10 languages', () => {
    const requiredTopNavKeys = [
      'topNav.searchPlaceholder',
      'topNav.searchAriaLabel',
      'topNav.toggleMenu',
      'topNav.askAiTutor',
      'topNav.createInsight',
      'topNav.notifications',
      'topNav.profileAndSettings',
      'topNav.switchLanguage',
    ];

    for (const code of SUPPORTED_LANGUAGE_CODES) {
      for (const key of requiredTopNavKeys) {
        const text = translateKey(code, key);
        expect(text, `Key ${key} in ${code} must not equal raw key`).not.toBe(key);
        expect(text.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('correctly manages document-level direction for RTL (Arabic) vs LTR layouts', () => {
    // Arabic must enforce dir="rtl"
    const arOption = getLanguageOption('ar');
    expect(arOption.dir).toBe('rtl');
    expect(arOption.isRTL).toBe(true);
    expect(getTextDirection('ar')).toBe('rtl');

    // All 9 other languages must enforce dir="ltr"
    const nonRtlLanguages: SupportedLanguage[] = [
      'en',
      'es',
      'fr',
      'de',
      'hi',
      'te',
      'zh',
      'ja',
      'pt',
    ];

    for (const lang of nonRtlLanguages) {
      const opt = getLanguageOption(lang);
      expect(opt.dir).toBe('ltr');
      expect(opt.isRTL).toBe(false);
      expect(getTextDirection(lang)).toBe('ltr');
    }
  });

  it('provides all 10 language options with native labels and valid BCP 47 codes for the top navbar switcher', () => {
    expect(SUPPORTED_LANGUAGES).toHaveLength(10);

    const labels = SUPPORTED_LANGUAGES.map((l) => ({
      code: l.code,
      native: l.nativeLabel,
      bcp47: l.bcp47,
    }));

    expect(labels).toContainEqual({ code: 'en', native: 'English', bcp47: 'en-US' });
    expect(labels).toContainEqual({ code: 'es', native: 'Español', bcp47: 'es-ES' });
    expect(labels).toContainEqual({ code: 'fr', native: 'Français', bcp47: 'fr-FR' });
    expect(labels).toContainEqual({ code: 'de', native: 'Deutsch', bcp47: 'de-DE' });
    expect(labels).toContainEqual({ code: 'hi', native: 'हिन्दी', bcp47: 'hi-IN' });
    expect(labels).toContainEqual({ code: 'te', native: 'తెలుగు', bcp47: 'te-IN' });
    expect(labels).toContainEqual({ code: 'zh', native: '中文', bcp47: 'zh-CN' });
    expect(labels).toContainEqual({ code: 'ar', native: 'العربية', bcp47: 'ar-SA' });
    expect(labels).toContainEqual({ code: 'ja', native: '日本語', bcp47: 'ja-JP' });
    expect(labels).toContainEqual({ code: 'pt', native: 'Português', bcp47: 'pt-BR' });
  });
});
