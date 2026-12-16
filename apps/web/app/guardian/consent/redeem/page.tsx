'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { AppShell } from '@/components/layout/app-shell';
import { Card, CardHeader, CardTitle, CardContent, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { LoadingSpinner } from '@/components/ui/feedback';
import { apiClient, ApiError } from '@/lib/api-client';
import { useI18n } from '@/lib/i18n';
import {
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Lock,
  HeartHandshake,
} from 'lucide-react';

function RedeemConsentContent() {
  const { t, translateError } = useI18n();
  const searchParams = useSearchParams();
  const [token, setToken] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successResult, setSuccessResult] = useState<{
    child_id?: string;
    guardian_email?: string;
  } | null>(null);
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
      setErrorMessage(t('guardian.missingTokenError'));
      return;
    }

    try {
      setSubmitting(true);
      setErrorMessage(null);
      const res = await apiClient<{ child_id?: string; guardian_email?: string }>(
        'safety/guardian/consent/redeem',
        {
          method: 'POST',
          body: JSON.stringify({ token: token.trim() }),
        }
      );

      if (res.data) {
        setSuccessResult(res.data);
      }
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof ApiError
          ? translateError(err.code, err.message)
          : err instanceof Error
          ? err.message
          : t('guardian.redeemFailedError')
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto py-8 px-4 sm:px-6">
      <Card>
        <CardHeader className="text-center pb-6">
          <div className="mx-auto w-14 h-14 rounded-full bg-blue-50 dark:bg-primary/10 flex items-center justify-center text-primary mb-4">
            <HeartHandshake className="w-8 h-8" />
          </div>
          <CardTitle className="text-2xl font-bold tracking-tight text-foreground">
            {t('guardian.redeemTitle')}
          </CardTitle>
          <CardDescription className="max-w-md mx-auto mt-2 text-sm">
            {t('guardian.redeemSubtitle')}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-6">
          {successResult ? (
            <div className="space-y-6 text-center py-4">
              <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-10 h-10" />
              </div>
              <div>
                <h2 className="text-xl font-semibold text-foreground">
                  {t('guardian.redeemSuccessTitle')}
                </h2>
                <p className="text-sm text-muted-foreground mt-2 max-w-md mx-auto">
                  {t('guardian.redeemSuccessDesc', { childId: successResult.child_id ?? '' })}
                </p>
              </div>

              <div className="p-4 rounded-xl bg-surface-elevated border border-surface-border text-start text-xs space-y-2">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t('guardian.guardianEmailLabel')}</span>
                  <span className="font-semibold text-foreground">{successResult.guardian_email}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t('guardian.consentStatusLabel')}</span>
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">ACTIVE</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t('guardian.assuranceLevelLabel')}</span>
                  <span className="font-semibold text-foreground">GUARDIAN_VERIFIED</span>
                </div>
              </div>

              <div className="pt-2">
                <Link href="/guardian">
                  <Button className="w-full" rightIcon={<ArrowRight className="w-4 h-4 rtl:rotate-180" />}>
                    {t('guardian.proceedToPortal')}
                  </Button>
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleRedeem} className="space-y-6">
              {errorMessage && (
                <div
                  role="alert"
                  className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 dark:bg-destructive/10 dark:border-destructive/20 dark:text-destructive flex items-center gap-3 text-sm"
                >
                  <AlertCircle className="w-5 h-5 flex-shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <Input
                id="consent-token"
                name="token"
                label={t('guardian.tokenLabel')}
                placeholder={t('guardian.tokenPlaceholder')}
                value={token}
                onChange={(e) => setToken(e.target.value)}
                helperText={t('guardian.tokenHelper')}
                className="font-mono text-sm"
                dir="ltr"
                required
              />

              <div className="p-4 rounded-xl bg-surface-elevated border border-surface-border text-xs text-muted-foreground space-y-2">
                <div className="flex items-center gap-2 font-medium text-foreground">
                  <Lock className="w-3.5 h-3.5 text-primary" />
                  <span>{t('guardian.requirementsTitle')}</span>
                </div>
                <ul className="list-disc list-inside space-y-1">
                  <li>{t('guardian.reqEmailMatch')}</li>
                  <li>{t('guardian.reqNotMinor')}</li>
                  <li>{t('guardian.reqExpires')}</li>
                </ul>
              </div>

              <Button
                type="submit"
                disabled={submitting || !token.trim()}
                isLoading={submitting}
                className="w-full"
                leftIcon={<ShieldCheck className="w-4 h-4" />}
              >
                {submitting ? t('guardian.verifyingToken') : t('guardian.confirmConsentBtn')}
              </Button>
            </form>
          )}
        </CardContent>

        <CardFooter className="bg-surface-elevated border-t border-surface-border px-6 py-4 flex justify-between text-xs text-muted-foreground">
          <Link href="/guardian" className="hover:text-foreground underline">
            {t('guardian.backToPortal')}
          </Link>
          <span>{t('guardian.safetySystemFooter')}</span>
        </CardFooter>
      </Card>
    </div>
  );
}

export default function RedeemConsentPage() {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const loadingFallback = (
    <div className="flex justify-center py-16">
      <LoadingSpinner size="lg" />
    </div>
  );

  return (
    <AppShell>
      <Suspense fallback={loadingFallback}>
        {mounted ? <RedeemConsentContent /> : loadingFallback}
      </Suspense>
    </AppShell>
  );
}
