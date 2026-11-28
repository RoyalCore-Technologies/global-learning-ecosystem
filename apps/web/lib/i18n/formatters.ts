import type { SupportedLanguage } from '@platform/types';
import { getLanguageOption } from '@platform/types';

/**
 * Returns canonical BCP 47 language tag for a given supported language.
 */
export function getBcp47Locale(language?: SupportedLanguage | string): string {
  return getLanguageOption(language as SupportedLanguage).bcp47;
}

/**
 * Formats a Date instance or timestamp into a locale-aware date string.
 */
export function formatDate(
  date: Date | string | number,
  language: SupportedLanguage = 'en',
  options?: Intl.DateTimeFormatOptions
): string {
  const d = date instanceof Date ? date : new Date(date);
  if (isNaN(d.getTime())) return '';
  const locale = getBcp47Locale(language);

  const defaultOptions: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    ...options,
  };

  try {
    return new Intl.DateTimeFormat(locale, defaultOptions).format(d);
  } catch {
    return new Intl.DateTimeFormat('en-US', defaultOptions).format(d);
  }
}

/**
 * Formats a Date instance or timestamp into a locale-aware time string.
 */
export function formatTime(
  date: Date | string | number,
  language: SupportedLanguage = 'en',
  options?: Intl.DateTimeFormatOptions
): string {
  const d = date instanceof Date ? date : new Date(date);
  if (isNaN(d.getTime())) return '';
  const locale = getBcp47Locale(language);

  const defaultOptions: Intl.DateTimeFormatOptions = {
    hour: 'numeric',
    minute: '2-digit',
    ...options,
  };

  try {
    return new Intl.DateTimeFormat(locale, defaultOptions).format(d);
  } catch {
    return new Intl.DateTimeFormat('en-US', defaultOptions).format(d);
  }
}

/**
 * Formats a number with locale-specific grouping and decimal separators.
 */
export function formatNumber(
  value: number,
  language: SupportedLanguage = 'en',
  options?: Intl.NumberFormatOptions
): string {
  if (typeof value !== 'number' || isNaN(value)) return '0';
  const locale = getBcp47Locale(language);

  try {
    return new Intl.NumberFormat(locale, options).format(value);
  } catch {
    return new Intl.NumberFormat('en-US', options).format(value);
  }
}

/**
 * Formats a currency value with appropriate currency symbol and formatting.
 */
export function formatCurrency(
  amount: number,
  currency: string = 'USD',
  language: SupportedLanguage = 'en',
  options?: Intl.NumberFormatOptions
): string {
  if (typeof amount !== 'number' || isNaN(amount)) return '$0.00';
  const locale = getBcp47Locale(language);

  const defaultOptions: Intl.NumberFormatOptions = {
    style: 'currency',
    currency,
    ...options,
  };

  try {
    return new Intl.NumberFormat(locale, defaultOptions).format(amount);
  } catch {
    return new Intl.NumberFormat('en-US', defaultOptions).format(amount);
  }
}

/**
 * Formats a relative time (e.g. "3 days ago", "in 2 hours").
 */
export function formatRelativeTime(
  value: number,
  unit: Intl.RelativeTimeFormatUnit,
  language: SupportedLanguage = 'en',
  options?: Intl.RelativeTimeFormatOptions
): string {
  const locale = getBcp47Locale(language);
  const defaultOptions: Intl.RelativeTimeFormatOptions = {
    numeric: 'auto',
    ...options,
  };

  try {
    return new Intl.RelativeTimeFormat(locale, defaultOptions).format(value, unit);
  } catch {
    return new Intl.RelativeTimeFormat('en-US', defaultOptions).format(value, unit);
  }
}
