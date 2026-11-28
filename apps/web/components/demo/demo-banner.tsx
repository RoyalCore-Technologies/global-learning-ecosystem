'use client';

import React from 'react';
import Link from 'next/link';
import { useDemoMode } from '@/lib/demo/demo-context';
import { useI18n } from '@/lib/i18n';
import { Sparkles, Globe, Compass, X, Award, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export function DemoBanner() {
  const { isDemoMode, disableDemoMode } = useDemoMode();
  const { language, setLanguage } = useI18n();

  if (!isDemoMode) {
    return null;
  }

  return (
    <div
      role="region"
      aria-label="Exhibition Demonstration Notice"
      className="sticky top-0 z-50 bg-gradient-to-r from-brand-indigo-950 via-surface-elevated to-brand-violet-950 border-b border-brand-indigo-500/40 text-xs text-slate-200 px-4 py-2 shadow-lg backdrop-blur-md"
    >
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
        {/* Left: Event Branding & Fictional Data Disclosure */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <Badge variant="outline" className="border-brand-indigo-400 bg-brand-indigo-950/60 text-brand-indigo-300 font-semibold px-2 py-0.5 text-[11px]">
            <Sparkles className="w-3 h-3 me-1 text-brand-indigo-400" />
            RSBVP Exhibition Demo
          </Badge>
          <span className="text-slate-300 font-medium">
            Active Student Journey: <strong className="text-white">Aarav Sharma</strong> (Kendriya Vidyalaya / TSMS Asifabad)
          </span>
          <span className="hidden lg:inline text-slate-400 text-[11px]">
            &middot; Local Academic Socratic AI &middot; Simulated Guardian Data
          </span>
        </div>

        {/* Right: Quick Exhibition Controls */}
        <div className="flex items-center gap-2">
          {/* Quick Language Toggle */}
          <div className="flex items-center gap-1 bg-surface-base/60 rounded-lg p-0.5 border border-surface-border">
            <button
              onClick={() => setLanguage('en')}
              className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                language === 'en' ? 'bg-brand-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              EN
            </button>
            <button
              onClick={() => setLanguage('hi')}
              className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                language === 'hi' ? 'bg-brand-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              हिन्दी
            </button>
            <button
              onClick={() => setLanguage('te')}
              className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                language === 'te' ? 'bg-brand-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              తెలుగు
            </button>
          </div>

          <Link href="/demo">
            <Button size="sm" variant="outline" className="h-7 text-xs border-brand-violet-500/40 text-brand-violet-300 hover:bg-brand-violet-950/50">
              <Compass className="w-3.5 h-3.5 me-1" />
              Tour Guide
            </Button>
          </Link>

          <button
            onClick={disableDemoMode}
            title="Exit Demonstration Mode"
            aria-label="Exit Demonstration Mode"
            className="p-1 rounded-md text-slate-400 hover:text-rose-400 hover:bg-rose-950/30 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
