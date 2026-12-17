'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Award, CheckCircle2, Printer, Search, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LearnovaLogo } from '@/components/brand/learnova-logo';

interface VerifiedCertificate {
  valid: boolean;
  verification_code: string;
  course_id?: string;
  course_title?: string;
  issued_at?: string;
  status?: string;
}

function VerifyCertificateContent() {
  const searchParams = useSearchParams();
  const initialCode = searchParams.get('code') || '';
  const [code, setCode] = useState(initialCode);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<VerifiedCertificate | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function runVerify(targetCode: string) {
    const trimmed = targetCode.trim();
    if (!trimmed) {
      setError('Enter a certificate verification code (e.g. LNVA-...).');
      setResult(null);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const apiBase =
        (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1').replace(/\/+$/, '');
      const res = await fetch(
        `${apiBase}/courses/certificates/verify?code=${encodeURIComponent(trimmed)}`,
        { cache: 'no-store' }
      );
      const payload = await res.json().catch(() => ({}));
      if (!res.ok || !payload?.data?.valid) {
        setResult(null);
        setError(payload?.message || 'Certificate could not be verified.');
      } else {
        setResult(payload.data as VerifiedCertificate);
      }
    } catch {
      setResult(null);
      setError('Verification service is temporarily unavailable.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (initialCode.trim()) {
      void runVerify(initialCode);
    }
  }, [initialCode]);

  return (
    <main id="main-content" className="min-h-screen bg-surface-secondary px-4 py-12">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center justify-between print:hidden">
          <Link href="/" className="inline-flex items-center gap-2">
            <LearnovaLogo size="sm" showTagline={false} />
          </Link>
          <Link href="/courses" className="text-sm font-medium text-brand-600 hover:underline">
            Browse Courses
          </Link>
        </div>

        <div className="rounded-2xl border border-surface-border bg-surface-card p-6 sm:p-8 shadow-sm space-y-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full bg-brand-50 dark:bg-indigo-950/50 px-3 py-1 text-xs font-semibold text-brand-700 dark:text-indigo-300">
              <Award className="h-3.5 w-3.5" />
              Learnova Credential Verification
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Verify Course Certificate
            </h1>
            <p className="text-sm text-muted-foreground">
              Enter an official Learnova verification code to confirm completion authenticity.
            </p>
          </div>

          <form
            className="flex flex-col sm:flex-row gap-3 print:hidden"
            onSubmit={(e) => {
              e.preventDefault();
              void runVerify(code);
            }}
          >
            <label htmlFor="certificate-code" className="sr-only">
              Certificate verification code
            </label>
            <input
              id="certificate-code"
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="LNVA-XXXXXXXX-XXXXXXXXXXXX"
              className="flex-1 rounded-xl border border-surface-border bg-background px-4 py-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
            <Button type="submit" variant="primary" isLoading={loading} leftIcon={<Search className="h-4 w-4" />}>
              Verify
            </Button>
          </form>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 p-4 text-sm text-rose-700 dark:text-rose-300"
            >
              <ShieldAlert className="h-5 w-5 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {result && (
            <div className="rounded-2xl border-2 border-emerald-500/40 bg-emerald-50/40 dark:bg-emerald-950/20 p-6 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-semibold">
                  <CheckCircle2 className="h-5 w-5" />
                  <span>Verified Learnova Certificate</span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="print:hidden"
                  leftIcon={<Printer className="h-4 w-4" />}
                  onClick={() => window.print()}
                >
                  Print / Save PDF
                </Button>
              </div>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <dt className="text-muted-foreground">Verification Code</dt>
                  <dd className="font-mono font-semibold text-foreground">{result.verification_code}</dd>
                </div>
                {result.course_title && (
                  <div>
                    <dt className="text-muted-foreground">Course</dt>
                    <dd className="font-medium text-foreground">{result.course_title}</dd>
                  </div>
                )}
                {result.issued_at && (
                  <div>
                    <dt className="text-muted-foreground">Issued</dt>
                    <dd className="text-foreground">{new Date(result.issued_at).toLocaleDateString()}</dd>
                  </div>
                )}
                <div>
                  <dt className="text-muted-foreground">Status</dt>
                  <dd className="font-medium text-emerald-700 dark:text-emerald-300">
                    {result.status || 'VALID'}
                  </dd>
                </div>
              </dl>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

export default function VerifyCertificatePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-surface-secondary text-sm text-muted-foreground">
          Loading verification tool…
        </div>
      }
    >
      <VerifyCertificateContent />
    </Suspense>
  );
}
