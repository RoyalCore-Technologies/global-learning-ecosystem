'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { LearnovaLogo } from '@/components/brand/learnova-logo';
import { Badge } from '@/components/ui/badge';
import { Avatar } from '@/components/ui/avatar';
import { useAuth } from '@/lib/auth/auth-context';
import { useI18n } from '@/lib/i18n';
import {
  LayoutDashboard,
  Compass,
  GraduationCap,
  Users,
  Sparkles,
  Video,
  MessageSquare,
  Bookmark,
  Bell,
  Settings,
  Shield,
  CreditCard,
  ShieldAlert,
  LogOut,
  LogIn,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronRight,
  ChevronLeft,
} from 'lucide-react';

interface SidebarProps {
  className?: string;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

export function Sidebar({
  className,
  isCollapsed = false,
  onToggleCollapse,
}: SidebarProps) {
  const pathname = usePathname();
  const { t, isRTL } = useI18n();
  const { user, unreadNotifications, signOut } = useAuth();

  const mainNav = [
    {
      label: t('nav.dashboard'),
      href: '/dashboard',
      icon: LayoutDashboard,
      badge: undefined,
    },
    {
      label: t('nav.explore'),
      href: '/explore',
      icon: Compass,
      badge: t('common.live'),
    },
    {
      label: t('nav.courses'),
      href: '/courses',
      icon: GraduationCap,
      badge: undefined,
    },
    {
      label: t('nav.communities'),
      href: '/communities',
      icon: Users,
      badge: undefined,
    },
    {
      label: t('nav.aiAssistant'),
      href: '/ai-assistant',
      icon: Sparkles,
      badge: 'AI',
      isAi: true,
    },
    {
      label: t('nav.creator'),
      href: '/creator',
      icon: Video,
      badge: undefined,
    },
  ];

  const secondaryNav = [
    {
      label: t('nav.messages'),
      href: '/messages',
      icon: MessageSquare,
      badge: undefined,
    },
    {
      label: t('nav.bookmarks'),
      href: '/bookmarks',
      icon: Bookmark,
      badge: undefined,
    },
    {
      label: t('topNav.notifications'),
      href: '/notifications',
      icon: Bell,
      badge: unreadNotifications > 0 ? String(unreadNotifications) : undefined,
    },
    {
      label: t('nav.guardian'),
      href: '/guardian',
      icon: Shield,
      badge: undefined,
    },
    {
      label: t('nav.pricing'),
      href: '/pricing',
      icon: CreditCard,
      badge: undefined,
    },
    {
      label: t('nav.settings'),
      href: '/settings',
      icon: Settings,
      badge: undefined,
    },
  ];

  if (user?.role === 'FOUNDER') {
    secondaryNav.push({
      label: 'Founder Console',
      href: '/founder',
      icon: ShieldAlert,
      badge: 'FOUNDER',
    });
  }

  if (user?.role === 'ADMIN' || user?.role === 'FOUNDER') {
    secondaryNav.push({
      label: t('shell.adminConsole'),
      href: '/admin',
      icon: ShieldAlert,
      badge: undefined,
    });
  }

  return (
    <aside
      aria-label={t('shell.primaryNav')}
      className={cn(
        'hidden md:flex flex-col h-screen sticky top-0 z-30 border-e border-surface-border bg-surface-base transition-all duration-200 shrink-0',
        isCollapsed ? 'w-[76px]' : 'w-60 lg:w-64',
        className
      )}
    >
      {/* Brand Header */}
      <div className="flex items-center justify-between h-16 px-4 border-b border-surface-border">
        <LearnovaLogo
          size="sm"
          showWordmark={!isCollapsed}
          showTagline={!isCollapsed}
          href={user ? '/dashboard' : '/'}
        />
        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={isCollapsed ? t('shell.expandSidebar') : t('shell.collapseSidebar')}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-surface-subtle transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {isCollapsed ? (
              <PanelLeftOpen className="w-4 h-4 rtl:rotate-180" />
            ) : (
              <PanelLeftClose className="w-4 h-4 rtl:rotate-180" />
            )}
          </button>
        )}
      </div>

      {/* Navigation Sections */}
      <div className="flex-1 overflow-y-auto px-3 py-5 space-y-6">
        {/* Main Ecosystems */}
        <div className="space-y-1">
          {!isCollapsed && (
            <p className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              {t('nav.ecosystems')}
            </p>
          )}
          {mainNav.map((item) => {
            const isActive =
              pathname === item.href ||
              (item.href !== '/dashboard' && pathname.startsWith(`${item.href}/`));
            const Icon = item.icon;

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                title={isCollapsed ? item.label : undefined}
                className={cn(
                  'flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-all group select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                  isActive
                    ? 'bg-blue-50 text-brand-700 font-semibold border border-blue-200 dark:bg-indigo-950/60 dark:text-white dark:border-indigo-500/30 shadow-sm'
                    : 'text-foreground-secondary hover:text-foreground hover:bg-surface-subtle'
                )}
              >
                <div
                  className={cn(
                    'flex items-center justify-center rounded-lg p-1.5 transition-colors shrink-0',
                    isActive
                      ? item.isAi
                        ? 'bg-brand-violet-600 text-white'
                        : 'bg-brand-600 text-white'
                      : item.isAi
                      ? 'text-brand-violet-600 dark:text-brand-violet-400'
                      : 'text-muted-foreground group-hover:text-foreground'
                  )}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                </div>
                {!isCollapsed && (
                  <>
                    <span className="flex-1 truncate">{item.label}</span>
                    {item.badge && (
                      <span
                        className={cn(
                          'px-1.5 py-0.5 rounded-full text-[10px] font-bold',
                          item.isAi
                            ? 'bg-violet-100 text-violet-700 dark:bg-violet-950/80 dark:text-violet-300'
                            : 'bg-surface-subtle text-foreground-secondary border border-surface-border'
                        )}
                      >
                        {item.badge}
                      </span>
                    )}
                  </>
                )}
              </Link>
            );
          })}
        </div>

        {/* Secondary Navigation */}
        <div className="space-y-1 pt-4 border-t border-surface-border">
          {!isCollapsed && (
            <p className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              {t('nav.personalSpace')}
            </p>
          )}
          {secondaryNav.map((item) => {
            const isActive =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                title={isCollapsed ? item.label : undefined}
                className={cn(
                  'flex items-center gap-3 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium transition-all group select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                  isActive
                    ? 'bg-surface-subtle text-foreground font-semibold border border-surface-border'
                    : 'text-foreground-secondary hover:text-foreground hover:bg-surface-subtle'
                )}
              >
                <div className="flex items-center justify-center rounded-lg p-1.5 text-muted-foreground group-hover:text-foreground shrink-0">
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                </div>
                {!isCollapsed && (
                  <>
                    <span className="flex-1 truncate">{item.label}</span>
                    {item.badge && (
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-primary text-primary-foreground">
                        {item.badge}
                      </span>
                    )}
                  </>
                )}
              </Link>
            );
          })}
        </div>
      </div>

      {/* User Status Footer */}
      <div className="p-3.5 border-t border-surface-border bg-surface-elevated/60">
        {user ? (
          !isCollapsed ? (
            <div className="flex items-center justify-between gap-2">
              <Link
                href={`/profile/${user.username}`}
                className="flex items-center gap-2.5 min-w-0 flex-1 rounded-xl p-1 hover:bg-surface-subtle transition-colors"
              >
                <Avatar src={user.avatarUrl} name={user.displayName} isOnline size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-foreground truncate">
                    {user.displayName}
                  </p>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <Badge
                      roleType={user.role as React.ComponentProps<typeof Badge>['roleType']}
                      className="text-[9px] px-1.5 py-0"
                    />
                  </div>
                </div>
              </Link>
              <div className="flex items-center gap-0.5 shrink-0">
                <Link
                  href="/profile/edit"
                  className="text-muted-foreground hover:text-foreground p-1.5 rounded-lg hover:bg-surface-subtle transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  title={t('nav.profile')}
                  aria-label={t('nav.profile')}
                >
                  {isRTL ? (
                    <ChevronLeft className="w-4 h-4" />
                  ) : (
                    <ChevronRight className="w-4 h-4" />
                  )}
                </Link>
                <button
                  type="button"
                  onClick={signOut}
                  className="text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400 p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                  title={t('nav.signOut')}
                  aria-label={t('nav.signOut')}
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2">
              <Link href={`/profile/${user.username}`} title={user.displayName}>
                <Avatar src={user.avatarUrl} name={user.displayName} isOnline size="sm" />
              </Link>
              <button
                type="button"
                onClick={signOut}
                className="text-muted-foreground hover:text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                title={t('nav.signOut')}
                aria-label={t('nav.signOut')}
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          )
        ) : !isCollapsed ? (
          <Link
            href="/auth/login"
            className="flex items-center justify-center gap-2 w-full px-3 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:opacity-95 transition-opacity"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>{t('auth.signIn')}</span>
          </Link>
        ) : (
          <div className="flex justify-center">
            <Link
              href="/auth/login"
              title={t('auth.signIn')}
              aria-label={t('auth.signIn')}
              className="p-2 rounded-xl bg-primary text-primary-foreground"
            >
              <LogIn className="w-4 h-4" />
            </Link>
          </div>
        )}
      </div>
    </aside>
  );
}
