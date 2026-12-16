'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Globe, Check } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from '@platform/types';

export interface LanguageSwitcherProps {
  menuId?: string;
}

/**
 * Shared accessible language switcher with native names, RTL indicators,
 * keyboard navigation (ArrowUp/ArrowDown/Home/End/Escape), and persistent server/local sync.
 */
export function LanguageSwitcher({ menuId = 'language-dropdown-menu' }: LanguageSwitcherProps) {
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState<number>(-1);
  const langMenuRef = useRef<HTMLDivElement>(null);
  const triggerButtonRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const { t, language, languageOption, setLanguage } = useI18n();
  const currentLangIndex = SUPPORTED_LANGUAGES.findIndex((l) => l.code === language);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (langMenuRef.current && !langMenuRef.current.contains(event.target as Node)) {
        setLangMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (langMenuOpen && focusedIndex >= 0 && optionRefs.current[focusedIndex]) {
      optionRefs.current[focusedIndex]?.focus();
    }
  }, [langMenuOpen, focusedIndex]);

  const handleSelectLanguage = async (code: SupportedLanguage) => {
    await setLanguage(code);
    setLangMenuOpen(false);
    triggerButtonRef.current?.focus();
  };

  const handleTriggerKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setLangMenuOpen(true);
      setFocusedIndex(currentLangIndex >= 0 ? currentLangIndex : 0);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setLangMenuOpen((prev) => !prev);
      if (!langMenuOpen) {
        setFocusedIndex(currentLangIndex >= 0 ? currentLangIndex : 0);
      }
    }
  };

  const handleMenuKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      setLangMenuOpen(false);
      triggerButtonRef.current?.focus();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setFocusedIndex((prev) => (prev + 1) % SUPPORTED_LANGUAGES.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setFocusedIndex((prev) => (prev - 1 + SUPPORTED_LANGUAGES.length) % SUPPORTED_LANGUAGES.length);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setFocusedIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setFocusedIndex(SUPPORTED_LANGUAGES.length - 1);
    } else if (e.key === 'Tab') {
      setLangMenuOpen(false);
    }
  };

  return (
    <div className="relative" ref={langMenuRef}>
      <button
        ref={triggerButtonRef}
        type="button"
        onClick={() => {
          setLangMenuOpen(!langMenuOpen);
          if (!langMenuOpen) {
            setFocusedIndex(currentLangIndex >= 0 ? currentLangIndex : 0);
          }
        }}
        onKeyDown={handleTriggerKeyDown}
        className="flex items-center gap-1.5 h-9 px-2.5 rounded-xl border border-surface-border bg-surface-card hover:bg-surface-subtle text-xs font-medium text-foreground-secondary hover:text-foreground transition-colors select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        aria-label={`${t('topNav.switchLanguage')}: ${languageOption.nativeLabel}`}
        title={t('topNav.switchLanguage')}
        aria-haspopup="listbox"
        aria-expanded={langMenuOpen}
        aria-controls={menuId}
      >
        <Globe className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
        <span className="uppercase font-mono text-[11px]">{language}</span>
      </button>

      {langMenuOpen && (
        <div
          id={menuId}
          role="listbox"
          aria-label={t('topNav.switchLanguage')}
          onKeyDown={handleMenuKeyDown}
          className="absolute end-0 mt-2 w-60 py-1.5 bg-surface-card border border-surface-border rounded-xl shadow-xl z-50 overflow-hidden text-start animate-fade-in"
        >
          <div className="px-3 py-1.5 border-b border-surface-border text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            {t('topNav.switchLanguage')}
          </div>
          <div className="max-h-64 overflow-y-auto py-1">
            {SUPPORTED_LANGUAGES.map((lang, index) => {
              const isSelected = lang.code === language;
              return (
                <button
                  key={lang.code}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  lang={lang.bcp47}
                  tabIndex={focusedIndex === index ? 0 : -1}
                  ref={(el) => {
                    optionRefs.current[index] = el;
                  }}
                  onClick={() => handleSelectLanguage(lang.code)}
                  className={`w-full flex items-center justify-between px-3 py-2 text-xs transition-colors ${
                    focusedIndex === index
                      ? 'bg-surface-subtle text-foreground font-semibold ring-1 ring-inset ring-primary/40'
                      : 'text-foreground-secondary hover:bg-surface-subtle hover:text-foreground'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <bdi lang={lang.bcp47} dir={lang.dir} className="font-medium truncate">
                      {lang.nativeLabel}
                    </bdi>
                    <span className="text-[10px] text-muted-foreground">({lang.label})</span>
                    {lang.isRTL && (
                      <span className="text-[9px] px-1 rounded bg-blue-50 text-blue-700 border border-blue-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-500/20">
                        RTL
                      </span>
                    )}
                  </div>
                  {isSelected && <Check className="w-3.5 h-3.5 text-primary shrink-0 ms-2" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
