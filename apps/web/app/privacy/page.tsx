import type { Metadata } from 'next';
import Link from 'next/link';
import { LearnovaLogo } from '@/components/brand/learnova-logo';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description: 'Learnova privacy, child-safety, data export, and account deletion practices.',
};

export default function PrivacyPage() {
  return (
    <main id="main-content" className="min-h-screen bg-surface-secondary px-4 py-12">
      <div className="mx-auto max-w-3xl space-y-6 rounded-2xl border border-surface-border bg-surface-card p-6 sm:p-10 shadow-sm">
        <div className="flex items-center justify-between">
          <Link href="/" className="inline-flex items-center gap-2">
            <LearnovaLogo size="sm" showTagline={false} />
          </Link>
          <Link href="/terms" className="text-sm font-medium text-brand-600 hover:underline">
            Terms of Service
          </Link>
        </div>

        <div className="rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
          <strong>Pre-Launch Draft Notice:</strong> This privacy notice requires formal review and
          approval by qualified legal counsel and authorized company leadership before public launch.
        </div>

        <div className="space-y-2">
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Privacy Policy</h1>
          <p className="text-sm text-muted-foreground">
            Learnova is designed with privacy-first defaults, strict minor safeguards, and
            user-controlled data portability.
          </p>
        </div>

        <section className="space-y-2 text-sm text-foreground/90 leading-relaxed">
          <h2 className="text-lg font-semibold text-foreground">1. Data We Collect</h2>
          <p>
            Account registration collects only essential profile and age-bracket classification data
            needed to enforce age-appropriate learning and safety protections. Government IDs,
            unnecessary location data, and sensitive personal documents are not collected.
          </p>
        </section>

        <section className="space-y-2 text-sm text-foreground/90 leading-relaxed">
          <h2 className="text-lg font-semibold text-foreground">2. Child &amp; Teen Safety</h2>
          <p>
            Minor accounts enforce restricted private messaging, bidirectional blocking, guardian
            consent workflows, and suppressed public contact metadata.
          </p>
        </section>

        <section className="space-y-2 text-sm text-foreground/90 leading-relaxed">
          <h2 className="text-lg font-semibold text-foreground">3. Export, Deletion &amp; Contact</h2>
          <p>
            Authenticated users can export their account data from{' '}
            <Link href="/settings" className="text-brand-600 hover:underline">
              Settings
            </Link>{' '}
            or submit an account deletion request with a 30-day cooling-off window. For privacy or
            child-safety inquiries, contact the designated privacy/safety team at{' '}
            <span className="font-mono">safety@learnova.edu</span> (staging/pre-launch placeholder).
          </p>
        </section>
      </div>
    </main>
  );
}
