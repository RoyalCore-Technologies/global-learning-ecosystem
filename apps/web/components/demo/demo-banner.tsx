'use client';

import React from 'react';
import Link from 'next/link';
import { useDemoMode } from '@/lib/demo/demo-context';
import { useI18n } from '@/lib/i18n';
import { Sparkles, Compass, X } from 'lucide-react';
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
      className="sticky top-0 z-40 bg-blue-50/95 dark:bg-indigo-950/95 border-b border-blue-200 dark:border-indigo-500/40 text-xs text-slate-800 dark:text-slate-200 px-4 py-2 shadow-sm backdrop-blur-md"
    >
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-wrap">
          <Badge variant="default" className="font-semibold px-2 py-0.5 text-[11px]">
            <Sparkles className="w-3 h-3 me-1" />
            RSBVP Exhibition Demo
          </Badge>
          <span className="font-medium text-slate-700 dark:text-slate-300">
            Active Student Journey: <strong className="text-slate-950 dark:text-white">Aarav Sharma</strong> (Kendriya Vidyalaya / TSMS Asifabad)
          </span>
          <span className="hidden lg:inline text-slate-500 dark:text-slate-400 text-[11px]">
            &middot; Local Academic Socratic AI &middot; Simulated Guardian Data
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 bg-white/80 dark:bg-surface-base/60 rounded-lg p-0.5 border border-blue-200 dark:border-surface-border">
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                language === 'en'
                  ? 'bg-brand-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLanguage('hi')}
              className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                language === 'hi'
                  ? 'bg-brand-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              हिन्दी
            </button>
            <button
              type="button"
              onClick={() => setLanguage('te')}
              className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                language === 'te'
                  ? 'bg-brand-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              తెలుగు
            </button>
            <button
              type="button"
              onClick={() => setLanguage('ar')}
              dir="rtl"
              className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                language === 'ar'
                  ? 'bg-brand-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              العربية
            </button>
          </div>

          <Link href="/demo">
            <Button size="sm" variant="outline" className="h-7 text-xs">
              <Compass className="w-3.5 h-3.5 me-1" />
              Tour Guide
            </Button>
          </Link>

          <button
            type="button"
            onClick={disableDemoMode}
            title="Exit Demonstration Mode"
            aria-label="Exit Demonstration Mode"
            className="p-1 rounded-md text-slate-600 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
