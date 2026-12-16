'use client';

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from 'react';
import type {
  SupportedLanguage,
  TextDirection,
  LanguageOption,
  Profile,
} from '@platform/types';
import {
  DEFAULT_LANGUAGE,
  isSupportedLanguage,
  normalizeLanguageCode,
  getTextDirection,
  getLanguageOption,
} from '@platform/types';
import {
  translateKey,
  translatePlural,
  translateApiError,
  loadLocaleDictionary,
} from './translations';
import {
  formatDate as fmtDate,
  formatTime as fmtTime,
  formatDateTime as fmtDateTime,
  formatNumber as fmtNumber,
  formatCurrency as fmtCurrency,
  formatPercentage as fmtPercentage,
  formatRelativeTime as fmtRelativeTime,
} from './formatters';
import { apiClient } from '../api-client';
import { getSupabaseBrowserClient, isSupabaseBrowserConfigured } from '../supabase/client';

export const STORAGE_KEY = 'learnova_preferred_language';

function readStoredLanguageSafely(): SupportedLanguage | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored && isSupportedLanguage(stored)) {
      return normalizeLanguageCode(stored);
    }
  } catch {
    // Ignore restricted/disabled browser storage
  }
  return null;
}

export interface I18nContextValue {
  language: SupportedLanguage;
  dir: TextDirection;
  isRTL: boolean;
  languageOption: LanguageOption;
  setLanguage: (lang: SupportedLanguage, persistToServer?: boolean) => Promise<void>;
  t: (key: string, params?: Record<string, string | number>) => string;
  tp: (key: string, count: number, params?: Record<string, string | number>) => string;
  translateError: (errorCode?: string | null, fallbackMessage?: string | null) => string;
  formatDate: (date: Date | string | number, options?: Intl.DateTimeFormatOptions) => string;
  formatTime: (date: Date | string | number, options?: Intl.DateTimeFormatOptions) => string;
  formatDateTime: (date: Date | string | number, options?: Intl.DateTimeFormatOptions) => string;
  formatNumber: (value: number, options?: Intl.NumberFormatOptions) => string;
  formatCurrency: (amount: number, currency?: string, options?: Intl.NumberFormatOptions) => string;
  formatPercentage: (ratio: number, options?: Intl.NumberFormatOptions) => string;
  formatRelativeTime: (value: number, unit: Intl.RelativeTimeFormatUnit, options?: Intl.RelativeTimeFormatOptions) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export interface I18nProviderProps {
  children: React.ReactNode;
  initialLanguage?: SupportedLanguage;
}

export function I18nProvider({
  children,
  initialLanguage = DEFAULT_LANGUAGE,
}: I18nProviderProps) {
  const [language, setLanguageState] = useState<SupportedLanguage>(initialLanguage);
  const activeUserIdRef = useRef<string | null>(null);
  const requestSeqRef = useRef<number>(0);

  // Sync HTML document attributes (lang and dir)
  const applyDocumentAttributes = useCallback((lang: SupportedLanguage) => {
    if (typeof document !== 'undefined') {
      const dir = getTextDirection(lang);
      document.documentElement.lang = lang;
      document.documentElement.dir = dir;
    }
  }, []);

  // Safe handler to update local state and attributes
  const updateActiveLanguage = useCallback(
    (lang: SupportedLanguage, updateLocalStorage = true) => {
      const validated = normalizeLanguageCode(lang);
      setLanguageState(validated);
      applyDocumentAttributes(validated);
      if (updateLocalStorage) {
        try {
          localStorage.setItem(STORAGE_KEY, validated);
        } catch {
          // Ignore quota/storage disabled errors
        }
      }
    },
    [applyDocumentAttributes]
  );

  // Synchronize authenticated user profile preference
  const syncUserProfile = useCallback(
    async (userId: string) => {
      const currentSeq = ++requestSeqRef.current;
      activeUserIdRef.current = userId;

      try {
        const res = await apiClient<Profile>('profiles/me', { skipAuth: false });

        // Ensure this response is still for the active user and most recent request
        if (currentSeq !== requestSeqRef.current || activeUserIdRef.current !== userId) {
          return;
        }

        if (res.data?.preferred_language && isSupportedLanguage(res.data.preferred_language)) {
          const remoteLang = normalizeLanguageCode(res.data.preferred_language);
          updateActiveLanguage(remoteLang, true);
        } else {
          // If profile has no preferred language yet, check if there is an existing local preference
          const normLocal = readStoredLanguageSafely();
          if (normLocal) {
            updateActiveLanguage(normLocal, true);
            // Sync this local choice to the authenticated profile
            await apiClient('profiles/me', {
              method: 'PATCH',
              body: JSON.stringify({ preferred_language: normLocal }),
            }).catch(() => {});
          } else {
            updateActiveLanguage(initialLanguage, true);
          }
        }
      } catch {
        // If API request fails (offline, network glitch), fall back safely to stored preference or default
        if (currentSeq === requestSeqRef.current) {
          const localStored = readStoredLanguageSafely();
          updateActiveLanguage(localStored ?? initialLanguage, false);
        }
      }
    },
    [initialLanguage, updateActiveLanguage]
  );

  // Auth state listener: handles login, logout, and account switching
  useEffect(() => {
    if (!isSupabaseBrowserConfigured()) {
      activeUserIdRef.current = null;
      try {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored && isSupportedLanguage(stored)) {
          updateActiveLanguage(normalizeLanguageCode(stored), false);
        } else {
          updateActiveLanguage(initialLanguage, false);
        }
      } catch {
        updateActiveLanguage(initialLanguage, false);
      }
      return;
    }

    const supabase = getSupabaseBrowserClient();

    // Initial session inspection
    supabase.auth
      .getSession()
      .then(({ data: { session } }) => {
        if (session?.user?.id) {
          syncUserProfile(session.user.id);
        } else {
          // Unauthenticated guest: load from localStorage or default
          activeUserIdRef.current = null;
          try {
            const stored = localStorage.getItem(STORAGE_KEY);
            if (stored && isSupportedLanguage(stored)) {
              updateActiveLanguage(normalizeLanguageCode(stored), false);
            } else {
              updateActiveLanguage(initialLanguage, false);
            }
          } catch {
            updateActiveLanguage(initialLanguage, false);
          }
        }
      })
      .catch(() => {
        // Fallback safely to stored local preference if session lookup fails
        activeUserIdRef.current = null;
        try {
          const stored = localStorage.getItem(STORAGE_KEY);
          if (stored && isSupportedLanguage(stored)) {
            updateActiveLanguage(normalizeLanguageCode(stored), false);
          } else {
            updateActiveLanguage(initialLanguage, false);
          }
        } catch {
          updateActiveLanguage(initialLanguage, false);
        }
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_IN' || event === 'USER_UPDATED') {
        if (session?.user?.id) {
          await syncUserProfile(session.user.id);
        }
      } else if (event === 'SIGNED_OUT') {
        // Increment sequence to invalidate any pending in-flight profile requests
        requestSeqRef.current++;
        activeUserIdRef.current = null;
        try {
          localStorage.removeItem(STORAGE_KEY);
        } catch {
          // Ignore storage errors
        }
        updateActiveLanguage(DEFAULT_LANGUAGE, false);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [initialLanguage, syncUserProfile, updateActiveLanguage]);

  const setLanguage = useCallback(
    async (newLang: SupportedLanguage, persistToServer = true) => {
      const validated = normalizeLanguageCode(newLang);
      await loadLocaleDictionary(validated).catch(() => {});
      updateActiveLanguage(validated, true);

      if (persistToServer) {
        try {
          await apiClient('profiles/me', {
            method: 'PATCH',
            body: JSON.stringify({ preferred_language: validated }),
          });
        } catch {
          // If unauthenticated or offline, local preference remains intact
        }
      }
    },
    [updateActiveLanguage]
  );

  const t = useCallback(
    (key: string, params?: Record<string, string | number>) => {
      return translateKey(language, key, params);
    },
    [language]
  );

  const tp = useCallback(
    (key: string, count: number, params?: Record<string, string | number>) => {
      return translatePlural(language, key, count, params);
    },
    [language]
  );

  const translateError = useCallback(
    (errorCode?: string | null, fallbackMessage?: string | null) => {
      return translateApiError(language, errorCode, fallbackMessage);
    },
    [language]
  );

  const formatDate = useCallback(
    (date: Date | string | number, options?: Intl.DateTimeFormatOptions) => {
      return fmtDate(date, language, options);
    },
    [language]
  );

  const formatTime = useCallback(
    (date: Date | string | number, options?: Intl.DateTimeFormatOptions) => {
      return fmtTime(date, language, options);
    },
    [language]
  );

  const formatDateTime = useCallback(
    (date: Date | string | number, options?: Intl.DateTimeFormatOptions) => {
      return fmtDateTime(date, language, options);
    },
    [language]
  );

  const formatNumber = useCallback(
    (value: number, options?: Intl.NumberFormatOptions) => {
      return fmtNumber(value, language, options);
    },
    [language]
  );

  const formatCurrency = useCallback(
    (amount: number, currency = 'USD', options?: Intl.NumberFormatOptions) => {
      return fmtCurrency(amount, currency, language, options);
    },
    [language]
  );

  const formatPercentage = useCallback(
    (ratio: number, options?: Intl.NumberFormatOptions) => {
      return fmtPercentage(ratio, language, options);
    },
    [language]
  );

  const formatRelativeTime = useCallback(
    (
      value: number,
      unit: Intl.RelativeTimeFormatUnit,
      options?: Intl.RelativeTimeFormatOptions
    ) => {
      return fmtRelativeTime(value, unit, language, options);
    },
    [language]
  );

  const dir = getTextDirection(language);
  const isRTL = dir === 'rtl';
  const languageOption = getLanguageOption(language);

  const contextValue = useMemo<I18nContextValue>(
    () => ({
      language,
      dir,
      isRTL,
      languageOption,
      setLanguage,
      t,
      tp,
      translateError,
      formatDate,
      formatTime,
      formatDateTime,
      formatNumber,
      formatCurrency,
      formatPercentage,
      formatRelativeTime,
    }),
    [
      language,
      dir,
      isRTL,
      languageOption,
      setLanguage,
      t,
      tp,
      translateError,
      formatDate,
      formatTime,
      formatDateTime,
      formatNumber,
      formatCurrency,
      formatPercentage,
      formatRelativeTime,
    ]
  );

  return <I18nContext.Provider value={contextValue}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const context = useContext(I18nContext);
  if (!context) {
    // Provide a resilient fallback if used outside of I18nProvider
    const defaultLang = DEFAULT_LANGUAGE;
    const defaultDir = getTextDirection(defaultLang);
    return {
      language: defaultLang,
      dir: defaultDir,
      isRTL: defaultDir === 'rtl',
      languageOption: getLanguageOption(defaultLang),
      setLanguage: async () => {},
      t: (key: string, params?: Record<string, string | number>) =>
        translateKey(defaultLang, key, params),
      tp: (key: string, count: number, params?: Record<string, string | number>) =>
        translatePlural(defaultLang, key, count, params),
      translateError: (code?: string | null, fallback?: string | null) =>
        translateApiError(defaultLang, code, fallback),
      formatDate: (d, opt) => fmtDate(d, defaultLang, opt),
      formatTime: (d, opt) => fmtTime(d, defaultLang, opt),
      formatDateTime: (d, opt) => fmtDateTime(d, defaultLang, opt),
      formatNumber: (n, opt) => fmtNumber(n, defaultLang, opt),
      formatCurrency: (a, c, opt) => fmtCurrency(a, c, defaultLang, opt),
      formatPercentage: (r, opt) => fmtPercentage(r, defaultLang, opt),
      formatRelativeTime: (v, u, opt) => fmtRelativeTime(v, u, defaultLang, opt),
    };
  }
  return context;
}
