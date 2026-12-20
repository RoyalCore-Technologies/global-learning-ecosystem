import type { Metadata } from 'next';
import Link from 'next/link';
import { LearnovaLogo } from '@/components/brand/learnova-logo';

export const metadata: Metadata = {
  title: 'Cookie Policy',
  description: 'How Learnova uses essential authentication, security, and preference cookies.',
};

export default function CookiesPage() {
  return (
    <main id="main-content" className="min-h-screen bg-surface-secondary px-4 py-12">
      <div className="mx-auto max-w-3xl space-y-6 rounded-2xl border border-surface-border bg-surface-card p-6 sm:p-10 shadow-sm">
        <div className="flex items-center justify-between gap-4">
          <Link href="/" className="inline-flex items-center gap-2">
            <LearnovaLogo size="sm" showTagline={false} />
          </Link>
          <Link href="/privacy" className="text-sm font-medium text-brand-600 hover:underline">
            Privacy Policy
          </Link>
        </div>

        <div className="rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
          <strong>Pre-Launch Draft Notice:</strong> This cookie notice requires formal review and
          approval by qualified legal counsel and company leadership before public launch.
        </div>

        <div className="space-y-2">
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Cookie Policy</h1>
          <p className="text-sm text-muted-foreground">
            Learnova uses essential cookies and local storage strictly to operate authentication,
            security controls, theme preferences, and language selection.
          </p>
        </div>

        <section className="space-y-2 text-sm text-foreground/90 leading-relaxed">
          <h2 className="text-lg font-semibold text-foreground">1. Essential Authentication Cookies</h2>
          <p>
            Required to maintain secure user sessions, CSRF protections, and role-scoped access
            across protected routes.
          </p>
        </section>

        <section className="space-y-2 text-sm text-foreground/90 leading-relaxed">
          <h2 className="text-lg font-semibold text-foreground">2. Preference Storage</h2>
          <p>
            Stores selected UI language (including right-to-left layout preference for Arabic) and
            light/dark theme choices locally in your browser.
          </p>
        </section>

        <div className="pt-4 border-t border-surface-border flex flex-wrap gap-4 text-xs text-muted-foreground">
          <Link href="/about" className="hover:text-foreground">About</Link>
          <Link href="/support" className="hover:text-foreground">Support</Link>
          <Link href="/contact" className="hover:text-foreground">Contact</Link>
          <Link href="/privacy" className="hover:text-foreground">Privacy Policy</Link>
          <Link href="/terms" className="hover:text-foreground">Terms of Service</Link>
        </div>
      </div>
    </main>
  );
}
