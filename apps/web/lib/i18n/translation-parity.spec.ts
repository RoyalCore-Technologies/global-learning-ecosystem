import { describe, it, expect } from 'vitest';
import { SUPPORTED_LANGUAGE_CODES } from '@platform/types';
import { TRANSLATIONS } from './translations';
import { en } from './translations/en';

describe('Translation Catalogs Parity and Quality', () => {
  it('covers all 10 registered supported languages', () => {
    expect(SUPPORTED_LANGUAGE_CODES).toHaveLength(10);
    SUPPORTED_LANGUAGE_CODES.forEach((lang) => {
      expect(TRANSLATIONS[lang]).toBeDefined();
    });
  });

  it('ensures every language has complete key parity with the canonical dictionary', () => {
    function getKeys(obj: Record<string, unknown>, prefix = ''): string[] {
      let keys: string[] = [];
      for (const [k, v] of Object.entries(obj)) {
        const fullKey = prefix ? `${prefix}.${k}` : k;
        if (typeof v === 'object' && v !== null) {
          keys = keys.concat(getKeys(v as Record<string, unknown>, fullKey));
        } else {
          keys.push(fullKey);
        }
      }
      return keys;
    }

    const canonicalKeys = getKeys(en).sort();

    SUPPORTED_LANGUAGE_CODES.forEach((lang) => {
      const dict = TRANSLATIONS[lang];
      const langKeys = getKeys(dict).sort();

      const missingKeys = canonicalKeys.filter((k) => !langKeys.includes(k));
      expect(
        missingKeys,
        `Language "${lang}" is missing keys: ${missingKeys.join(', ')}`
      ).toEqual([]);

      // Ensure no empty strings
      canonicalKeys.forEach((key) => {
        const parts = key.split('.');
        let val: unknown = dict;
        for (const p of parts) {
          val = (val as Record<string, unknown>)[p];
        }
        expect(
          typeof val === 'string' && val.trim().length > 0,
          `Key "${key}" in language "${lang}" is empty`
        ).toBe(true);
      });
    });
  });

  it('validates critical new sections (creator, pricing, auth, guardian, dashboard) exist and are translated', () => {
    SUPPORTED_LANGUAGE_CODES.forEach((lang) => {
      const dict = TRANSLATIONS[lang];
      expect(dict.creator.studioTitle).toBeTruthy();
      expect(dict.creator.totalRevenue).toBeTruthy();
      expect(dict.pricing.pageTitle).toBeTruthy();
      expect(dict.pricing.perMonth).toBeTruthy();
      expect(dict.pricing.proceedToPayment).toBeTruthy();
      expect(dict.auth.signInHeading).toBeTruthy();
      expect(dict.auth.fullName).toBeTruthy();
      expect(dict.guardian.inviteLearner).toBeTruthy();
      expect(dict.dashboard.aiTutorPrompt).toBeTruthy();
    });
  });
});
