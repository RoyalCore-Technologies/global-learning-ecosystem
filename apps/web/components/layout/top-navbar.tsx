'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Search,
  Bell,
  Sparkles,
  Menu,
  PlusCircle,
  User,
  Settings,
  Shield,
  CreditCard,
  LogOut,
  ShieldAlert,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Avatar } from '@/components/ui/avatar';
import { DropdownMenu } from '@/components/ui/dropdown';
import { LearnovaLogo } from '@/components/brand/learnova-logo';
import { CommandPalette } from './command-palette';
import { LanguageSwitcher } from './language-switcher';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { useAuth } from '@/lib/auth/auth-context';
import { useI18n } from '@/lib/i18n';

interface TopNavbarProps {
  onToggleMobileMenu?: () => void;
}

export function TopNavbar({ onToggleMobileMenu }: TopNavbarProps) {
  const router = useRouter();
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);

  const { t, tp } = useI18n();
  const { user, unreadNotifications, signOut } = useAuth();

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

  const userMenuItems = user
    ? [
        {
          id: 'profile',
          label: `${user.displayName} (@${user.username})`,
          description: t('nav.profile'),
          icon: <User className="w-3.5 h-3.5" />,
          onSelect: () => router.push(`/profile/${user.username}`),
        },
        {
          id: 'edit-profile',
          label: t('shell.editProfile'),
          icon: <Settings className="w-3.5 h-3.5" />,
          onSelect: () => router.push('/profile/edit'),
        },
        {
          id: 'safety',
          label: t('shell.safetyAndPrivacy'),
          icon: <Shield className="w-3.5 h-3.5" />,
          onSelect: () => router.push('/profile/safety'),
        },
        {
          id: 'settings',
          label: t('nav.settings'),
          icon: <Settings className="w-3.5 h-3.5" />,
          onSelect: () => router.push('/settings'),
        },
        {
          id: 'pricing',
          label: t('nav.pricing'),
          icon: <CreditCard className="w-3.5 h-3.5" />,
          onSelect: () => router.push('/pricing'),
        },
        ...(user.role === 'ADMIN'
          ? [
              {
                id: 'admin',
                label: t('shell.adminConsole'),
                icon: <ShieldAlert className="w-3.5 h-3.5" />,
                onSelect: () => router.push('/admin'),
              },
            ]
          : []),
        {
          id: 'sign-out',
          label: t('nav.signOut'),
          icon: <LogOut className="w-3.5 h-3.5" />,
          danger: true,
          onSelect: () => void signOut(),
        },
      ]
    : [];

  return (
    <header className="sticky top-0 z-20 flex items-center justify-between gap-2 h-16 px-4 sm:px-6 border-b border-surface-border bg-surface-base/90 backdrop-blur-md">
      {/* Left: Mobile Brand & Hamburger */}
      <div className="flex items-center gap-2.5 md:hidden min-w-0">
        <button
          type="button"
          onClick={onToggleMobileMenu}
          className="p-2 -ms-2 text-foreground-secondary hover:text-foreground rounded-xl hover:bg-surface-subtle transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          aria-label={t('topNav.toggleMenu')}
        >
          <Menu className="w-5 h-5" />
        </button>
        <LearnovaLogo size="sm" showTagline={false} href={user ? '/dashboard' : '/'} />
      </div>

      {/* Center: Global Search Trigger */}
      <div className="hidden sm:flex items-center flex-1 max-w-md mx-2 lg:mx-4">
        <button
          type="button"
          onClick={() => setIsCommandPaletteOpen(true)}
          aria-label={t('topNav.searchAriaLabel')}
          className="relative w-full h-9 ps-9 pe-14 rounded-xl bg-surface-elevated border border-surface-border text-xs text-muted-foreground hover:border-surface-border-hover hover:text-foreground transition-all text-start flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <span className="truncate">{t('topNav.searchPlaceholder')}</span>
          <kbd className="absolute end-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground bg-surface-card rounded border border-surface-border">
            ⌘K
          </kbd>
        </button>
      </div>

      {/* Right: Quick Search (mobile), Theme Toggle, Language, AI Tutor, Create Insight, Notifications, Account */}
      <div className="flex items-center gap-1.5 sm:gap-2.5">
        {/* Mobile Search Button */}
        <button
          type="button"
          onClick={() => setIsCommandPaletteOpen(true)}
          aria-label={t('topNav.searchAriaLabel')}
          className="sm:hidden p-2 rounded-xl border border-surface-border bg-surface-card text-foreground-secondary hover:text-foreground hover:bg-surface-subtle transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <Search className="w-4 h-4" />
        </button>

        {/* Theme Switcher */}
        <ThemeToggle />

        {/* Language Switcher Dropdown */}
        <LanguageSwitcher />

        {/* Ask AI Quick Action */}
        <Link href="/ai-assistant" className="hidden md:inline-flex">
          <Button size="sm" variant="ai" leftIcon={<Sparkles className="w-3.5 h-3.5" />}>
            {t('topNav.askAiTutor')}
          </Button>
        </Link>

        {/* Create Insight CTA */}
        <Link href="/explore?compose=1" className="hidden lg:inline-flex">
          <Button
            size="sm"
            variant="secondary"
            leftIcon={<PlusCircle className="w-3.5 h-3.5 text-primary" />}
          >
            {t('topNav.createInsight')}
          </Button>
        </Link>

        {/* Notifications Bell */}
        <Link
          href="/notifications"
          className="relative p-2 text-foreground-secondary hover:text-foreground rounded-xl hover:bg-surface-subtle border border-transparent hover:border-surface-border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          title={t('topNav.notifications')}
          aria-label={
            unreadNotifications > 0
              ? `${t('topNav.notifications')} (${tp('plurals.unreadCount', unreadNotifications)})`
              : t('topNav.notifications')
          }
        >
          <Bell className="w-4 h-4" />
          {unreadNotifications > 0 && (
            <span className="absolute top-1.5 end-1.5 w-2 h-2 rounded-full bg-primary ring-2 ring-surface-base" />
          )}
        </Link>

        {/* User Account Dropdown or Sign In */}
        {user ? (
          <DropdownMenu
            align="end"
            ariaLabel={t('topNav.profileAndSettings')}
            items={userMenuItems}
            trigger={
              <button
                type="button"
                className="flex items-center gap-2 rounded-full p-0.5 hover:ring-2 hover:ring-primary/30 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                title={t('topNav.profileAndSettings')}
                aria-label={t('topNav.profileAndSettings')}
              >
                <Avatar src={user.avatarUrl} name={user.displayName} isOnline size="sm" />
              </button>
            }
          />
        ) : (
          <Link href="/auth/login">
            <Button size="sm" variant="primary">
              {t('auth.signIn')}
            </Button>
          </Link>
        )}
      </div>

      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
      />
    </header>
  );
}
