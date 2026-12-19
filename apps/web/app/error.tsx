'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { LearnovaLogo } from '@/components/brand/learnova-logo';
import { reportClientError } from '@/lib/telemetry/sentry-client';

export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Log redacted error digest only; never expose stack/secrets in UI
    if (error?.digest) {
      console.error('[Learnova Error Boundary] digest:', error.digest);
    }
    void reportClientError({ message: error?.message, digest: error?.digest });
  }, [error]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-surface-secondary px-4 py-12">
      <div className="max-w-md w-full text-center space-y-6 rounded-2xl border border-surface-border bg-surface-card p-8 shadow-sm">
        <div className="flex justify-center">
          <LearnovaLogo size="sm" showTagline={false} />
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Something went wrong
          </h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            An unexpected error occurred while loading this page. You can retry safely or return home.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Button variant="primary" size="md" onClick={() => reset()}>
            Try again
          </Button>
          <Link href="/">
            <Button variant="outline" size="md">
              Return home
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
