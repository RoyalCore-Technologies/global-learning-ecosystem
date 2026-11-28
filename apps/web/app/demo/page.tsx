'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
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
  Users,
  Compass,
  Play,
  RotateCcw,
} from 'lucide-react';

export default function DemoTourPage() {
  const router = useRouter();
  const { isDemoMode, enableDemoMode, disableDemoMode, student } = useDemoMode();
  const { language, setLanguage } = useI18n();

  // Auto-activate demo mode when visiting this exhibition tour page
  useEffect(() => {
    enableDemoMode();
  }, [enableDemoMode]);

  const steps = [
    {
      num: '1',
      title: 'Multilingual Inclusivity (NEP 2020)',
      description:
        'Switch the platform instantly between English, Hindi (हिन्दी), and Telugu (తెలుగు). Demonstrates how technical learning is unlocked for vernacular medium students.',
      actionTitle: 'Test Hindi / Telugu Switch',
      action: (
        <div className="flex gap-2 mt-3">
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
      color: 'text-brand-cyan-400',
    },
    {
      num: '2',
      title: 'Learner Dashboard & Visual Progress Rings',
      description:
        'Inspect the student dashboard for Aarav Sharma showing active course enrollment progress (75% on AI Logic, 33% on Physics) visualized with responsive CircularProgress meters and SM-2 Concept Mastery Badges.',
      actionTitle: 'Open Dashboard',
      link: '/dashboard',
      icon: LayoutDashboard,
      color: 'text-brand-indigo-400',
    },
    {
      num: '3',
      title: 'Science & Technology Course Curriculum',
      description:
        'Explore three curated science tracks: Foundations of AI & Logic, Physics Mechanics & Dynamics, and Distributed Consensus Protocols, with complete lesson syllabus hierarchies.',
      actionTitle: 'Explore Courses',
      link: '/courses',
      icon: GraduationCap,
      color: 'text-emerald-400',
    },
    {
      num: '4',
      title: 'Cognitive AI Scaffolding (Anti-Cheating Socratic Tutor)',
      description:
        'Interact with the offline Socratic AI companion. Ask about Rayleigh scattering (why the sky is blue / Raman effect), Raft consensus, or Photosynthesis. The AI breaks down concepts step-by-step with peer-reviewed citations.',
      actionTitle: 'Open AI Assistant',
      link: '/ai-assistant',
      icon: Sparkles,
      color: 'text-brand-violet-400',
    },
    {
      num: '5',
      title: 'Child Safety & Guardian Supervision Architecture',
      description:
        'Demonstrate COPPA and DPDP compliant parental consent controls, approved educator registries, and automatic PII redaction for underage learners.',
      actionTitle: 'View Guardian Portal',
      link: '/guardian',
      icon: ShieldCheck,
      color: 'text-rose-400',
    },
  ];

  return (
    <AppShell>
      <div className="max-w-5xl mx-auto space-y-8 py-4">
        {/* Exhibition Header */}
        <div className="relative overflow-hidden rounded-3xl border border-brand-indigo-500/30 bg-gradient-to-br from-brand-indigo-950/80 via-surface-elevated to-brand-violet-950/60 p-8 sm:p-10 shadow-2xl">
          <div className="relative z-10 space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-brand-indigo-400/30 bg-brand-indigo-950/70 text-brand-indigo-300 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5 text-brand-indigo-400" />
              Rashtriya Bal Vaigyanik Pradarshani (RSBVP) 2026 Showcase
            </div>

            <h1 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight leading-tight">
              Learnova &middot;{' '}
              <span className="bg-gradient-to-r from-brand-indigo-400 via-brand-violet-400 to-brand-cyan-400 bg-clip-text text-transparent">
                Student Demonstration Tour
              </span>
            </h1>

            <p className="text-sm sm:text-base text-slate-300 max-w-3xl leading-relaxed">
              Welcome, respected judges and educators. This demonstration environment runs entirely offline
              on local fixtures and academic synthesis engines. Real production code, security policies, and
              multilingual architecture are actively running.
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-4">
              <Link href="/dashboard">
                <Button size="lg" className="bg-brand-indigo-600 hover:bg-brand-indigo-500" rightIcon={<ArrowRight className="w-4 h-4" />}>
                  Begin Tour &rarr; Dashboard
                </Button>
              </Link>
              <Button
                size="lg"
                variant="outline"
                onClick={() => router.push('/ai-assistant')}
                leftIcon={<Sparkles className="w-4 h-4 text-brand-violet-400" />}
              >
                Launch AI Companion
              </Button>
            </div>
          </div>
        </div>

        {/* Guided Steps Grid */}
        <div className="space-y-4">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Compass className="w-5 h-5 text-brand-indigo-400" />
            5 Key Evaluator Demonstration Stations
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {steps.map((step) => {
              const Icon = step.icon;
              return (
                <Card key={step.num} className="border-surface-border bg-surface-base/90 hover:border-brand-indigo-500/40 transition-colors">
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <span className="w-7 h-7 rounded-full bg-surface-elevated border border-surface-border flex items-center justify-center text-xs font-bold text-brand-indigo-400">
                        {step.num}
                      </span>
                      <Icon className={`w-5 h-5 ${step.color}`} />
                    </div>
                    <CardTitle className="text-base text-white mt-2">{step.title}</CardTitle>
                    <CardDescription className="text-xs text-slate-400 leading-relaxed">
                      {step.description}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="pt-0">
                    {step.action}
                    {step.link && (
                      <Link href={step.link} className="inline-block mt-2">
                        <Button size="sm" variant="secondary" rightIcon={<ArrowRight className="w-3.5 h-3.5" />}>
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
        <div className="p-4 rounded-2xl border border-surface-border bg-surface-elevated/40 text-xs text-slate-400 space-y-1">
          <div className="font-semibold text-slate-300 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            Academic Honesty & Data Disclosure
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
