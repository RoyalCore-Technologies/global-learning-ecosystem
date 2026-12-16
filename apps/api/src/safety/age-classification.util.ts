import type { AgeBracket } from '@platform/types';

/**
 * Conservative age calculation matching PostgreSQL public.calculate_conservative_age().
 * Evaluates age against the end of the birth month to prevent premature age elevation,
 * rejecting historic (< 1900) and future birth dates as null.
 */
export function calculateConservativeAge(birthYearMonth: string): number | null {
  if (!birthYearMonth || !/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(birthYearMonth)) {
    return null;
  }

  const [yearStr, monthStr] = birthYearMonth.split('-');
  const birthYear = parseInt(yearStr, 10);
  const birthMonth = parseInt(monthStr, 10);

  const now = new Date();
  const currentYear = now.getUTCFullYear();
  const currentMonth = now.getUTCMonth() + 1;
  const currentDay = now.getUTCDate();

  if (birthYear < 1900 || birthYear > currentYear) {
    return null;
  }

  if (birthYear === currentYear && currentMonth < birthMonth) {
    return null;
  }

  const daysInBirthMonth = new Date(Date.UTC(birthYear, birthMonth, 0)).getUTCDate();

  let age = currentYear - birthYear;
  if (
    currentMonth < birthMonth ||
    (currentMonth === birthMonth && currentDay < daysInBirthMonth)
  ) {
    age--;
  }

  return age < 0 ? null : age;
}

/**
 * Server-authoritative age bracket classification. Fails closed to UNKNOWN.
 */
export function classifyAgeBracket(birthYearMonth?: string | null): AgeBracket {
  if (!birthYearMonth) {
    return 'UNKNOWN';
  }

  const age = calculateConservativeAge(birthYearMonth);
  if (age === null) {
    return 'UNKNOWN';
  }

  if (age < 13) {
    return 'CHILD';
  }
  if (age < 18) {
    return 'TEEN';
  }
  return 'ADULT';
}
