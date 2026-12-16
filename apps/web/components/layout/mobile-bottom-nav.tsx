'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { useI18n } from '@/lib/i18n';
import { LayoutDashboard, Compass, GraduationCap, Users, Sparkles } from 'lucide-react';

export function MobileBottomNav() {
  const pathname = usePathname();
  const { t } = useI18n();

  const navItems = [
    {
      label: t('nav.explore'),
      href: '/explore',
      icon: Compass,
    },
    {
      label: t('nav.courses'),
      href: '/courses',
      icon: GraduationCap,
    },
    {
      label: t('nav.aiAssistant'),
      href: '/ai-assistant',
      icon: Sparkles,
      isAi: true,
    },
    {
      label: t('nav.communities'),
      href: '/communities',
      icon: Users,
    },
    {
      label: t('nav.dashboard'),
      href: '/dashboard',
      icon: LayoutDashboard,
    },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-30 flex items-center justify-around h-16 border-t border-surface-border bg-surface-base/95 backdrop-blur-md px-1"
    >
      {navItems.map((item) => {
        const isActive =
          pathname === item.href ||
          (item.href !== '/dashboard' && pathname.startsWith(`${item.href}/`));
        const Icon = item.icon;

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive ? 'page' : undefined}
            className={cn(
              'flex flex-col items-center justify-center flex-1 min-w-0 h-full py-1 px-1 text-[10px] font-medium transition-colors select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary',
              isActive
                ? item.isAi
                  ? 'text-brand-violet-600 dark:text-brand-violet-400 font-bold'
                  : 'text-primary font-bold'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <div
              className={cn(
                'flex items-center justify-center p-1.5 rounded-lg transition-transform',
                isActive &&
                  (item.isAi
                    ? 'bg-violet-50 dark:bg-brand-violet-950/60'
                    : 'bg-blue-50 dark:bg-indigo-950/60')
              )}
            >
              <Icon className="w-5 h-5" aria-hidden="true" />
            </div>
            <span className="mt-0.5 truncate max-w-full">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
