'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Sidebar } from './sidebar';
import { TopNavbar } from './top-navbar';
import { MobileBottomNav } from './mobile-bottom-nav';
import { Drawer } from '@/components/ui/drawer';
import { LearnovaLogo } from '@/components/brand/learnova-logo';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { useAuth } from '@/lib/auth/auth-context';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import {
  Sparkles,
  GraduationCap,
  Compass,
  Users,
  LayoutDashboard,
  Video,
  MessageSquare,
  Bookmark,
  Bell,
  Shield,
  CreditCard,
  Settings,
  ShieldAlert,
  LogOut,
  LogIn,
} from 'lucide-react';

interface AppShellProps {
  children: React.ReactNode;
  rightAside?: React.ReactNode;
}

export function AppShell({ children, rightAside }: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const pathname = usePathname();
  const { t } = useI18n();
  const { user, signOut } = useAuth();

  const drawerNavItems = [
    { label: t('nav.dashboard'), href: '/dashboard', icon: LayoutDashboard },
    { label: t('nav.explore'), href: '/explore', icon: Compass },
    { label: t('nav.courses'), href: '/courses', icon: GraduationCap },
    { label: t('nav.communities'), href: '/communities', icon: Users },
    { label: t('nav.aiAssistant'), href: '/ai-assistant', icon: Sparkles, isAi: true },
    { label: t('nav.creator'), href: '/creator', icon: Video },
    { label: t('nav.messages'), href: '/messages', icon: MessageSquare },
    { label: t('nav.bookmarks'), href: '/bookmarks', icon: Bookmark },
    { label: t('topNav.notifications'), href: '/notifications', icon: Bell },
    { label: t('nav.guardian'), href: '/guardian', icon: Shield },
    { label: t('nav.pricing'), href: '/pricing', icon: CreditCard },
    { label: t('nav.settings'), href: '/settings', icon: Settings },
    ...(user?.role === 'ADMIN'
      ? [{ label: t('shell.adminConsole'), href: '/admin', icon: ShieldAlert }]
      : []),
  ];

  return (
    <div className="min-h-screen bg-surface-secondary text-foreground flex flex-col antialiased">
      <div className="flex flex-1 min-w-0">
        {/* Desktop & Tablet Sticky Sidebar */}
        <Sidebar
          isCollapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        />

        {/* Mobile Slide-Over Navigation Drawer */}
        <Drawer
          isOpen={mobileMenuOpen}
          onClose={() => setMobileMenuOpen(false)}
          side="start"
          title={t('shell.mobileNav')}
          className="md:hidden p-0"
          footer={
            <div className="w-full flex items-center justify-between gap-3">
              <ThemeToggle showLabel />
              {user ? (
                <button
                  type="button"
                  onClick={async () => {
                    setMobileMenuOpen(false);
                    await signOut();
                  }}
                  className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                >
                  <LogOut className="w-4 h-4 shrink-0" />
                  <span>{t('nav.signOut')}</span>
                </button>
              ) : (
                <Link
                  href="/auth/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-primary text-primary-foreground"
                >
                  <LogIn className="w-4 h-4 shrink-0" />
                  <span>{t('auth.signIn')}</span>
                </Link>
              )}
            </div>
          }
        >
          <div className="space-y-4">
            <div className="pb-3 border-b border-surface-border">
              <LearnovaLogo size="sm" showTagline href={user ? '/dashboard' : '/'} />
            </div>
            <nav className="space-y-1" aria-label="Mobile drawer navigation">
              {drawerNavItems.map((item) => {
                const isActive =
                  pathname === item.href ||
                  (item.href !== '/dashboard' && pathname.startsWith(`${item.href}/`));
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    aria-current={isActive ? 'page' : undefined}
                    className={cn(
                      'flex items-center gap-3 px-3 py-2.5 min-h-[44px] rounded-xl text-sm font-medium transition-colors',
                      isActive
                        ? 'bg-blue-50 text-brand-700 font-semibold border border-blue-200 dark:bg-indigo-950/60 dark:text-white dark:border-indigo-500/30'
                        : item.isAi
                        ? 'text-brand-violet-700 dark:text-brand-violet-300 hover:bg-surface-subtle'
                        : 'text-foreground-secondary hover:text-foreground hover:bg-surface-subtle'
                    )}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        </Drawer>

        {/* Main Content Workspace Column */}
        <div className="flex-1 flex flex-col min-w-0 pb-20 md:pb-0">
          <TopNavbar onToggleMobileMenu={() => setMobileMenuOpen(true)} />

          <div className="flex-1 flex flex-col xl:flex-row min-w-0">
            <main
              id="main-content"
              className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full min-w-0"
            >
              {children}
            </main>

            {rightAside && (
              <aside className="w-full xl:w-80 p-4 sm:p-6 border-t xl:border-t-0 xl:border-s border-surface-border bg-surface-base/50 shrink-0">
                {rightAside}
              </aside>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Bottom Navigation */}
      <MobileBottomNav />
    </div>
  );
}
