import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  SUPPORTED_LANGUAGES,
  SUPPORTED_LANGUAGE_CODES,
  getLocaleRegistrySummary,
  type SupportedLanguage,
} from '@platform/types';
import {
  loadLocaleDictionary,
  translateKey,
  translatePlural,
  translateApiError,
  TRANSLATIONS,
} from './translations';
import {
  formatDateTime,
  formatPercentage,
  formatCurrency,
  selectPluralCategory,
} from './formatters';
import { formatMonetaryAmount } from '../monetization';

describe('P4 Comprehensive i18n, RTL, CLDR Plural & Safeguarding Localization', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it('registers 10 canonical locales and honestly marks non-English locales provisional', () => {
    const summary = getLocaleRegistrySummary();
    expect(summary).toHaveLength(10);

    const english = summary.find((s) => s.code === 'en');
    expect(english?.completeness).toBe('complete');
    expect(english?.humanReviewStatus).toBe('canonical');
    expect(english?.dir).toBe('ltr');

    for (const item of summary.filter((s) => s.code !== 'en')) {
      expect(item.completeness).toBe('provisional');
      expect(item.humanReviewStatus).toBe('provisional-needs-human-review');
      expect(item.fallbackLocale).toBe('en');
    }

    const arabic = SUPPORTED_LANGUAGES.find((l) => l.code === 'ar');
    expect(arabic?.dir).toBe('rtl');
    expect(arabic?.isRTL).toBe(true);
    expect(SUPPORTED_LANGUAGES.filter((l) => l.dir === 'rtl')).toHaveLength(1);
  });

  it('dynamically loads every supported locale dictionary chunk', async () => {
    for (const code of SUPPORTED_LANGUAGE_CODES) {
      const dict = await loadLocaleDictionary(code);
      expect(dict).toBe(TRANSLATIONS[code]);
      expect(dict.topNav.switchLanguage.trim().length).toBeGreaterThan(0);
      expect(dict.shell.safetyAndPrivacy.trim().length).toBeGreaterThan(0);
    }
  });

  it('resolves CLDR plural categories accurately across Arabic, English, Hindi, and Japanese', () => {
    expect(selectPluralCategory(0, 'ar')).toBe('zero');
    expect(selectPluralCategory(1, 'ar')).toBe('one');
    expect(selectPluralCategory(2, 'ar')).toBe('two');
    expect(selectPluralCategory(5, 'ar')).toBe('few');
    expect(selectPluralCategory(15, 'ar')).toBe('many');
    expect(selectPluralCategory(100, 'ar')).toBe('other');

    expect(translatePlural('en', 'plurals.unreadCount', 1)).toBe('1 unread alert');
    expect(translatePlural('en', 'plurals.unreadCount', 4)).toBe('4 unread alerts');

    expect(translatePlural('ar', 'plurals.unreadCount', 0)).toContain('لا');
    expect(translatePlural('ar', 'plurals.unreadCount', 2)).toContain('إشعاران');
    expect(translatePlural('ar', 'plurals.unreadCount', 5)).toContain('5');

    expect(translatePlural('ja', 'plurals.lessonsCount', 3)).toContain('3');
    expect(translatePlural('hi', 'plurals.reportsCount', 2)).toContain('2');
  });

  it('translates P2 monetization & P3 safety API error codes cleanly across locales', () => {
    const codes = [
      'AGE_UNKNOWN',
      'MINOR_RESTRICTED',
      'GUARDIAN_CONSENT_REQUIRED',
      'USER_BLOCKED',
      'TARGET_UNAVAILABLE',
      'PRIVATE_PROFILE',
      'MONETIZATION_LOCKED_FOR_MINORS',
      'GUARDIAN_CANNOT_ENABLE_PAYOUTS',
      'RATE_LIMIT_EXCEEDED',
      'ACCOUNT_BANNED',
      'ACCOUNT_TOMBSTONED',
    ];

    for (const locale of ['en', 'ar', 'es', 'hi', 'te', 'ja'] as SupportedLanguage[]) {
      for (const code of codes) {
        const msg = translateApiError(locale, code);
        expect(msg.trim().length).toBeGreaterThan(5);
        expect(msg).not.toBe(code);
      }
    }

    expect(translateApiError('ar', 'SOME_UNMAPPED_BACKEND_CODE')).toBe(
      TRANSLATIONS.ar.apiErrors.UNKNOWN_ERROR
    );
  });

  it('preserves minor-unit currency values and explicit ISO codes alongside dateTime and percent formats', () => {
    const usdEn = formatMonetaryAmount(2900, 'USD', 'en');
    const usdDe = formatMonetaryAmount(2900, 'USD', 'de');
    const jpyJa = formatCurrency(5000, 'JPY', 'ja');

    expect(usdEn).toContain('29');
    expect(usdDe).toContain('29');
    expect(jpyJa).toMatch(/5[,.]?000/);

    const pctEn = formatPercentage(0.855, 'en');
    expect(pctEn).toContain('85.5');

    const dtEn = formatDateTime('2026-06-15T14:30:00Z', 'en', { timeZone: 'UTC' });
    expect(dtEn).toContain('2026');
  });

  it('warns once in development mode for missing keys and falls back cleanly', () => {
    vi.stubEnv('NODE_ENV', 'development');
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const missing = translateKey('en', 'nonexistent.p4.section.key');
    const missingAgain = translateKey('en', 'nonexistent.p4.section.key');

    expect(missing).toBe('nonexistent.p4.section.key');
    expect(missingAgain).toBe('nonexistent.p4.section.key');
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy.mock.calls[0][0]).toContain('nonexistent.p4.section.key');
  });

  it('maintains non-empty P2 creator/pricing and P3 safety/guardian localized copy across all 10 locales', () => {
    for (const code of SUPPORTED_LANGUAGE_CODES) {
      const dict = TRANSLATIONS[code];
      expect(dict.safety.title.trim().length).toBeGreaterThan(0);
      expect(dict.safety.guardianBoundaryDesc.trim().length).toBeGreaterThan(0);
      expect(dict.guardian.directMessagingRestricted.trim().length).toBeGreaterThan(0);
      expect(dict.moderation.childSafetyLabel.trim().length).toBeGreaterThan(0);
      expect(dict.creator.studioTitle.trim().length).toBeGreaterThan(0);
      expect(dict.pricing.selectTier.trim().length).toBeGreaterThan(0);
      expect(dict.apiErrors.MONETIZATION_LOCKED_FOR_MINORS.trim().length).toBeGreaterThan(0);
      expect(dict.apiErrors.GUARDIAN_CANNOT_ENABLE_PAYOUTS.trim().length).toBeGreaterThan(0);
    }
  });

  it('handles missing interpolation placeholders safely and falls back to English cleanly', async () => {
    const missingParam = translateKey('en', 'dashboard.welcomeBack');
    expect(missingParam).toBe('Welcome back, {name}!');

    const fallbackLoaded = await loadLocaleDictionary('en');
    expect(fallbackLoaded).toBe(TRANSLATIONS.en);

    // Invalid runtime locale fallback returns English catalog safely
    const invalidLoaded = await loadLocaleDictionary('xx' as SupportedLanguage);
    expect(invalidLoaded).toBe(TRANSLATIONS.en);
  });

  it('maintains complete recursive key and placeholder parity across all 10 dictionaries (P4.2)', async () => {
    const collectLeafEntries = (obj: unknown, prefix = ''): Array<{ path: string; value: string }> => {
      if (typeof obj === 'string') return [{ path: prefix, value: obj }];
      if (typeof obj !== 'object' || obj === null) return [];
      return Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) =>
        collectLeafEntries(v, prefix ? `${prefix}.${k}` : k)
      );
    };

    const extractPlaceholders = (s: string): string[] =>
      Array.from(new Set(s.match(/\{[a-zA-Z0-9_]+\}/g) ?? [])).sort();

    const enLeaves = collectLeafEntries(await loadLocaleDictionary('en'));
    expect(enLeaves.length).toBeGreaterThan(500);

    for (const code of SUPPORTED_LANGUAGE_CODES) {
      const dict = await loadLocaleDictionary(code);
      const localeLeaves = collectLeafEntries(dict);
      const localeMap = new Map(localeLeaves.map((e) => [e.path, e.value]));

      for (const { path, value: enVal } of enLeaves) {
        const locVal = localeMap.get(path);
        expect(locVal, `Missing key ${path} in ${code}`).toBeDefined();
        expect(locVal!.trim().length, `Empty value for ${path} in ${code}`).toBeGreaterThan(0);

        const isArabicSingular =
          code === 'ar' && path.startsWith('plurals.') && path.endsWith('.one');
        if (!isArabicSingular) {
          expect(extractPlaceholders(locVal!), `Placeholder mismatch at ${path} in ${code}`).toEqual(
            extractPlaceholders(enVal)
          );
        }
      }

      // Spot-check P4.2 secondary routes & UI controls across all 10 locales
      expect(dict.nav.personalSpace.trim().length).toBeGreaterThan(0);
      expect(dict.common.retryRequest.trim().length).toBeGreaterThan(0);
      expect(dict.safety.loadErrorTitle.trim().length).toBeGreaterThan(0);
      expect(dict.courses.allLevels.trim().length).toBeGreaterThan(0);
      expect(dict.courses.allTiers.trim().length).toBeGreaterThan(0);
      expect(dict.bookmarks.title.trim().length).toBeGreaterThan(0);
      expect(dict.checkout.successTitle.trim().length).toBeGreaterThan(0);
      expect(dict.postDetail.loadingPost.trim().length).toBeGreaterThan(0);
      expect(dict.profileDetail.loadingProfile.trim().length).toBeGreaterThan(0);
      expect(dict.guardian.redeemTitle.trim().length).toBeGreaterThan(0);
      expect(dict.auth.forgotHeading.trim().length).toBeGreaterThan(0);
    }
  });
});
