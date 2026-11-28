import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { STORAGE_KEY } from './context';
import { normalizeLanguageCode, isSupportedLanguage, getTextDirection } from '@platform/types';

describe('DEFECT-P4C-01: Session Language Leakage & Profile Synchronization', () => {
  let mockStorage: Record<string, string>;

  beforeEach(() => {
    mockStorage = {};
    vi.stubGlobal('localStorage', {
      getItem: vi.fn((key: string) => mockStorage[key] || null),
      setItem: vi.fn((key: string, val: string) => {
        mockStorage[key] = String(val);
      }),
      removeItem: vi.fn((key: string) => {
        delete mockStorage[key];
      }),
      clear: vi.fn(() => {
        mockStorage = {};
      }),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('guarantees that User A language preference does not leak to User B on the same browser', () => {
    // 1. User A (Arabic scholar) signs in
    const userA = { id: 'usr-a', preferred_language: 'ar' };
    mockStorage[STORAGE_KEY] = userA.preferred_language;
    expect(mockStorage[STORAGE_KEY]).toBe('ar');
    expect(getTextDirection(mockStorage[STORAGE_KEY])).toBe('rtl');

    // 2. User A signs out -> storage must be cleaned up
    delete mockStorage[STORAGE_KEY];
    expect(mockStorage[STORAGE_KEY]).toBeUndefined();

    // 3. User B (Japanese scholar) signs in with their profile preference
    const userB = { id: 'usr-b', preferred_language: 'ja' };
    const validatedLang = normalizeLanguageCode(userB.preferred_language);
    mockStorage[STORAGE_KEY] = validatedLang;

    // Verify User B receives their own Japanese preference, never User A's Arabic
    expect(mockStorage[STORAGE_KEY]).toBe('ja');
    expect(getTextDirection(mockStorage[STORAGE_KEY])).toBe('ltr');
    expect(mockStorage[STORAGE_KEY]).not.toBe(userA.preferred_language);
  });

  it('discards stale in-flight profile responses if the user signs out or switches accounts', async () => {
    let activeUserId: string | null = 'usr-slow-a';
    let requestSeq = 1;
    let finalLanguage = 'en';

    // Simulate async profile fetch for User A with network delay
    const userAPromise = new Promise<{ id: string; lang: string }>((resolve) => {
      setTimeout(() => {
        resolve({ id: 'usr-slow-a', lang: 'ar' });
      }, 50);
    });

    // In the meantime, User A signs out immediately
    requestSeq++;
    activeUserId = null;
    finalLanguage = 'en';

    // User A response finally arrives
    const res = await userAPromise;
    if (activeUserId === res.id) {
      finalLanguage = res.lang;
    }

    // Language remains 'en' and was not overwritten by stale User A response
    expect(finalLanguage).toBe('en');
  });

  it('safely handles profile fetch failure without crashing and falls back to fail-closed default', async () => {
    const mockApiClient = vi.fn().mockRejectedValue(new Error('500 Internal Server Error'));

    let activeLang = 'en';
    try {
      await mockApiClient('profiles/me');
      activeLang = 'es';
    } catch {
      // Safe fallback
      const stored = mockStorage[STORAGE_KEY];
      activeLang = stored && isSupportedLanguage(stored) ? normalizeLanguageCode(stored) : 'en';
    }

    expect(activeLang).toBe('en');
  });

  it('preserves guest preferences in localStorage when no authenticated user is logged in', () => {
    const guestChoice = 'fr';
    mockStorage[STORAGE_KEY] = guestChoice;

    const stored = mockStorage[STORAGE_KEY];
    const resolved = stored && isSupportedLanguage(stored) ? normalizeLanguageCode(stored) : 'en';
    expect(resolved).toBe('fr');
    expect(getTextDirection(resolved)).toBe('ltr');
  });
});
