'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { getMyEntitlements } from '@/lib/monetization';
import { useI18n } from '@/lib/i18n';
import type { UserEntitlement } from '@platform/types';
import {
  CheckCircle2,
  Clock,
  ArrowRight,
  ShieldCheck,
  RefreshCw,
  LayoutDashboard,
} from 'lucide-react';

function CheckoutSuccessContent() {
  const { t } = useI18n();
  const searchParams = useSearchParams();
  const sessionId = searchParams.get('session_id');
  const courseId = searchParams.get('course_id');
  const tier = searchParams.get('tier');

  const [entitlement, setEntitlement] = useState<UserEntitlement | null>(null);
  const [isVerifying, setIsVerifying] = useState(true);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const checkEntitlements = useCallback(async () => {
    setIsVerifying(true);
    setSyncError(null);
    try {
      const res = await getMyEntitlements();
      if (res.success && res.data) {
        setEntitlement(res.data);
      }
    } catch (err: unknown) {
      setSyncError((err instanceof Error ? err.message : null) || t('checkout.syncPendingError'));
    } finally {
      setIsVerifying(false);
    }
  }, [t]);

  const hasActiveAccess = Boolean(
    entitlement &&
      entitlement.status === 'ACTIVE' &&
      (!tier || entitlement.tier === tier || entitlement.tier === 'ENTERPRISE')
  );

  useEffect(() => {
    checkEntitlements();
  }, [checkEntitlements]);

  useEffect(() => {
    if (hasActiveAccess || retryCount >= 4) {
      return;
    }

    // Brief polling intervals to handle asynchronous webhook delivery until active
    const timer = setTimeout(() => {
      setRetryCount((prev) => prev + 1);
      checkEntitlements();
    }, 3000);

    return () => clearTimeout(timer);
  }, [hasActiveAccess, retryCount, checkEntitlements]);

  return (
    <div className="max-w-xl mx-auto py-12 px-4 sm:px-6">
      <Card variant="elevated" className="border-surface-border text-center p-8 space-y-6">
        <div className="w-16 h-16 rounded-3xl bg-emerald-50 border border-emerald-200 text-emerald-600 dark:bg-emerald-950/60 dark:border-emerald-500/40 dark:text-emerald-400 mx-auto flex items-center justify-center animate-in zoom-in-75 duration-300">
          <CheckCircle2 className="w-8 h-8" />
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-extrabold text-foreground tracking-tight">
            {t('checkout.successTitle')}
          </h1>
          <p className="text-xs text-muted-foreground">
            {sessionId ? (
              <span className="font-mono text-[11px] text-muted-foreground">
                {t('checkout.sessionRef')} <span dir="ltr">{sessionId}</span>
              </span>
            ) : (
              t('checkout.paymentAuthorized')
            )}
          </p>
        </div>

        {/* Authoritative Entitlement Verification Status */}
        <div className="p-4 rounded-2xl bg-surface-subtle border border-surface-border text-start space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground font-medium">{t('checkout.entitlementSync')}</span>
            {isVerifying ? (
              <span className="flex items-center gap-1.5 text-amber-700 dark:text-amber-400 font-mono text-[11px]">
                <Clock className="w-3.5 h-3.5 animate-spin" /> {t('checkout.verifyingWebhook')}
              </span>
            ) : hasActiveAccess ? (
              <span className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-mono text-[11px]">
                <ShieldCheck className="w-3.5 h-3.5" /> {t('checkout.authoritativeActive')}
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-muted-foreground font-mono text-[11px]">
                {t('checkout.syncingSignals')}
              </span>
            )}
          </div>

          <p className="text-[11px] text-muted-foreground leading-relaxed">
            {t('checkout.webhookVerifyNote')}
          </p>

          {syncError && (
            <div className="p-3 bg-amber-50 border border-amber-200 text-amber-800 dark:bg-amber-950/40 dark:border-amber-500/30 dark:text-amber-200 text-xs rounded-xl flex items-center gap-2">
              <span>{syncError}</span>
            </div>
          )}

          {entitlement && (
            <div className="pt-2 border-t border-surface-border/60 flex items-center justify-between text-xs">
              <span className="text-muted-foreground">{t('checkout.verifiedTier')}</span>
              <span className="font-mono font-bold text-foreground uppercase">{entitlement.tier}</span>
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          {courseId ? (
            <Link href={`/courses/${encodeURIComponent(courseId)}`} className="w-full sm:w-auto">
              <Button size="md" variant="primary" rightIcon={<ArrowRight className="w-4 h-4 rtl:rotate-180" />}>
                {t('checkout.goToCourse')}
              </Button>
            </Link>
          ) : (
            <Link href="/dashboard" className="w-full sm:w-auto">
              <Button size="md" variant="primary" leftIcon={<LayoutDashboard className="w-4 h-4" />}>
                {t('checkout.goToDashboard')}
              </Button>
            </Link>
          )}

          <Button
            size="md"
            variant="ghost"
            isLoading={isVerifying}
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            onClick={checkEntitlements}
          >
            {t('checkout.checkStatus')}
          </Button>
        </div>
      </Card>
    </div>
  );
}

export default function CheckoutSuccessPage() {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const fallback = (
    <div className="p-12 text-center text-xs text-muted-foreground">
      ...
    </div>
  );

  return (
    <AppShell>
      <Suspense fallback={fallback}>
        {mounted ? <CheckoutSuccessContent /> : fallback}
      </Suspense>
    </AppShell>
  );
}
