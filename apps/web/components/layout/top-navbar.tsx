'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { Search, Bell, Sparkles, Menu, PlusCircle, Globe, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Avatar } from '@/components/ui/avatar';
import { LearnovaLogo } from '@/components/brand/learnova-logo';
import { CommandPalette } from './command-palette';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { useI18n } from '@/lib/i18n';
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from '@platform/types';

interface TopNavbarProps {
  onToggleMobileMenu?: () => void;
}

export function TopNavbar({ onToggleMobileMenu }: TopNavbarProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);

  useEffect(() => {
    const handleGlobalKbd = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleGlobalKbd);
    return () => window.removeEventListener('keydown', handleGlobalKbd);
  }, []);
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState<number>(-1);
  const langMenuRef = useRef<HTMLDivElement>(null);
  const triggerButtonRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const { t, language, setLanguage } = useI18n();

  const currentLangIndex = SUPPORTED_LANGUAGES.findIndex((l) => l.code === language);

  // Close language dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (langMenuRef.current && !langMenuRef.current.contains(event.target as Node)) {
        setLangMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Sync focus when navigating via keyboard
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
    <header className="sticky top-0 z-20 flex items-center justify-between h-16 px-4 sm:px-6 border-b border-surface-border/80 bg-surface-base/85 backdrop-blur-xl">
      {/* Left: Mobile Brand & Hamburger */}
      <div className="flex items-center gap-3 md:hidden">
        <button
          onClick={onToggleMobileMenu}
          className="p-2 -ms-2 text-slate-400 hover:text-white rounded-xl hover:bg-surface-elevated transition-colors"
          aria-label={t('topNav.toggleMenu')}
        >
          <Menu className="w-5 h-5" />
        </button>
        <LearnovaLogo size="sm" showTagline={false} href="/dashboard" />
      </div>

      {/* Center: Global Search Input (Opens Unified Command Palette) */}
      <div className="hidden sm:flex items-center flex-1 max-w-md mx-4">
        <div
          onClick={() => setIsCommandPaletteOpen(true)}
          className="relative w-full cursor-pointer group"
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setIsCommandPaletteOpen(true);
            }
          }}
          aria-label={t('topNav.searchAriaLabel')}
        >
          <Search className="w-4 h-4 absolute start-3.5 top-1/2 -translate-y-1/2 text-slate-400 group-hover:text-brand-indigo-400 transition-colors" />
          <input
            type="text"
            readOnly
            placeholder={t('topNav.searchPlaceholder')}
            aria-label={t('topNav.searchAriaLabel')}
            value={searchQuery}
            className="w-full h-9 ps-9 pe-14 rounded-xl bg-surface-card/60 border border-surface-border/80 text-xs text-slate-100 placeholder:text-slate-500 cursor-pointer focus:outline-none focus:border-brand-indigo-500 group-hover:border-slate-700 transition-all text-start select-none"
          />
          <div className="absolute end-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 text-[10px] font-mono text-slate-400 bg-surface-elevated rounded border border-surface-border">
              ⌘K
            </kbd>
          </div>
        </div>
      </div>

      {/* Right: Quick Actions, AI Tutor Prompt, Notifications, Language, Profile */}
      <div className="flex items-center gap-2 sm:gap-3">
        {/* Quick Language Switcher Dropdown */}
        <div className="relative" ref={langMenuRef}>
          <button
            ref={triggerButtonRef}
            onClick={() => {
              setLangMenuOpen(!langMenuOpen);
              if (!langMenuOpen) {
                setFocusedIndex(currentLangIndex >= 0 ? currentLangIndex : 0);
              }
            }}
            onKeyDown={handleTriggerKeyDown}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-surface-border/80 bg-surface-card/60 hover:bg-surface-elevated text-xs font-medium text-slate-300 hover:text-white transition-all select-none"
            aria-label={t('topNav.switchLanguage')}
            title={t('topNav.switchLanguage')}
            aria-haspopup="listbox"
            aria-expanded={langMenuOpen}
            aria-controls="language-dropdown-menu"
          >
            <Globe className="w-3.5 h-3.5 text-brand-indigo-400 shrink-0" />
            <span className="uppercase font-mono text-[11px]">{language}</span>
          </button>

          {langMenuOpen && (
            <div
              id="language-dropdown-menu"
              role="listbox"
              aria-label={t('topNav.switchLanguage')}
              onKeyDown={handleMenuKeyDown}
              className="absolute end-0 mt-2 w-52 py-1.5 bg-surface-card border border-surface-border rounded-xl shadow-xl z-50 overflow-hidden text-start animate-in fade-in zoom-in-95 duration-100"
            >
              <div className="px-3 py-1.5 border-b border-surface-border/60 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                {t('topNav.switchLanguage')}
              </div>
              <div className="max-h-64 overflow-y-auto py-1">
                {SUPPORTED_LANGUAGES.map((lang, index) => {
                  const isSelected = lang.code === language;
                  return (
                    <button
                      key={lang.code}
                      role="option"
                      aria-selected={isSelected}
                      tabIndex={focusedIndex === index ? 0 : -1}
                      ref={(el) => {
                        optionRefs.current[index] = el;
                      }}
                      onClick={() => handleSelectLanguage(lang.code)}
                      className={`w-full flex items-center justify-between px-3 py-2 text-xs transition-colors ${
                        focusedIndex === index
                          ? 'bg-surface-elevated text-white ring-1 ring-inset ring-brand-indigo-500/50'
                          : 'text-slate-200 hover:bg-surface-elevated hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-medium truncate">{lang.nativeLabel}</span>
                        <span className="text-[10px] text-slate-500">({lang.label})</span>
                        {lang.isRTL && (
                          <span className="text-[9px] px-1 rounded bg-brand-indigo-950/60 text-brand-indigo-300 border border-brand-indigo-500/20">
                            RTL
                          </span>
                        )}
                      </div>
                      {isSelected && <Check className="w-3.5 h-3.5 text-brand-indigo-400 shrink-0 ms-2" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Ask AI Quick Action Button */}
        <Link href="/ai-assistant">
          <Button
            size="sm"
            variant="ai"
            leftIcon={<Sparkles className="w-3.5 h-3.5" />}
            className="hidden sm:inline-flex"
          >
            {t('topNav.askAiTutor')}
          </Button>
        </Link>

        {/* Share Knowledge Post CTA */}
        <Link href="/explore/create">
          <Button
            size="sm"
            variant="secondary"
            leftIcon={<PlusCircle className="w-3.5 h-3.5 text-brand-indigo-400" />}
            className="hidden lg:inline-flex"
          >
            {t('topNav.createInsight')}
          </Button>
        </Link>

        {/* Notifications Button */}
        <Link
          href="/notifications"
          className="relative p-2 text-slate-400 hover:text-white rounded-xl hover:bg-surface-elevated transition-colors"
          title={t('topNav.notifications')}
        >
          <Bell className="w-4 h-4" />
          <span className="absolute top-1.5 end-1.5 w-2 h-2 rounded-full bg-brand-indigo-500 ring-2 ring-surface-base" />
        </Link>

        {/* Profile Avatar Quick Menu Link */}
        <Link
          href="/profile/edit"
          className="ms-1 focus:outline-none"
          title={t('topNav.profileAndSettings')}
        >
          <Avatar name="Alex Rivera" isOnline size="sm" />
        </Link>
      </div>
      <CommandPalette isOpen={isCommandPaletteOpen} onClose={() => setIsCommandPaletteOpen(false)} />
    </header>
  );
}
