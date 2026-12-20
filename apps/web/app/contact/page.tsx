import type { Metadata } from 'next';
import Link from 'next/link';
import { LearnovaLogo } from '@/components/brand/learnova-logo';

export const metadata: Metadata = {
  title: 'Contact',
  description: 'Contact information for Learnova support, safety, and privacy inquiries.',
};

export default function ContactPage() {
  return (
    <main id="main-content" className="min-h-screen bg-surface-secondary px-4 py-12">
      <div className="mx-auto max-w-3xl space-y-6 rounded-2xl border border-surface-border bg-surface-card p-6 sm:p-10 shadow-sm">
        <div className="flex items-center justify-between gap-4">
          <Link href="/" className="inline-flex items-center gap-2">
            <LearnovaLogo size="sm" showTagline={false} />
          </Link>
          <Link href="/support" className="text-sm font-medium text-brand-600 hover:underline">
            Support Center
          </Link>
        </div>

        <div className="rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
          <strong>Pre-Launch Notice:</strong> Email addresses below are pre-launch placeholders and
          must be replaced with verified, monitored company mailboxes before public launch.
        </div>

        <div className="space-y-2">
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Contact Learnova</h1>
          <p className="text-sm text-muted-foreground">
            Reach the appropriate team for platform support, safety concerns, or privacy inquiries.
          </p>
        </div>

        <section className="space-y-3 text-sm text-foreground/90 leading-relaxed">
          <div className="rounded-xl border border-surface-border bg-surface-elevated p-4">
            <h2 className="font-semibold text-foreground">General Support</h2>
            <p className="text-muted-foreground mt-1">
              Pre-launch contact placeholder: <code>support@learnova.edu</code>
            </p>
          </div>
          <div className="rounded-xl border border-surface-border bg-surface-elevated p-4">
            <h2 className="font-semibold text-foreground">Safety &amp; Privacy</h2>
            <p className="text-muted-foreground mt-1">
              Pre-launch contact placeholder: <code>safety@learnova.edu</code>
            </p>
          </div>
        </section>

        <div className="pt-4 border-t border-surface-border flex flex-wrap gap-4 text-xs text-muted-foreground">
          <Link href="/about" className="hover:text-foreground">About</Link>
          <Link href="/support" className="hover:text-foreground">Support</Link>
          <Link href="/privacy" className="hover:text-foreground">Privacy Policy</Link>
          <Link href="/terms" className="hover:text-foreground">Terms of Service</Link>
          <Link href="/cookies" className="hover:text-foreground">Cookie Policy</Link>
        </div>
      </div>
    </main>
  );
}
