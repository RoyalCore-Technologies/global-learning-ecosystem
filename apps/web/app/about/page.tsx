import type { Metadata } from 'next';
import Link from 'next/link';
import { LearnovaLogo } from '@/components/brand/learnova-logo';

export const metadata: Metadata = {
  title: 'About',
  description: 'About Learnova — a global, safety-first learning and knowledge ecosystem.',
};

export default function AboutPage() {
  return (
    <main id="main-content" className="min-h-screen bg-surface-secondary px-4 py-12">
      <div className="mx-auto max-w-3xl space-y-6 rounded-2xl border border-surface-border bg-surface-card p-6 sm:p-10 shadow-sm">
        <div className="flex items-center justify-between gap-4">
          <Link href="/" className="inline-flex items-center gap-2">
            <LearnovaLogo size="sm" showTagline={false} />
          </Link>
          <Link href="/courses" className="text-sm font-medium text-brand-600 hover:underline">
            Explore Courses
          </Link>
        </div>

        <div className="space-y-2">
          <h1 className="text-3xl font-bold tracking-tight text-foreground">About Learnova</h1>
          <p className="text-sm text-muted-foreground">
            Where Knowledge Connects — a global learning platform built around structured education,
            academic communities, and strong child-safety defaults.
          </p>
        </div>

        <section className="space-y-2 text-sm text-foreground/90 leading-relaxed">
          <h2 className="text-lg font-semibold text-foreground">Our Mission</h2>
          <p>
            Learnova connects learners, educators, guardians, and creators across structured
            courses, collaborative academic communities, multilingual study tools, and
            age-appropriate safety protections.
          </p>
        </section>

        <section className="space-y-2 text-sm text-foreground/90 leading-relaxed">
          <h2 className="text-lg font-semibold text-foreground">Safety &amp; Privacy First</h2>
          <p>
            We enforce privacy-by-default protections for minors, guardian consent workflows,
            transparent moderation and appeals, and user-controlled data export and deletion.
          </p>
        </section>

        <div className="pt-4 border-t border-surface-border flex flex-wrap gap-4 text-xs text-muted-foreground">
          <Link href="/support" className="hover:text-foreground">Support</Link>
          <Link href="/contact" className="hover:text-foreground">Contact</Link>
          <Link href="/privacy" className="hover:text-foreground">Privacy Policy</Link>
          <Link href="/terms" className="hover:text-foreground">Terms of Service</Link>
          <Link href="/cookies" className="hover:text-foreground">Cookie Policy</Link>
        </div>
      </div>
    </main>
  );
}
