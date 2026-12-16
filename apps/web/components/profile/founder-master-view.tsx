'use client';

import React from 'react';
import Link from 'next/link';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Avatar } from '@/components/ui/avatar';
import type { FounderProfile, FounderMilestone, FounderPublication } from '@platform/types';
import {
  Sparkles,
  BookOpen,
  ExternalLink,
  ShieldCheck,
  Cpu,
  Layers,
  Globe,
  Quote,
  Target,
  FileText,
  Compass,
} from 'lucide-react';

interface FounderMasterViewProps {
  founder: FounderProfile;
}

export function FounderMasterView({ founder }: FounderMasterViewProps) {
  const milestones: FounderMilestone[] = founder.milestones || [
    {
      id: 'ms-rsbvp-2026',
      title: 'RSBVP National Science Exhibition Qualification',
      date: 'November 2026',
      description:
        'Developed and demonstrated Learnova offline-capable multilingual learning architecture for secondary STEM scholars.',
      category: 'EXHIBITION',
      badge: 'National Finalist',
      evidence_url: '/demo',
    },
    {
      id: 'ms-p4-i18n',
      title: 'Global Multilingual Localization Engine (P4)',
      date: 'November 2026',
      description:
        'Engineered 10-language dictionary key parity, RTL Arabic typography, and cross-session isolation guarantees.',
      category: 'ARCHITECTURE',
      badge: 'Production Grade',
      evidence_url: '/',
    },
    {
      id: 'ms-p1-webhooks',
      title: 'Durable Webhook Ingestion & Financial Security (P1)',
      date: 'November 2026',
      description:
        'Implemented database-level idempotent webhook inbox RPC and raw-body byte buffer verification across Stripe, Lemon Squeezy, and Razorpay.',
      category: 'COMPLIANCE',
      badge: 'Financial Grade',
    },
    {
      id: 'ms-sm2-adaptive',
      title: 'Adaptive SM-2 Spaced Repetition Cognitive Engine',
      date: 'October 2026',
      description:
        'Designed SuperMemo-2 mathematical mastery intervals and knowledge-gap graph tracking for secondary science curricula.',
      category: 'RESEARCH',
      badge: 'Pedagogy Lead',
      evidence_url: '/dashboard',
    },
    {
      id: 'ms-child-safety',
      title: 'DPDP & COPPA Guardian Supervision Architecture (P3)',
      date: 'September 2026',
      description:
        'Constructed granular parental consent scoping, PII redaction filters, and verified educator communication nexus.',
      category: 'COMPLIANCE',
      badge: 'Child Safety First',
      evidence_url: '/guardian',
    },
  ];

  const publications: FounderPublication[] = founder.publications || [
    {
      id: 'pub-socratic-scaffolding',
      title: 'Socratic Cognitive Scaffolding in Multilingual Secondary STEM Education',
      year: 2026,
      venue: 'Learnova Engineering Architecture Series (Project Technical Monograph)',
      url: '/courses/foundations-of-artificial-intelligence-and-logic',
    },
    {
      id: 'pub-resilient-inbox',
      title: 'Formal Invariants for Resilient Distributed Ingestion in Global Educational Platforms',
      year: 2026,
      venue: 'Learnova Systems Architecture Whitepaper (Internal Technical Report)',
      url: '/courses/distributed-computing-and-consensus-protocols',
    },
  ];

  return (
    <div className="space-y-8 animate-fade-in">
      <div className="relative overflow-hidden rounded-2xl border border-blue-200 dark:border-indigo-500/30 bg-gradient-to-br from-blue-50 via-surface-card to-surface-card dark:from-surface-card dark:via-surface-elevated/70 dark:to-surface-card p-6 md:p-8 shadow-sm">
        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            <div className="relative">
              <Avatar
                src={founder.avatar_url || undefined}
                name={founder.display_name}
                size="xl"
                className="ring-4 ring-primary/30 shadow-md"
              />
              <span
                className="absolute -bottom-1 -end-1 bg-emerald-600 text-white p-1 rounded-full ring-2 ring-surface-base"
                title="Verified Founder"
              >
                <ShieldCheck className="w-4 h-4" />
              </span>
            </div>
            <div>
              <div className="flex items-center gap-3 flex-wrap">
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                  {founder.display_name}
                </h2>
                <Badge variant="default" className="font-semibold px-2.5 py-0.5 text-xs flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  {founder.founder_badge || 'Ecosystem Architect'}
                </Badge>
              </div>
              <p className="text-sm text-foreground-secondary mt-1 font-medium">
                @{founder.username} &bull; {founder.headline || 'Founder & Lead Architect'}
              </p>
              <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
                <Globe className="w-3.5 h-3.5" />
                <span>Global Learning Ecosystem &bull; Rashtriya Bal Vaigyanik Pradarshani 2026</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link href="/demo">
              <Button size="sm" variant="ai">
                <Compass className="w-3.5 h-3.5 me-1.5" />
                Explore RSBVP Tour
              </Button>
            </Link>
          </div>
        </div>

        <div className="mt-6 pt-6 border-t border-surface-border">
          <div className="flex items-start gap-3">
            <Quote className="w-6 h-6 text-primary shrink-0 mt-0.5 opacity-70" />
            <div>
              <p className="text-base sm:text-lg italic text-foreground font-serif leading-relaxed">
                &ldquo;
                {founder.vision_statement ||
                  'Where Knowledge Connects — Democratizing rigorous STEM education worldwide through multilingual accessibility, cognitive scaffolding, and offline-first resilience.'}
                &rdquo;
              </p>
              <p className="text-xs text-primary mt-2 font-mono uppercase tracking-wider">
                &mdash; Founder Vision &amp; Architecture Thesis
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-2 border-b-0">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-primary dark:bg-indigo-500/10 flex items-center justify-center mb-2">
              <Cpu className="w-5 h-5" />
            </div>
            <CardTitle className="text-sm font-semibold text-foreground">
              Socratic Pedagogical AI
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-foreground-secondary leading-relaxed pt-0">
            Pioneering inquiry-based cognitive guidance that avoids shortcut answers, decomposing advanced scientific questions into first-principles derivations.
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2 border-b-0">
            <div className="w-9 h-9 rounded-xl bg-cyan-50 text-brand-cyan-600 dark:bg-cyan-500/10 dark:text-brand-cyan-400 flex items-center justify-center mb-2">
              <Globe className="w-5 h-5" />
            </div>
            <CardTitle className="text-sm font-semibold text-foreground">
              Multilingual Inclusivity
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-foreground-secondary leading-relaxed pt-0">
            Ensuring foundational STEM concepts are accessible in regional Indian languages (Hindi, Telugu) alongside global languages, with complete dictionary parity.
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2 border-b-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400 flex items-center justify-center mb-2">
              <Layers className="w-5 h-5" />
            </div>
            <CardTitle className="text-sm font-semibold text-foreground">
              Offline Resilience
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-foreground-secondary leading-relaxed pt-0">
            Constructed with an exhibition demo interceptor enabling schools and offline booths to explore structured STEM curricula cleanly.
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Target className="w-5 h-5 text-primary" />
              <CardTitle className="text-base font-semibold text-foreground">
                Platform Architecture Milestones &amp; Verifiable Evidence
              </CardTitle>
            </div>
            <Badge variant="outline" className="text-xs font-mono">
              {milestones.length} Verified Milestones
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="pt-6">
          <div className="relative ps-6 border-s-2 border-primary/30 space-y-6">
            {milestones.map((ms) => (
              <div key={ms.id} className="relative group">
                <span className="absolute -start-[31px] top-1 w-3.5 h-3.5 rounded-full bg-primary ring-4 ring-surface-card" />
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-bold text-foreground group-hover:text-primary transition-colors">
                      {ms.title}
                    </h3>
                    {ms.badge && (
                      <Badge variant="secondary" className="text-[10px]">
                        {ms.badge}
                      </Badge>
                    )}
                  </div>
                  <span className="text-xs font-mono text-muted-foreground shrink-0">{ms.date}</span>
                </div>
                <p className="text-xs text-foreground-secondary leading-relaxed">
                  {ms.description}
                </p>
                {ms.evidence_url && (
                  <Link
                    href={ms.evidence_url}
                    className="inline-flex items-center gap-1 text-xs text-primary hover:underline font-medium mt-1.5"
                  >
                    <span>Inspect Live Station / Route</span>
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                )}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-4">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-brand-cyan-600 dark:text-brand-cyan-400" />
            <CardTitle className="text-base font-semibold text-foreground">
              Architectural Whitepapers &amp; Technical Monographs
            </CardTitle>
          </div>
        </CardHeader>
        <CardContent className="pt-4 divide-y divide-surface-border">
          {publications.map((pub) => (
            <div
              key={pub.id}
              className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div className="flex items-start gap-2.5">
                <FileText className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-xs sm:text-sm font-semibold text-foreground">
                    {pub.title}
                  </h4>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {pub.venue} &bull; <span className="font-mono">{pub.year}</span>
                  </p>
                </div>
              </div>
              {pub.url && (
                <Link
                  href={pub.url}
                  className="inline-flex items-center gap-1 text-xs text-primary hover:underline shrink-0"
                >
                  <span>Inspect Architecture</span>
                  <ExternalLink className="w-3 h-3" />
                </Link>
              )}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
