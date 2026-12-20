'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { LearnovaLogo } from '@/components/brand/learnova-logo';
import { Button } from '@/components/ui/button';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { LanguageSwitcher } from '@/components/layout/language-switcher';
import { Drawer } from '@/components/ui/drawer';
import { useAuth } from '@/lib/auth/auth-context';
import { useI18n } from '@/lib/i18n';
import { Sparkles, Menu } from 'lucide-react';

export function PublicHeader() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user } = useAuth();
  const { t } = useI18n();

  return (
    <header className="sticky top-0 z-30 h-16 border-b border-surface-border bg-surface-base/95 backdrop-blur-md px-4 sm:px-8 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label={t('topNav.toggleMenu')}
          className="md:hidden p-2 -ms-2 rounded-xl text-foreground-secondary hover:text-foreground hover:bg-surface-subtle transition-colors"
        >
          <Menu className="w-5 h-5" />
        </button>
        <LearnovaLogo size="md" showTagline />
      </div>

      <nav className="hidden md:flex items-center gap-6 text-xs font-semibold text-foreground-secondary" aria-label={t('shell.primaryNav')}>
        <Link href="/explore" className="hover:text-foreground transition-colors">
          {t('nav.explore')}
        </Link>
        <Link href="/courses" className="hover:text-foreground transition-colors">
          {t('nav.courses')}
        </Link>
        <Link href="/communities" className="hover:text-foreground transition-colors">
          {t('nav.communities')}
        </Link>
        <Link href="/pricing" className="hover:text-foreground transition-colors">
          {t('nav.pricing')}
        </Link>
        <Link href="/privacy" className="hover:text-foreground transition-colors">
          Privacy
        </Link>
        <Link href="/terms" className="hover:text-foreground transition-colors">
          Terms
        </Link>
        <Link
          href="/ai-assistant"
          className="hover:text-brand-violet-600 dark:hover:text-brand-violet-300 flex items-center gap-1 transition-colors"
        >
          <Sparkles className="w-3.5 h-3.5 text-brand-violet-600 dark:text-brand-violet-400" />
          {t('nav.aiAssistant')}
        </Link>
      </nav>

      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        <ThemeToggle />
        <LanguageSwitcher menuId="public-language-dropdown-menu" />
        {process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE !== 'false' && (
          <Link href="/demo" className="hidden sm:inline-flex">
            <Button size="sm" variant="outline">
              <Sparkles className="w-3.5 h-3.5 me-1.5 text-primary" />
              {t('home.demoBadge')}
            </Button>
          </Link>
        )}
        {user ? (
          <Link href="/dashboard">
            <Button size="sm" variant="primary">
              {t('nav.dashboard')}
            </Button>
          </Link>
        ) : (
          <>
            <Link href="/auth/login" className="hidden sm:inline-flex">
              <Button size="sm" variant="ghost">
                {t('auth.signIn')}
              </Button>
            </Link>
            <Link href="/auth/register">
              <Button size="sm" variant="primary">
                {t('home.joinBtn')}
              </Button>
            </Link>
          </>
        )}
      </div>

      <Drawer
        isOpen={mobileOpen}
        onClose={() => setMobileOpen(false)}
        side="start"
        title={t('common.appName')}
      >
        <nav className="space-y-2" aria-label={t('shell.mobileNav')}>
          <Link
            href="/explore"
            onClick={() => setMobileOpen(false)}
            className="block px-3 py-2.5 rounded-xl text-sm font-medium text-foreground hover:bg-surface-subtle"
          >
            {t('nav.explore')}
          </Link>
          <Link
            href="/courses"
            onClick={() => setMobileOpen(false)}
            className="block px-3 py-2.5 rounded-xl text-sm font-medium text-foreground hover:bg-surface-subtle"
          >
            {t('nav.courses')}
          </Link>
          <Link
            href="/communities"
            onClick={() => setMobileOpen(false)}
            className="block px-3 py-2.5 rounded-xl text-sm font-medium text-foreground hover:bg-surface-subtle"
          >
            {t('nav.communities')}
          </Link>
          <Link
            href="/ai-assistant"
            onClick={() => setMobileOpen(false)}
            className="block px-3 py-2.5 rounded-xl text-sm font-medium text-brand-violet-700 dark:text-brand-violet-300 hover:bg-surface-subtle"
          >
            {t('nav.aiAssistant')}
          </Link>
          <Link
            href="/pricing"
            onClick={() => setMobileOpen(false)}
            className="block px-3 py-2.5 rounded-xl text-sm font-medium text-foreground hover:bg-surface-subtle"
          >
            {t('nav.pricing')}
          </Link>
          <Link
            href="/privacy"
            onClick={() => setMobileOpen(false)}
            className="block px-3 py-2.5 rounded-xl text-sm font-medium text-foreground hover:bg-surface-subtle"
          >
            Privacy Policy
          </Link>
          <Link
            href="/terms"
            onClick={() => setMobileOpen(false)}
            className="block px-3 py-2.5 rounded-xl text-sm font-medium text-foreground hover:bg-surface-subtle"
          >
            Terms of Service
          </Link>
          <Link
            href="/demo"
            onClick={() => setMobileOpen(false)}
            className="block px-3 py-2.5 rounded-xl text-sm font-medium text-primary hover:bg-surface-subtle"
          >
            {t('home.demoBadge')}
          </Link>
          <div className="pt-4 border-t border-surface-border flex flex-col gap-2">
            {user ? (
              <Link href="/dashboard" onClick={() => setMobileOpen(false)}>
                <Button className="w-full">{t('nav.dashboard')}</Button>
              </Link>
            ) : (
              <>
                <Link href="/auth/login" onClick={() => setMobileOpen(false)}>
                  <Button variant="outline" className="w-full">
                    {t('auth.signIn')}
                  </Button>
                </Link>
                <Link href="/auth/register" onClick={() => setMobileOpen(false)}>
                  <Button variant="primary" className="w-full">
                    {t('home.joinBtn')}
                  </Button>
                </Link>
              </>
            )}
          </div>
        </nav>
      </Drawer>
    </header>
  );
}
