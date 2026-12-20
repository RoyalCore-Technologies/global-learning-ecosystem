'use client';

import React from 'react';
import Link from 'next/link';
import { LearnovaLogo } from '@/components/brand/learnova-logo';
import { PublicHeader } from '@/components/layout/public-header';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { useI18n } from '@/lib/i18n';
import {
  Compass,
  GraduationCap,
  Users,
  Sparkles,
  Video,
  ShieldCheck,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react';

export default function HomePage() {
  const { t } = useI18n();
  const ecosystems = [
    {
      title: t('nav.explore'),
      description: t('explore.subtitle'),
      icon: Compass,
      color: 'text-brand-600 dark:text-brand-400',
      badge: t('nav.explore'),
    },
    {
      title: t('courses.catalogTitle'),
      description: t('courses.catalogSubtitle'),
      icon: GraduationCap,
      color: 'text-emerald-600 dark:text-emerald-400',
      badge: t('nav.courses'),
    },
    {
      title: t('communities.title'),
      description: t('communities.subtitle'),
      icon: Users,
      color: 'text-brand-cyan-600 dark:text-brand-cyan-400',
      badge: t('nav.communities'),
    },
    {
      title: t('aiAssistant.title'),
      description: t('aiAssistant.subtitle'),
      icon: Sparkles,
      color: 'text-brand-violet-600 dark:text-brand-violet-400',
      badge: 'AI',
    },
    {
      title: t('creator.studioTitle'),
      description: t('creator.studioSubtitle'),
      icon: Video,
      color: 'text-amber-600 dark:text-amber-400',
      badge: t('nav.creator'),
    },
    {
      title: t('safety.title'),
      description: t('safety.guardianBoundaryDesc'),
      icon: ShieldCheck,
      color: 'text-rose-600 dark:text-rose-400',
      badge: t('guardian.safetyStatus'),
    },
  ];

  return (
    <div className="min-h-screen bg-surface-base text-foreground flex flex-col antialiased">
      <PublicHeader />

      {/* Hero Section */}
      <main
        id="main-content"
        className="flex-1 flex flex-col items-center justify-center px-4 sm:px-8 py-16 sm:py-24 text-center relative overflow-hidden"
      >
        <div className="relative z-10 max-w-4xl space-y-6">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full border border-blue-200 bg-blue-50 text-brand-700 dark:border-indigo-500/30 dark:bg-indigo-950/40 dark:text-indigo-300 text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t('home.badge')}</span>
          </div>

          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-foreground leading-[1.12]">
            {t('home.headlineStart')}{' '}
            <span className="block mt-2 bg-gradient-to-r from-brand-600 via-brand-violet-600 to-brand-cyan-600 bg-clip-text text-transparent">
              {t('home.headlineHighlight')}
            </span>
          </h1>

          <p className="text-base sm:text-lg text-foreground-secondary max-w-2xl mx-auto leading-relaxed">
            {t('home.subheadline')}
          </p>

          <div className="pt-4 flex flex-wrap items-center justify-center gap-3 sm:gap-4">
            <Link href="/demo">
              <Button size="lg" rightIcon={<ArrowRight className="w-4 h-4 rtl:rotate-180" />}>
                {t('home.tryDemo')}
              </Button>
            </Link>
            <Link href="/dashboard">
              <Button
                size="lg"
                variant="outline"
                leftIcon={<Sparkles className="w-4 h-4 text-primary" />}
              >
                {t('nav.dashboard')}
              </Button>
            </Link>
          </div>

          <div className="pt-6 flex flex-wrap justify-center gap-x-6 gap-y-2 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              {t('courses.independentLanguageNotice')}
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              {t('safety.legalReviewPendingNotice')}
            </span>
          </div>
        </div>

        {/* 6 Platform Ecosystems Grid */}
        <section className="relative z-10 max-w-6xl w-full mt-20 sm:mt-24 text-start space-y-6">
          <div className="text-center space-y-2">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-foreground tracking-tight">
              {t('nav.ecosystems')}
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground max-w-xl mx-auto">
              {t('home.subheadline')}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6 pt-4">
            {ecosystems.map((eco) => {
              const Icon = eco.icon;
              return (
                <Card
                  key={eco.title}
                  className="border-surface-border hover:border-primary/40 transition-all hover:shadow-md group"
                >
                  <CardHeader className="pb-3 border-b-0">
                    <div className="flex items-center justify-between">
                      <div
                        className={`p-2.5 rounded-xl bg-surface-subtle border border-surface-border ${eco.color}`}
                      >
                        <Icon className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <Badge variant="secondary" className="text-[10px]">
                        {eco.badge}
                      </Badge>
                    </div>
                    <CardTitle className="text-base text-foreground pt-3">{eco.title}</CardTitle>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <CardDescription className="text-xs text-foreground-secondary leading-relaxed">
                      {eco.description}
                    </CardDescription>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-surface-border bg-surface-secondary px-6 sm:px-12 py-8 text-xs text-muted-foreground flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <LearnovaLogo size="sm" showTagline={false} />
          <span>&copy; {new Date().getFullYear()} {t('common.appName')}</span>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-6">
          <Link href="/explore" className="hover:text-foreground transition-colors">
            {t('nav.explore')}
          </Link>
          <Link href="/courses" className="hover:text-foreground transition-colors">
            {t('nav.courses')}
          </Link>
          <Link href="/pricing" className="hover:text-foreground transition-colors">
            {t('nav.pricing')}
          </Link>
          <Link href="/about" className="hover:text-foreground transition-colors">
            About
          </Link>
          <Link href="/support" className="hover:text-foreground transition-colors">
            Support
          </Link>
          <Link href="/contact" className="hover:text-foreground transition-colors">
            Contact
          </Link>
          <Link href="/privacy" className="hover:text-foreground transition-colors">
            Privacy Policy
          </Link>
          <Link href="/terms" className="hover:text-foreground transition-colors">
            Terms of Service
          </Link>
          <Link href="/cookies" className="hover:text-foreground transition-colors">
            Cookies
          </Link>
          <Link href="/dashboard" className="hover:text-foreground transition-colors">
            {t('nav.dashboard')}
          </Link>
        </div>
      </footer>
    </div>
  );
}
