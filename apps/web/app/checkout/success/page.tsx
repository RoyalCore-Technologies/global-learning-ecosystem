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
  CheckCircle2,
  Clock,
  ArrowRight,
  ShieldCheck,
  RefreshCw,
  BookOpen,
  LayoutDashboard,
} from 'lucide-react';

function CheckoutSuccessContent() {
  const searchParams = useSearchParams();
  const sessionId = searchParams.get('session_id');
  const courseId = searchParams.get('course_id');
  const tier = searchParams.get('tier');

  const [entitlement, setEntitlement] = useState<UserEntitlement | null>(null);
  const [isVerifying, setIsVerifying] = useState(true);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const checkEntitlements = async () => {
    setIsVerifying(true);
    setSyncError(null);
    try {
      const res = await getMyEntitlements();
      if (res.success && res.data) {
        setEntitlement(res.data);
      }
    } catch (err: unknown) {
      setSyncError((err instanceof Error ? err.message : null) || 'Verification signal pending. Provider webhook synchronization may take up to a minute.');
    } finally {
      setIsVerifying(false);
    }
  };

  useEffect(() => {
    checkEntitlements();

    // Set up brief polling intervals to handle asynchronous webhook delivery
    const timer = setTimeout(() => {
      if (retryCount < 4) {
        setRetryCount((prev) => prev + 1);
        checkEntitlements();
      }
    }, 3000);

    return () => clearTimeout(timer);
  }, [retryCount]);

  const hasActiveAccess =
    entitlement &&
    entitlement.status === 'ACTIVE' &&
    (!tier || entitlement.tier === tier || entitlement.tier === 'ENTERPRISE');

  return (
    <div className="max-w-xl mx-auto py-12 px-4 sm:px-6">
      <Card variant="elevated" className="border-surface-border text-center p-8 space-y-6">
        <div className="w-16 h-16 rounded-3xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-400 mx-auto flex items-center justify-center animate-in zoom-in-75 duration-300">
          <CheckCircle2 className="w-8 h-8" />
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-extrabold text-white tracking-tight">
            Checkout Completed Successfully
          </h1>
          <p className="text-xs text-slate-400">
            {sessionId ? (
              <span className="font-mono text-[11px] text-slate-500">
                Session Reference: {sessionId}
              </span>
            ) : (
              'Payment transaction authorized by provider.'
            )}
          </p>
        </div>

        {/* Authoritative Entitlement Verification Status */}
        <div className="p-4 rounded-2xl bg-surface-subtle border border-surface-border text-left space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400 font-medium">Entitlement Synchronization</span>
            {isVerifying ? (
              <span className="flex items-center gap-1.5 text-amber-400 font-mono text-[11px]">
                <Clock className="w-3.5 h-3.5 animate-spin" /> Verifying Webhook...
              </span>
            ) : hasActiveAccess ? (
              <span className="flex items-center gap-1.5 text-emerald-400 font-mono text-[11px]">
                <ShieldCheck className="w-3.5 h-3.5" /> Authoritative Active
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-slate-400 font-mono text-[11px]">
                Syncing Provider Signals...
              </span>
            )}
          </div>

          <p className="text-[11px] text-slate-400 leading-relaxed">
            Learnova verifies payment via signed provider webhooks before activating full platform capabilities. If your entitlement is currently updating, access will unlock automatically in moments.
          </p>

          {syncError && (
            <div className="p-3 bg-amber-950/40 border border-amber-500/30 text-amber-200 text-xs rounded-xl flex items-center gap-2">
              <span>{syncError}</span>
            </div>
          )}

          {entitlement && (
            <div className="pt-2 border-t border-surface-border/60 flex items-center justify-between text-xs">
              <span className="text-slate-400">Verified Tier:</span>
              <span className="font-mono font-bold text-white uppercase">{entitlement.tier}</span>
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          {courseId ? (
            <Link href={`/courses/${encodeURIComponent(courseId)}`} className="w-full sm:w-auto">
              <Button size="md" variant="primary" rightIcon={<ArrowRight className="w-4 h-4" />}>
                Go to Course
              </Button>
            </Link>
          ) : (
            <Link href="/dashboard" className="w-full sm:w-auto">
              <Button size="md" variant="primary" leftIcon={<LayoutDashboard className="w-4 h-4" />}>
                Go to Dashboard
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
            Check Status
          </Button>
        </div>
      </Card>
    </div>
  );
}

export default function CheckoutSuccessPage() {
  return (
    <AppShell>
      <Suspense
        fallback={
          <div className="p-12 text-center text-xs text-slate-400">
            Loading transaction verification...
          </div>
        }
      >
        <CheckoutSuccessContent />
      </Suspense>
    </AppShell>
  );
}
