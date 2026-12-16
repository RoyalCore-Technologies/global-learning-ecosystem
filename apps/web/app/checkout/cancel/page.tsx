'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { getMyEntitlements } from '@/lib/monetization';
import { useI18n } from '@/lib/i18n';
import type { UserEntitlement } from '@platform/types';
import {
  XCircle,
  ArrowLeft,
  HelpCircle,
  RotateCcw,
  RefreshCw,
  AlertTriangle,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react';

function CheckoutCancelContent() {
  const { t } = useI18n();
  const searchParams = useSearchParams();
  const courseId = searchParams.get('course_id');
  const tier = searchParams.get('tier');

  const [entitlement, setEntitlement] = useState<UserEntitlement | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [verificationChecked, setVerificationChecked] = useState(false);

  // Authoritative check: verify if a payment actually succeeded asynchronously
  const checkPaymentStatus = async () => {
    setIsVerifying(true);
    try {
      const res = await getMyEntitlements();
      if (res.success && res.data) {
        setEntitlement(res.data);
      }
    } catch {
      // Ignored
    } finally {
      setIsVerifying(false);
      setVerificationChecked(true);
    }
  };

  useEffect(() => {
    checkPaymentStatus();
  }, []);

  const hasEntitledAccess =
    entitlement &&
    entitlement.status === 'ACTIVE' &&
    (!tier || entitlement.tier === tier || entitlement.tier === 'ENTERPRISE');

  return (
    <div className="max-w-xl mx-auto py-12 px-4 sm:px-6">
      <Card variant="elevated" className="border-surface-border text-center p-8 space-y-6">
        <div className="w-16 h-16 rounded-3xl bg-surface-subtle border border-surface-border text-muted-foreground mx-auto flex items-center justify-center animate-in zoom-in-75 duration-300">
          {hasEntitledAccess ? (
            <CheckCircle2 className="w-8 h-8 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <XCircle className="w-8 h-8 text-amber-600 dark:text-amber-400" />
          )}
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-extrabold text-foreground tracking-tight">
            {hasEntitledAccess
              ? t('checkout.cancelSucceededTitle')
              : t('checkout.cancelIncompleteTitle')}
          </h1>
          <p className="text-xs text-muted-foreground leading-relaxed max-w-md mx-auto">
            {hasEntitledAccess
              ? t('checkout.cancelSucceededDesc')
              : t('checkout.cancelIncompleteDesc')}
          </p>
        </div>

        {/* Verification Status Card */}
        <div className="p-4 rounded-2xl bg-surface-subtle border border-surface-border text-start space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground font-medium">{t('checkout.gatewayStatus')}</span>
            {hasEntitledAccess ? (
              <span className="text-emerald-700 dark:text-emerald-400 font-mono text-[11px] flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" /> {t('checkout.authoritativeActive')}
              </span>
            ) : !verificationChecked || isVerifying ? (
              <span className="text-muted-foreground font-mono text-[11px] flex items-center gap-1">
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-primary" /> {t('checkout.checkingGateway')}
              </span>
            ) : (
              <span className="text-muted-foreground font-mono text-[11px] flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" /> {t('checkout.noSettledCharge')}
              </span>
            )}
          </div>

          <p className="text-[11px] text-muted-foreground leading-relaxed">
            {t('checkout.bankLatencyNote')}
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-surface-elevated/60 border border-surface-border text-start space-y-2 text-xs text-muted-foreground">
          <div className="flex items-center gap-2 text-foreground font-medium">
            <HelpCircle className="w-4 h-4 text-primary" />
            <span>{t('checkout.supportedGateways')}</span>
          </div>
          <p className="text-[11px] leading-relaxed">
            {t('checkout.supportedGatewaysDesc')}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          {hasEntitledAccess ? (
            courseId ? (
              <Link href={`/courses/${encodeURIComponent(courseId)}`} className="w-full sm:w-auto">
                <Button size="md" variant="primary">
                  {t('checkout.goToEnrolledCourse')}
                </Button>
              </Link>
            ) : (
              <Link href="/dashboard" className="w-full sm:w-auto">
                <Button size="md" variant="primary">
                  {t('checkout.goToDashboard')}
                </Button>
              </Link>
            )
          ) : courseId ? (
            <Link href={`/courses/${encodeURIComponent(courseId)}`} className="w-full sm:w-auto">
              <Button size="md" variant="primary" leftIcon={<RotateCcw className="w-4 h-4" />}>
                {t('checkout.returnToCourseDetails')}
              </Button>
            </Link>
          ) : tier ? (
            <Link href="/pricing" className="w-full sm:w-auto">
              <Button size="md" variant="primary" leftIcon={<RotateCcw className="w-4 h-4" />}>
                {t('checkout.viewMembershipPlans')}
              </Button>
            </Link>
          ) : (
            <Link href="/dashboard" className="w-full sm:w-auto">
              <Button size="md" variant="secondary" leftIcon={<ArrowLeft className="w-4 h-4 rtl:rotate-180" />}>
                {t('checkout.returnToDashboard')}
              </Button>
            </Link>
          )}

          <Button
            size="md"
            variant="ghost"
            isLoading={isVerifying}
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            onClick={checkPaymentStatus}
          >
            {t('checkout.verifyPaymentStatus')}
          </Button>
        </div>
      </Card>
    </div>
  );
}

export default function CheckoutCancelPage() {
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
        {mounted ? <CheckoutCancelContent /> : fallback}
      </Suspense>
    </AppShell>
  );
}
