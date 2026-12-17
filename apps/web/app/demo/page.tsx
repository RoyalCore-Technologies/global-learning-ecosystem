'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useDemoMode } from '@/lib/demo/demo-context';
import { useI18n } from '@/lib/i18n';
import {
  Sparkles,
  Globe,
  LayoutDashboard,
  GraduationCap,
  ShieldCheck,
  ArrowRight,
  CheckCircle2,
  Compass,
} from 'lucide-react';

export default function DemoTourPage() {
  const router = useRouter();
  const { enableDemoMode } = useDemoMode();
  const { language, setLanguage } = useI18n();

  const isDemoDisabled = process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE === 'false';

  useEffect(() => {
    if (isDemoDisabled) {
      router.replace('/');
      return;
    }
    enableDemoMode();
  }, [enableDemoMode, isDemoDisabled, router]);

  if (isDemoDisabled) {
    return null;
  }

  const steps = [
    {
      num: '1',
      title: 'Multilingual Inclusivity (NEP 2020)',
      description:
        'Switch the platform instantly between English, Hindi (हिन्दी), and Telugu (తెలుగు). Demonstrates how technical learning is unlocked for vernacular medium students.',
      action: (
        <div className="flex flex-wrap gap-2 mt-3">
          <Button
            size="sm"
            variant={language === 'hi' ? 'primary' : 'outline'}
            onClick={() => setLanguage('hi')}
          >
            हिन्दी (Hindi)
          </Button>
          <Button
            size="sm"
            variant={language === 'te' ? 'primary' : 'outline'}
            onClick={() => setLanguage('te')}
          >
            తెలుగు (Telugu)
          </Button>
          <Button
            size="sm"
            variant={language === 'en' ? 'primary' : 'outline'}
            onClick={() => setLanguage('en')}
          >
            English
          </Button>
        </div>
      ),
      icon: Globe,
      color: 'text-brand-cyan-600 dark:text-brand-cyan-400',
    },
    {
      num: '2',
      title: 'Learner Dashboard & Visual Progress Rings',
      description:
        'Inspect the student dashboard for Aarav Sharma showing active course enrollment progress visualized with responsive CircularProgress meters and SM-2 Concept Mastery Badges.',
      actionTitle: 'Open Dashboard',
      link: '/dashboard',
      icon: LayoutDashboard,
      color: 'text-brand-600 dark:text-brand-400',
    },
    {
      num: '3',
      title: 'Science & Technology Course Curriculum',
      description:
        'Explore curated science tracks: Foundations of AI & Logic, Physics Mechanics & Dynamics, and Distributed Consensus Protocols, with complete lesson syllabus hierarchies.',
      actionTitle: 'Explore Courses',
      link: '/courses',
      icon: GraduationCap,
      color: 'text-emerald-600 dark:text-emerald-400',
    },
    {
      num: '4',
      title: 'Cognitive AI Scaffolding (Anti-Cheating Socratic Tutor)',
      description:
        'Interact with the offline Socratic AI companion. Ask about Rayleigh scattering (why the sky is blue / Raman effect), Raft consensus, or Photosynthesis.',
      actionTitle: 'Open AI Assistant',
      link: '/ai-assistant',
      icon: Sparkles,
      color: 'text-brand-violet-600 dark:text-brand-violet-400',
    },
    {
      num: '5',
      title: 'Child Safety & Guardian Supervision Architecture',
      description:
        'Demonstrate COPPA and DPDP compliant parental consent controls, approved educator registries, and automatic PII redaction for underage learners.',
      actionTitle: 'View Guardian Portal',
      link: '/guardian',
      icon: ShieldCheck,
      color: 'text-rose-600 dark:text-rose-400',
    },
  ];

  return (
    <AppShell>
      <div className="max-w-5xl mx-auto space-y-8 py-4">
        {/* Exhibition Header */}
        <div className="relative overflow-hidden rounded-3xl border border-blue-200 dark:border-indigo-500/30 bg-gradient-to-br from-blue-50 via-surface-card to-violet-50 dark:from-indigo-950/80 dark:via-surface-elevated dark:to-violet-950/60 p-6 sm:p-10 shadow-sm">
          <div className="relative z-10 space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-blue-200 bg-white/80 text-brand-700 dark:border-indigo-400/30 dark:bg-indigo-950/70 dark:text-indigo-300 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5" />
              Rashtriya Bal Vaigyanik Pradarshani (RSBVP) 2026 Showcase
            </div>

            <h1 className="text-2xl sm:text-4xl lg:text-5xl font-extrabold text-foreground tracking-tight leading-tight">
              Learnova &middot;{' '}
              <span className="bg-gradient-to-r from-brand-600 via-brand-violet-600 to-brand-cyan-600 bg-clip-text text-transparent">
                Student Demonstration Tour
              </span>
            </h1>

            <p className="text-sm sm:text-base text-foreground-secondary max-w-3xl leading-relaxed">
              Welcome, respected judges and educators. This demonstration environment runs entirely offline
              on local fixtures and academic synthesis engines. Real production code, security policies, and
              multilingual architecture are actively running.
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <Link href="/dashboard">
                <Button size="lg" rightIcon={<ArrowRight className="w-4 h-4 rtl:rotate-180" />}>
                  Begin Tour &rarr; Dashboard
                </Button>
              </Link>
              <Button
                size="lg"
                variant="outline"
                onClick={() => router.push('/ai-assistant')}
                leftIcon={<Sparkles className="w-4 h-4 text-brand-violet-600 dark:text-brand-violet-400" />}
              >
                Launch AI Companion
              </Button>
            </div>
          </div>
        </div>

        {/* Guided Steps Grid */}
        <div className="space-y-4">
          <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
            <Compass className="w-5 h-5 text-primary" />
            5 Key Evaluator Demonstration Stations
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {steps.map((step) => {
              const Icon = step.icon;
              return (
                <Card
                  key={step.num}
                  className="border-surface-border hover:border-primary/40 transition-colors"
                >
                  <CardHeader className="pb-3 border-b-0">
                    <div className="flex items-center justify-between">
                      <span className="w-7 h-7 rounded-full bg-surface-subtle border border-surface-border flex items-center justify-center text-xs font-bold text-primary">
                        {step.num}
                      </span>
                      <Icon className={`w-5 h-5 ${step.color}`} />
                    </div>
                    <CardTitle className="text-base text-foreground mt-2">{step.title}</CardTitle>
                    <CardDescription className="text-xs text-muted-foreground leading-relaxed">
                      {step.description}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="pt-0">
                    {step.action}
                    {step.link && (
                      <Link href={step.link} className="inline-block mt-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          rightIcon={<ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />}
                        >
                          {step.actionTitle}
                        </Button>
                      </Link>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>

        {/* Scientific Integrity Disclosure */}
        <div className="p-4 rounded-2xl border border-surface-border bg-surface-card text-xs text-muted-foreground space-y-1">
          <div className="font-semibold text-foreground flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            Academic Honesty &amp; Data Disclosure
          </div>
          <p>
            All student profiles (Aarav Sharma), parent contacts, and course enrollments displayed in this
            tour are fictional demonstration records. AI interactions run on local Socratic synthesis with zero
            cloud dependencies. Production database and credential rules remain fail-closed.
          </p>
        </div>
      </div>
    </AppShell>
  );
}
