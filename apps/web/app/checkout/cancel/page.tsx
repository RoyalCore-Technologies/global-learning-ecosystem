'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { getMyEntitlements } from '@/lib/monetization';
import type { UserEntitlement } from '@platform/types';
import {
  XCircle,
  ArrowLeft,
  CreditCard,
  HelpCircle,
  RotateCcw,
  RefreshCw,
  AlertTriangle,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react';

function CheckoutCancelContent() {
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
        <div className="w-16 h-16 rounded-3xl bg-slate-900 border border-slate-700 text-slate-400 mx-auto flex items-center justify-center animate-in zoom-in-75 duration-300">
          {hasEntitledAccess ? (
            <CheckCircle2 className="w-8 h-8 text-emerald-400" />
          ) : (
            <XCircle className="w-8 h-8 text-amber-400" />
          )}
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-extrabold text-white tracking-tight">
            {hasEntitledAccess
              ? 'Payment Succeeded & Entitlement Active'
              : 'Checkout Incomplete or Awaiting Confirmation'}
          </h1>
          <p className="text-xs text-slate-400 leading-relaxed max-w-md mx-auto">
            {hasEntitledAccess
              ? 'Your transaction was authorized by the provider and your membership entitlements are fully synchronized.'
              : 'If you dismissed the payment window, no transaction was finalized. If your provider deducted funds, payment confirmation may still be synchronizing from the gateway.'}
          </p>
        </div>

        {/* Verification Status Card */}
        <div className="p-4 rounded-2xl bg-surface-subtle border border-surface-border text-left space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400 font-medium">Gateway Verification Status</span>
            {hasEntitledAccess ? (
              <span className="text-emerald-400 font-mono text-[11px] flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" /> Authoritatively Active
              </span>
            ) : (
              <span className="text-slate-400 font-mono text-[11px] flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400" /> No Settled Charge Confirmed
              </span>
            )}
          </div>

          <p className="text-[11px] text-slate-400 leading-relaxed">
            Bank transfers and webhooks occasionally experience latency. You can verify your active entitlements at any time using the status checker below before restarting checkout.
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-surface-elevated/40 border border-surface-border text-left space-y-2 text-xs text-slate-400">
          <div className="flex items-center gap-2 text-white font-medium">
            <HelpCircle className="w-4 h-4 text-brand-indigo-400" />
            <span>Supported Gateways</span>
          </div>
          <p className="text-[11px] leading-relaxed">
            We support Stripe (international credit/debit cards), Lemon Squeezy (global merchant of record), and Razorpay (UPI, NetBanking &amp; cards). Select an alternate gateway if your issuer declined the transaction.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          {hasEntitledAccess ? (
            courseId ? (
              <Link href={`/courses/${encodeURIComponent(courseId)}`} className="w-full sm:w-auto">
                <Button size="md" variant="primary">
                  Go to Enrolled Course
                </Button>
              </Link>
            ) : (
              <Link href="/dashboard" className="w-full sm:w-auto">
                <Button size="md" variant="primary">
                  Go to Dashboard
                </Button>
              </Link>
            )
          ) : courseId ? (
            <Link href={`/courses/${encodeURIComponent(courseId)}`} className="w-full sm:w-auto">
              <Button size="md" variant="primary" leftIcon={<RotateCcw className="w-4 h-4" />}>
                Return to Course Details
              </Button>
            </Link>
          ) : tier ? (
            <Link href="/pricing" className="w-full sm:w-auto">
              <Button size="md" variant="primary" leftIcon={<RotateCcw className="w-4 h-4" />}>
                View Membership Plans
              </Button>
            </Link>
          ) : (
            <Link href="/dashboard" className="w-full sm:w-auto">
              <Button size="md" variant="secondary" leftIcon={<ArrowLeft className="w-4 h-4" />}>
                Return to Dashboard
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
            Verify Payment Status
          </Button>
        </div>
      </Card>
    </div>
  );
}

export default function CheckoutCancelPage() {
  return (
    <AppShell>
      <Suspense
        fallback={
          <div className="p-12 text-center text-xs text-slate-400">
            Loading cancellation information...
          </div>
        }
      >
        <CheckoutCancelContent />
      </Suspense>
    </AppShell>
  );
}
