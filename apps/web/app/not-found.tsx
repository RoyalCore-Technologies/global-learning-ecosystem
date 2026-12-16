'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { LearnovaLogo } from '@/components/brand/learnova-logo';
import { useI18n } from '@/lib/i18n';

export default function NotFound() {
  const { t } = useI18n();

  return (
    <div className="min-h-screen flex items-center justify-center bg-surface-secondary px-4 py-12">
      <div className="max-w-md w-full text-center space-y-6 rounded-2xl border border-surface-border bg-surface-card p-8 shadow-sm">
        <div className="flex justify-center">
          <LearnovaLogo size="sm" showTagline={false} />
        </div>
        <div className="w-16 h-16 bg-blue-50 text-brand-600 border border-blue-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-500/30 rounded-2xl flex items-center justify-center mx-auto text-2xl font-bold">
          404
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {t('notFound.title')}
          </h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            {t('notFound.description')}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link href="/">
            <Button variant="primary" size="md">
              {t('notFound.returnHome')}
            </Button>
          </Link>
          <Link href="/explore">
            <Button variant="outline" size="md">
              {t('notFound.browseFeed')}
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
