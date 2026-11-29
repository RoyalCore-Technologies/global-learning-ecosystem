'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { AppShell } from '@/components/layout/app-shell';
import { Card, CardHeader, CardTitle, CardContent, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { LoadingSpinner } from '@/components/ui/feedback';
import { apiClient } from '@/lib/api-client';
import {
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Lock,
  HeartHandshake,
} from 'lucide-react';

function RedeemConsentContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [token, setToken] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successResult, setSuccessResult] = useState<{ child_id?: string; guardian_email?: string } | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const urlToken = searchParams.get('token');
    if (urlToken) {
      setToken(urlToken.trim());
    }
  }, [searchParams]);

  const handleRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token.trim()) {
      setErrorMessage('Please provide a valid consent token.');
      return;
    }

    try {
      setSubmitting(true);
      setErrorMessage(null);
      const res = await apiClient<{ child_id?: string; guardian_email?: string }>('safety/guardian/consent/redeem', {
        method: 'POST',
        body: JSON.stringify({ token: token.trim() }),
      });

      if (res.data) {
        setSuccessResult(res.data);
      }
    } catch (err: unknown) {
      setErrorMessage(
        (err instanceof Error ? err.message : null) || 'Failed to redeem consent token. Please ensure your account email matches the invitation.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto py-12 px-4 sm:px-6">
      <Card className="border border-border shadow-sm">
        <CardHeader className="text-center pb-6">
          <div className="mx-auto w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center text-primary mb-4">
            <HeartHandshake className="w-8 h-8" />
          </div>
          <CardTitle className="text-2xl font-bold tracking-tight text-foreground">
            Parental & Guardian Consent Verification
          </CardTitle>
          <CardDescription className="max-w-md mx-auto mt-2 text-sm text-muted-foreground">
            Authoritative verification portal for establishing parental oversight under COPPA and GDPR-K regulations.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-6">
          {successResult ? (
            <div className="space-y-6 text-center py-4">
              <div className="w-16 h-16 rounded-full bg-emerald-500/10 text-emerald-500 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-10 h-10" />
              </div>
              <div>
                <h3 className="text-xl font-semibold text-foreground">Parental Consent Successfully Confirmed!</h3>
                <p className="text-sm text-muted-foreground mt-2 max-w-md mx-auto">
                  You are now the authorized guardian for scholar ward ({successResult.child_id}). Protective learning
                  guardrails and approved contact controls have been activated.
                </p>
              </div>

              <div className="p-4 rounded-lg bg-muted/40 border border-border text-left text-xs space-y-2">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Guardian Email:</span>
                  <span className="font-semibold text-foreground">{successResult.guardian_email}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Consent Status:</span>
                  <span className="font-semibold text-emerald-600">ACTIVE</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Assurance Level:</span>
                  <span className="font-semibold text-foreground">GUARDIAN_VERIFIED</span>
                </div>
              </div>

              <div className="pt-2">
                <Link href="/guardian">
                  <Button className="w-full flex items-center justify-center gap-2">
                    Proceed to Guardian Portal
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleRedeem} className="space-y-6">
              {errorMessage && (
                <div
                  role="alert"
                  className="p-4 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive flex items-center gap-3 text-sm"
                >
                  <AlertCircle className="w-5 h-5 flex-shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <div className="space-y-2">
                <label htmlFor="consent-token" className="block text-sm font-medium text-foreground">
                  Consent Verification Token
                </label>
                <Input
                  id="consent-token"
                  name="token"
                  placeholder="Paste 64-character hex token from your invitation email"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  className="font-mono text-sm"
                  aria-describedby="token-help"
                  required
                />
                <p id="token-help" className="text-xs text-muted-foreground">
                  The secure token was issued when your student requested parental consent during onboarding or profile calibration.
                </p>
              </div>

              <div className="p-4 rounded-lg bg-muted/40 border border-border text-xs text-muted-foreground space-y-2">
                <div className="flex items-center gap-2 font-medium text-foreground">
                  <Lock className="w-3.5 h-3.5 text-primary" />
                  <span>Regulatory & Security Requirements</span>
                </div>
                <ul className="list-disc list-inside space-y-1">
                  <li>Your logged-in account email must match the recipient email specified in the consent record.</li>
                  <li>Minors cannot serve as their own guardians.</li>
                  <li>Token expires after 14 days from issuance.</li>
                </ul>
              </div>

              <Button
                type="submit"
                disabled={submitting || !token.trim()}
                className="w-full flex items-center justify-center gap-2"
              >
                {submitting ? (
                  <>
                    <LoadingSpinner size="sm" />
                    <span>Verifying Identity & Cryptographic Token...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>Confirm Parental Consent</span>
                  </>
                )}
              </Button>
            </form>
          )}
        </CardContent>

        <CardFooter className="bg-muted/20 border-t border-border px-6 py-4 flex justify-between text-xs text-muted-foreground">
          <Link href="/guardian" className="hover:text-foreground underline">
            Back to Guardian Portal
          </Link>
          <span>Learnova Child Safety System</span>
        </CardFooter>
      </Card>
    </div>
  );
}

export default function RedeemConsentPage() {
  return (
    <AppShell>
      <Suspense fallback={<div className="flex justify-center py-16"><LoadingSpinner size="lg" /></div>}>
        <RedeemConsentContent />
      </Suspense>
    </AppShell>
  );
}
