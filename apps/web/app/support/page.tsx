import type { Metadata } from 'next';
import Link from 'next/link';
import { LearnovaLogo } from '@/components/brand/learnova-logo';

export const metadata: Metadata = {
  title: 'Support',
  description: 'Help resources, account safety guidance, and platform support information for Learnova.',
};

export default function SupportPage() {
  return (
    <main id="main-content" className="min-h-screen bg-surface-secondary px-4 py-12">
      <div className="mx-auto max-w-3xl space-y-6 rounded-2xl border border-surface-border bg-surface-card p-6 sm:p-10 shadow-sm">
        <div className="flex items-center justify-between gap-4">
          <Link href="/" className="inline-flex items-center gap-2">
            <LearnovaLogo size="sm" showTagline={false} />
          </Link>
          <Link href="/contact" className="text-sm font-medium text-brand-600 hover:underline">
            Contact
          </Link>
        </div>

        <div className="rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
          <strong>Pre-Launch Notice:</strong> Live support channels and SLA response times are
          pending final staging activation and company-owner approval before public launch.
        </div>

        <div className="space-y-2">
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Support Center</h1>
          <p className="text-sm text-muted-foreground">
            Self-service resources for accounts, courses, safety, guardian consent, and data privacy.
          </p>
        </div>

        <section className="space-y-2 text-sm text-foreground/90 leading-relaxed">
          <h2 className="text-lg font-semibold text-foreground">Account &amp; Access</h2>
          <p>
            Manage password recovery via{' '}
            <Link href="/auth/forgot-password" className="text-brand-600 hover:underline">
              Forgot Password
            </Link>{' '}
            and account preferences in{' '}
            <Link href="/settings" className="text-brand-600 hover:underline">
              Settings
            </Link>
            .
          </p>
        </section>

        <section className="space-y-2 text-sm text-foreground/90 leading-relaxed">
          <h2 className="text-lg font-semibold text-foreground">Safety, Privacy &amp; Appeals</h2>
          <p>
            Review age-appropriate defaults, submit privacy export or deletion requests, track
            submitted safety reports, and appeal resolved enforcement decisions in{' '}
            <Link href="/profile/safety" className="text-brand-600 hover:underline">
              Safety &amp; Privacy
            </Link>
            . Guardians can manage wards in the{' '}
            <Link href="/guardian" className="text-brand-600 hover:underline">
              Guardian Portal
            </Link>
            .
          </p>
        </section>

        <div className="pt-4 border-t border-surface-border flex flex-wrap gap-4 text-xs text-muted-foreground">
          <Link href="/about" className="hover:text-foreground">About</Link>
          <Link href="/contact" className="hover:text-foreground">Contact</Link>
          <Link href="/privacy" className="hover:text-foreground">Privacy Policy</Link>
          <Link href="/terms" className="hover:text-foreground">Terms of Service</Link>
          <Link href="/cookies" className="hover:text-foreground">Cookie Policy</Link>
        </div>
      </div>
    </main>
  );
}
