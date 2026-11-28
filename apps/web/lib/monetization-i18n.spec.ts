import { describe, it, expect } from 'vitest';
import { formatMonetaryAmount } from './monetization';
import { SUPPORTED_LANGUAGE_CODES } from '@platform/types';

describe('DEFECT-P4C-03: Locale-Aware Monetization Formatting', () => {
  it('formats cents correctly into USD across different language locales', () => {
    // English default
    const formattedEn = formatMonetaryAmount(2900, 'USD', 'en');
    expect(formattedEn).toContain('29');
    expect(formattedEn).toContain('$');

    // German: uses comma or German currency positioning, but preserves USD currency
    const formattedDe = formatMonetaryAmount(2900, 'USD', 'de');
    expect(formattedDe).toContain('29');
    expect(formattedDe).toMatch(/(\$|USD)/);

    // Arabic: preserves currency USD without throwing
    const formattedAr = formatMonetaryAmount(2900, 'USD', 'ar');
    expect(formattedAr).toBeTruthy();

    // Japanese: preserves currency USD
    const formattedJa = formatMonetaryAmount(2900, 'USD', 'ja');
    expect(formattedJa).toContain('29');
    expect(formattedJa).toMatch(/(\$|USD)/);
  });

  it('never derives or overwrites explicit currency based on user language', () => {
    // When currency is explicit USD, Spanish or French user should still see USD, not EUR
    const formattedEs = formatMonetaryAmount(10000, 'USD', 'es');
    expect(formattedEs).not.toContain('€');
    expect(formattedEs).not.toContain('EUR');
    expect(formattedEs).toMatch(/(\$|USD)/);

    const formattedFr = formatMonetaryAmount(10000, 'USD', 'fr');
    expect(formattedFr).not.toContain('€');
    expect(formattedFr).not.toContain('EUR');
    expect(formattedFr).toMatch(/(\$|USD)/);
  });

  it('handles zero, fractional amounts, and non-USD currencies safely across all 10 languages', () => {
    for (const lang of SUPPORTED_LANGUAGE_CODES) {
      const zero = formatMonetaryAmount(0, 'USD', lang);
      expect(zero).toBeTruthy();

      const nonUsd = formatMonetaryAmount(4999, 'EUR', lang);
      expect(nonUsd).toBeTruthy();
      expect(nonUsd).toMatch(/(€|EUR)/);
    }
  });
});
