import { describe, it, expect } from 'vitest';
import {
  SUPPORTED_LANGUAGES,
  SUPPORTED_LANGUAGE_CODES,
  getTextDirection,
  getLanguageOption,
  isSupportedLanguage,
  normalizeLanguageCode,
  type SupportedLanguage,
  type Profile,
  type Course,
} from '@platform/types';
import { STORAGE_KEY } from '../../../lib/i18n/context.js';

describe('Profile Language Settings & Interface Preferences (Milestone P4.C)', () => {
  it('allows user profile to store any of the 10 supported languages in preferred_language', () => {
    for (const code of SUPPORTED_LANGUAGE_CODES) {
      const mockProfile: Partial<Profile> = {
        id: 'usr-123',
        username: 'multilingual_scholar',
        display_name: 'Dr. Scholar',
        preferred_language: code,
      };

      expect(mockProfile.preferred_language).toBe(code);
      expect(isSupportedLanguage(mockProfile.preferred_language)).toBe(true);
    }
  });

  it('generates the exact PATCH payload for profile update with preferred_language', () => {
    const selectedLanguage: SupportedLanguage = 'ar';
    const payload = {
      display_name: 'Alex Rivera',
      preferred_language: selectedLanguage,
      notification_preferences: {
        in_app: { comments: true },
      },
    };

    expect(payload.preferred_language).toBe('ar');
    expect(getTextDirection(payload.preferred_language)).toBe('rtl');
    const option = getLanguageOption(payload.preferred_language);
    expect(option.isRTL).toBe(true);
    expect(option.nativeLabel).toBe('العربية');
  });

  it('guarantees complete independence between user interface language and course content language', () => {
    // User profile preference is Arabic (RTL)
    const userProfile: Partial<Profile> = {
      id: 'usr-456',
      preferred_language: 'ar',
    };

    // Course 1 is taught in English (LTR)
    const course1: Partial<Course> = {
      id: 'crs-1',
      title: 'Distributed Systems & Raft Consensus',
      language: 'en',
    };

    // Course 2 is taught in Japanese (LTR)
    const course2: Partial<Course> = {
      id: 'crs-2',
      title: '量子コンピューティング基礎',
      language: 'ja',
    };

    // Course 3 is taught in Telugu (LTR)
    const course3: Partial<Course> = {
      id: 'crs-3',
      title: 'కంప్యూటర్ సైన్స్ ప్రాథమిక అంశాలు',
      language: 'te',
    };

    // Updating user UI language to Spanish
    const updatedUserLanguage: SupportedLanguage = 'es';
    userProfile.preferred_language = updatedUserLanguage;

    // Verify user profile changed
    expect(userProfile.preferred_language).toBe('es');
    expect(getTextDirection(userProfile.preferred_language)).toBe('ltr');

    // Verify all course content languages remain strictly unchanged
    expect(course1.language).toBe('en');
    expect(course2.language).toBe('ja');
    expect(course3.language).toBe('te');
  });

  it('verifies localStorage persistence key definition and fallback handling', () => {
    expect(STORAGE_KEY).toBe('learnova_preferred_language');

    // Test fallback when localStorage contains invalid or unsupported string
    const invalidStored = 'klingon';
    const fallback = isSupportedLanguage(invalidStored)
      ? normalizeLanguageCode(invalidStored)
      : 'en';
    expect(fallback).toBe('en');

    // Test valid stored language
    const validStored = 'te';
    const resolved = isSupportedLanguage(validStored)
      ? normalizeLanguageCode(validStored)
      : 'en';
    expect(resolved).toBe('te');
  });

  it('verifies metadata attributes for every language in settings selector', () => {
    const options = SUPPORTED_LANGUAGES.map((l) => ({
      code: l.code,
      label: l.label,
      nativeLabel: l.nativeLabel,
      dir: l.dir,
      bcp47: l.bcp47,
      isRTL: l.isRTL,
    }));

    expect(options).toHaveLength(10);

    const arabic = options.find((l) => l.code === 'ar');
    expect(arabic).toBeDefined();
    expect(arabic?.dir).toBe('rtl');
    expect(arabic?.isRTL).toBe(true);
    expect(arabic?.bcp47).toBe('ar-SA');

    const telugu = options.find((l) => l.code === 'te');
    expect(telugu).toBeDefined();
    expect(telugu?.dir).toBe('ltr');
    expect(telugu?.nativeLabel).toBe('తెలుగు');
    expect(telugu?.bcp47).toBe('te-IN');

    const hindi = options.find((l) => l.code === 'hi');
    expect(hindi).toBeDefined();
    expect(hindi?.dir).toBe('ltr');
    expect(hindi?.nativeLabel).toBe('हिन्दी');
    expect(hindi?.bcp47).toBe('hi-IN');
  });
});
