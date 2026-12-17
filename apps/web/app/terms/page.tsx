import type { Metadata } from 'next';
import Link from 'next/link';
import { LearnovaLogo } from '@/components/brand/learnova-logo';

export const metadata: Metadata = {
  title: 'Terms of Service',
  description: 'Learnova terms of service, academic integrity, and safety standards.',
};

export default function TermsPage() {
  return (
    <main id="main-content" className="min-h-screen bg-surface-secondary px-4 py-12">
      <div className="mx-auto max-w-3xl space-y-6 rounded-2xl border border-surface-border bg-surface-card p-6 sm:p-10 shadow-sm">
        <div className="flex items-center justify-between">
          <Link href="/" className="inline-flex items-center gap-2">
            <LearnovaLogo size="sm" showTagline={false} />
          </Link>
          <Link href="/privacy" className="text-sm font-medium text-brand-600 hover:underline">
            Privacy Policy
          </Link>
        </div>

        <div className="rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
          <strong>Pre-Launch Draft Notice:</strong> These terms require formal review and approval by
          qualified legal counsel and authorized company leadership before public launch.
        </div>

        <div className="space-y-2">
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Terms of Service</h1>
          <p className="text-sm text-muted-foreground">
            Rules governing use of the Learnova learning platform, communities, and tools.
          </p>
        </div>

        <section className="space-y-2 text-sm text-foreground/90 leading-relaxed">
          <h2 className="text-lg font-semibold text-foreground">1. Acceptable Use &amp; Safety</h2>
          <p>
            Users must respect academic integrity, community guidelines, and child-safety
            protections. Harassment, grooming attempts, malware uploads, and abuse of interactive
            sandboxes are strictly prohibited and subject to moderation and account suspension.
          </p>
        </section>

        <section className="space-y-2 text-sm text-foreground/90 leading-relaxed">
          <h2 className="text-lg font-semibold text-foreground">2. Monetization &amp; Payouts</h2>
          <p>
            Creator payouts remain disabled until all required provider, KYC, tax, and legal
            approvals are completed.
          </p>
        </section>

        <section className="space-y-2 text-sm text-foreground/90 leading-relaxed">
          <h2 className="text-lg font-semibold text-foreground">3. Support &amp; Contact</h2>
          <p>
            For platform support or policy questions, contact{' '}
            <span className="font-mono">support@learnova.edu</span> (pre-launch placeholder).
          </p>
        </section>
      </div>
    </main>
  );
}
