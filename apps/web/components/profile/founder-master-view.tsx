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
  Award,
  BookOpen,
  Calendar,
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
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
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* 1. Founder Vision & Philosophy Hero Card */}
      <div className="relative overflow-hidden rounded-2xl border border-brand-indigo-500/30 bg-gradient-to-br from-surface-card via-surface-elevated/70 to-surface-card p-6 md:p-8 shadow-2xl">
        <div className="absolute top-0 right-0 w-96 h-96 bg-brand-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-80 h-80 bg-brand-cyan-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            <div className="relative">
              <Avatar
                src={founder.avatar_url || undefined}
                name={founder.display_name}
                size="xl"
                className="ring-4 ring-brand-indigo-500/40 shadow-xl"
              />
              <span className="absolute -bottom-1 -right-1 bg-emerald-500 text-white p-1 rounded-full ring-2 ring-surface-base" title="Verified Founder">
                <ShieldCheck className="w-4 h-4" />
              </span>
            </div>
            <div>
              <div className="flex items-center gap-3 flex-wrap">
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                  {founder.display_name}
                </h1>
                <Badge variant="outline" className="border-brand-cyan-500/40 bg-brand-cyan-950/40 text-brand-cyan-300 font-semibold px-2.5 py-0.5 text-xs flex items-center gap-1.5 shadow-sm">
                  <Sparkles className="w-3.5 h-3.5 text-brand-cyan-400" />
                  {founder.founder_badge || 'Ecosystem Architect'}
                </Badge>
              </div>
              <p className="text-sm text-slate-300 mt-1 font-medium">
                @{founder.username} &bull; {founder.headline || 'Founder & Lead Architect'}
              </p>
              <div className="flex items-center gap-2 mt-2 text-xs text-slate-400">
                <Globe className="w-3.5 h-3.5 text-slate-400" />
                <span>Global Learning Ecosystem &bull; Rashtriya Bal Vaigyanik Pradarshani 2026</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link href="/demo">
              <Button size="sm" variant="ai" className="shadow-md">
                <Compass className="w-3.5 h-3.5 mr-1.5" />
                Explore RSBVP Tour
              </Button>
            </Link>
          </div>
        </div>

        {/* Vision Statement Quote */}
        <div className="mt-6 pt-6 border-t border-surface-border/60">
          <div className="flex items-start gap-3">
            <Quote className="w-6 h-6 text-brand-indigo-400 shrink-0 mt-0.5 opacity-70" />
            <div>
              <p className="text-base sm:text-lg italic text-slate-200 font-serif leading-relaxed">
                &ldquo;{founder.vision_statement || 'Where Knowledge Connects — Democratizing rigorous STEM education worldwide through multilingual accessibility, cognitive scaffolding, and offline-first resilience.'}&rdquo;
              </p>
              <p className="text-xs text-brand-indigo-300 mt-2 font-mono uppercase tracking-wider">
                &mdash; Founder Vision & Architecture Thesis
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Core Pillars Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="border-surface-border/70 bg-surface-card/60 hover:border-brand-indigo-500/40 transition-colors">
          <CardHeader className="pb-2">
            <div className="w-9 h-9 rounded-xl bg-brand-indigo-500/10 flex items-center justify-center text-brand-indigo-400 mb-2">
              <Cpu className="w-5 h-5" />
            </div>
            <CardTitle className="text-sm font-semibold text-white">Socratic Pedagogical AI</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-300 leading-relaxed">
            Pioneering inquiry-based cognitive guidance that avoids shortcut answers, decomposing advanced scientific questions into first-principles derivations.
          </CardContent>
        </Card>

        <Card className="border-surface-border/70 bg-surface-card/60 hover:border-brand-cyan-500/40 transition-colors">
          <CardHeader className="pb-2">
            <div className="w-9 h-9 rounded-xl bg-brand-cyan-500/10 flex items-center justify-center text-brand-cyan-400 mb-2">
              <Globe className="w-5 h-5" />
            </div>
            <CardTitle className="text-sm font-semibold text-white">Multilingual Inclusivity</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-300 leading-relaxed">
            Ensuring foundational STEM concepts are accessible in regional Indian languages (Hindi, Telugu) alongside global languages, with complete dictionary parity.
          </CardContent>
        </Card>

        <Card className="border-surface-border/70 bg-surface-card/60 hover:border-emerald-500/40 transition-colors">
          <CardHeader className="pb-2">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-400 mb-2">
              <Layers className="w-5 h-5" />
            </div>
            <CardTitle className="text-sm font-semibold text-white">Offline Resilience</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-300 leading-relaxed">
            Constructed with a fail-closed offline interceptor enabling schools and exhibition booths without internet to explore complete STEM curricula.
          </CardContent>
        </Card>
      </div>

      {/* 3. Evidence-Backed Project Milestones */}
      <Card className="border-surface-border/80 bg-surface-card/80">
        <CardHeader className="border-b border-surface-border/60 pb-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Target className="w-5 h-5 text-brand-indigo-400" />
              <CardTitle className="text-base font-semibold text-white">
                Platform Architecture Milestones & Verifiable Evidence
              </CardTitle>
            </div>
            <Badge variant="outline" className="text-xs font-mono">
              {milestones.length} Verified Milestones
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="pt-6">
          <div className="relative pl-6 border-l-2 border-brand-indigo-500/30 space-y-6">
            {milestones.map((ms) => (
              <div key={ms.id} className="relative group">
                <span className="absolute -left-[31px] top-1 w-3.5 h-3.5 rounded-full bg-brand-indigo-500 ring-4 ring-surface-base" />
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-bold text-white group-hover:text-brand-cyan-300 transition-colors">
                      {ms.title}
                    </h3>
                    {ms.badge && (
                      <Badge variant="outline" className="text-[10px] bg-surface-elevated text-slate-300 px-1.5 py-0 border-surface-border">
                        {ms.badge}
                      </Badge>
                    )}
                  </div>
                  <span className="text-xs font-mono text-slate-400 shrink-0">
                    {ms.date}
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {ms.description}
                </p>
                {ms.evidence_url && (
                  <Link
                    href={ms.evidence_url}
                    className="inline-flex items-center gap-1 text-xs text-brand-cyan-400 hover:text-brand-cyan-300 font-medium mt-1.5"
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

      {/* 4. Publications & Research Papers */}
      <Card className="border-surface-border/80 bg-surface-card/80">
        <CardHeader className="border-b border-surface-border/60 pb-4">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-brand-cyan-400" />
            <CardTitle className="text-base font-semibold text-white">
              Architectural Whitepapers & Technical Monographs
            </CardTitle>
          </div>
        </CardHeader>
        <CardContent className="pt-4 divide-y divide-surface-border/40">
          {publications.map((pub) => (
            <div key={pub.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <FileText className="w-4 h-4 text-brand-indigo-400 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-xs sm:text-sm font-semibold text-white hover:text-brand-cyan-300 transition-colors">
                    {pub.title}
                  </h4>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {pub.venue} &bull; <span className="font-mono">{pub.year}</span>
                  </p>
                </div>
              </div>
              {pub.url && (
                <Link
                  href={pub.url}
                  className="inline-flex items-center gap-1 text-xs text-brand-cyan-400 hover:underline shrink-0"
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