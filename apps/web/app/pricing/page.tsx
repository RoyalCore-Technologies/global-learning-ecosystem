'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/feedback';
import { createCheckoutSession, getMyEntitlements, formatMonetaryAmount } from '@/lib/monetization';
import { useI18n } from '@/lib/i18n';
import { isSafeCheckoutUrl } from '@/lib/security/redirect';
import { useAuth } from '@/lib/auth/auth-context';
import type {
  SubscriptionTier,
  PaymentProvider,
  UserEntitlement,
} from '@platform/types';
import { TIER_PRICING_CENTS } from '@platform/types';
import { Sparkles, Check, Shield, AlertCircle } from 'lucide-react';

interface PricingPlan {
  tier: SubscriptionTier | 'FREE';
  name: string;
  priceFormatted: string;
  cadence: string;
  description: string;
  badge?: string;
  isPopular?: boolean;
  features: string[];
}

export default function PricingPage() {
  const router = useRouter();
  const { language, t } = useI18n();
  const { isAuthenticated } = useAuth();

  const [currentEntitlement, setCurrentEntitlement] = useState<UserEntitlement | null>(null);
  const [loadingEntitlement, setLoadingEntitlement] = useState(true);
  const [selectedPlan, setSelectedPlan] = useState<PricingPlan | null>(null);
  const [selectedProvider, setSelectedProvider] = useState<PaymentProvider>('STRIPE');
  const [isCheckoutModalOpen, setIsCheckoutModalOpen] = useState(false);
  const [isCreatingCheckout, setIsCreatingCheckout] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadEntitlements() {
      if (!isAuthenticated) {
        if (active) setLoadingEntitlement(false);
        return;
      }
      setLoadingEntitlement(true);
      try {
        const entRes = await getMyEntitlements();
        if (active && entRes.success && entRes.data) {
          setCurrentEntitlement(entRes.data);
        }
      } catch {
        // Guest or entitlement unavailable
      } finally {
        if (active) setLoadingEntitlement(false);
      }
    }
    void loadEntitlements();
    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  const plans: PricingPlan[] = [
    {
      tier: 'FREE',
      name: 'Open Scholar',
      priceFormatted: formatMonetaryAmount(0, 'USD', language),
      cadence: t('pricing.perMonth'),
      description: 'Essential access to peer-reviewed discussions, communities, and open courses.',
      features: [
        'Full access to public Knowledge Feed & notes',
        'Enroll in Free foundational courses',
        'Join open subject circles & communities',
        'Standard AI Socratic inquiry limits',
      ],
    },
    {
      tier: 'PRO_LEARNER',
      name: t('pricing.proLearnerTitle'),
      priceFormatted: formatMonetaryAmount(TIER_PRICING_CENTS.PRO_LEARNER, 'USD', language),
      cadence: t('pricing.perMonth'),
      description: t('pricing.proLearnerDesc'),
      isPopular: true,
      badge: t('pricing.mostPopular'),
      features: [
        'Unlimited access to Pro course tracks & lectures',
        'AI Learning Companion with real-time reasoning',
        'SM-2 adaptive review diagnostics & assessments',
        'Offline lecture monographs and slides',
        'Peer discussion & solution review access',
      ],
    },
    {
      tier: 'CREATOR_PRO',
      name: t('pricing.creatorProTitle'),
      priceFormatted: formatMonetaryAmount(TIER_PRICING_CENTS.CREATOR_PRO, 'USD', language),
      cadence: t('pricing.perMonth'),
      description: t('pricing.creatorProDesc'),
      features: [
        'Everything in Pro Learner',
        'Author & publish certified course curricula',
        'Creator Studio monetization with 85% revenue split',
        'Real-time student progress & payout analytics',
        'Custom subject broadcast channels & circles',
      ],
    },
    {
      tier: 'ENTERPRISE',
      name: t('pricing.enterpriseTitle'),
      priceFormatted: formatMonetaryAmount(TIER_PRICING_CENTS.ENTERPRISE, 'USD', language),
      cadence: t('pricing.perMonth'),
      description: t('pricing.enterpriseDesc'),
      features: [
        'Everything in Creator Pro',
        'Full platform access across institutional cohorts',
        'SAML 2.0 / Single Sign-On (SSO) integration',
        'Dedicated compute quotas for AI models',
        'SLA-backed priority academic support',
      ],
    },
  ];

  const handleSelectTier = (plan: PricingPlan) => {
    if (plan.tier === 'FREE') {
      router.push(isAuthenticated ? '/dashboard' : '/auth/register');
      return;
    }
    if (!isAuthenticated) {
      router.push(`/auth/login?next=${encodeURIComponent('/pricing')}`);
      return;
    }
    setSelectedPlan(plan);
    setCheckoutError(null);
    setIsCheckoutModalOpen(true);
  };

  const handleInitiateSubscriptionCheckout = async () => {
    if (!selectedPlan || selectedPlan.tier === 'FREE') return;

    setIsCreatingCheckout(true);
    setCheckoutError(null);

    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const successUrl = `${origin}/checkout/success?session_id={CHECKOUT_SESSION_ID}&tier=${selectedPlan.tier}`;
      const cancelUrl = `${origin}/checkout/cancel?tier=${selectedPlan.tier}`;

      const res = await createCheckoutSession({
        tier: selectedPlan.tier,
        provider: selectedProvider,
        success_url: successUrl,
        cancel_url: cancelUrl,
      });

      if (res.success && res.data?.checkout_url) {
        const checkoutUrl = res.data.checkout_url;
        if (isSafeCheckoutUrl(checkoutUrl)) {
          window.location.href = checkoutUrl;
        } else {
          setCheckoutError('Security Error: Received untrusted payment checkout destination.');
        }
      } else {
        setCheckoutError('Failed to initialize subscription checkout. Please try again.');
      }
    } catch (err: unknown) {
      setCheckoutError(
        (err instanceof Error ? err.message : null) || 'Payment service unreachable. Please retry shortly.'
      );
    } finally {
      setIsCreatingCheckout(false);
    }
  };

  return (
    <AppShell>
      <div className="space-y-10 max-w-6xl mx-auto pb-20">
        <div className="text-center space-y-4 max-w-3xl mx-auto pt-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full border border-blue-200 bg-blue-50 text-brand-700 dark:border-indigo-500/30 dark:bg-indigo-950/40 dark:text-indigo-300 text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Learnova Academic Membership</span>
          </div>

          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-foreground tracking-tight">
            {t('pricing.pageTitle')}
          </h1>
          <p className="text-sm sm:text-base text-foreground-secondary leading-relaxed">
            {t('pricing.pageSubtitle')}
          </p>

          {loadingEntitlement ? (
            <div className="flex justify-center">
              <Skeleton className="h-8 w-48" />
            </div>
          ) : (
            currentEntitlement &&
            currentEntitlement.status === 'ACTIVE' && (
              <div className="px-4 py-2 bg-blue-50 border border-blue-200 text-brand-800 dark:bg-indigo-950/50 dark:border-indigo-500/40 dark:text-indigo-200 rounded-xl text-xs inline-flex items-center gap-2">
                <Shield className="w-4 h-4 text-primary" />
                <span>
                  {t('pricing.currentTier')}:{' '}
                  <strong className="font-mono uppercase">{currentEntitlement.tier}</strong>
                </span>
              </div>
            )
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5 pt-2">
          {plans.map((plan) => {
            const isCurrent =
              plan.tier !== 'FREE' &&
              currentEntitlement?.tier === plan.tier &&
              currentEntitlement.status === 'ACTIVE';

            return (
              <Card
                key={plan.tier}
                variant={plan.isPopular ? 'elevated' : 'default'}
                className={`relative flex flex-col justify-between transition-all duration-200 ${
                  plan.isPopular ? 'border-primary shadow-md ring-1 ring-primary/20' : ''
                }`}
              >
                {plan.badge && (
                  <div className="absolute -top-3 start-1/2 -translate-x-1/2">
                    <span className="px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-primary text-primary-foreground shadow-sm whitespace-nowrap">
                      {plan.badge}
                    </span>
                  </div>
                )}

                <CardHeader className="space-y-3 pb-4">
                  <div className="space-y-1">
                    <CardTitle className="text-lg font-bold text-foreground">{plan.name}</CardTitle>
                    <CardDescription className="text-xs min-h-[36px]">
                      {plan.description}
                    </CardDescription>
                  </div>

                  <div className="flex items-baseline gap-1 pt-2">
                    <span className="text-3xl font-extrabold text-foreground font-mono">
                      {plan.priceFormatted}
                    </span>
                    <span className="text-xs text-muted-foreground font-medium">{plan.cadence}</span>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4 flex-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Included Capabilities
                  </p>
                  <ul className="space-y-2.5 text-xs text-foreground-secondary">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>

                <CardFooter className="pt-4">
                  <Button
                    variant={plan.isPopular ? 'primary' : 'outline'}
                    size="md"
                    className="w-full"
                    disabled={isCurrent}
                    onClick={() => handleSelectTier(plan)}
                  >
                    {plan.tier === 'FREE'
                      ? isAuthenticated
                        ? 'Current Baseline'
                        : 'Get Started Free'
                      : isCurrent
                      ? t('pricing.currentTier')
                      : t('pricing.upgradePlan')}
                  </Button>
                </CardFooter>
              </Card>
            );
          })}
        </div>

        <div className="p-6 rounded-2xl bg-surface-card border border-surface-border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-muted-foreground">
          <div className="flex items-center gap-3">
            <Shield className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <div>
              <p className="font-semibold text-foreground text-sm">
                Server-Verified Financial Security
              </p>
              <p className="mt-0.5 text-foreground-secondary">{t('pricing.secureCheckoutNote')}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="px-2.5 py-1 rounded bg-surface-subtle border border-surface-border font-mono text-[11px] text-foreground-secondary">
              Stripe
            </span>
            <span className="px-2.5 py-1 rounded bg-surface-subtle border border-surface-border font-mono text-[11px] text-foreground-secondary">
              Lemon Squeezy
            </span>
            <span className="px-2.5 py-1 rounded bg-surface-subtle border border-surface-border font-mono text-[11px] text-foreground-secondary">
              Razorpay
            </span>
          </div>
        </div>

        {selectedPlan && (
          <Dialog
            isOpen={isCheckoutModalOpen}
            onClose={() => setIsCheckoutModalOpen(false)}
            title={`${t('pricing.checkoutDialogTitle')} — ${selectedPlan.name}`}
            description="Complete payment setup to activate your tier entitlements immediately."
            maxWidth="md"
          >
            <div className="space-y-5 pt-2">
              {checkoutError && (
                <div
                  role="alert"
                  className="p-3 bg-rose-50 border border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-500/30 dark:text-rose-300 text-xs rounded-xl flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{checkoutError}</span>
                </div>
              )}

              <div className="p-4 rounded-xl bg-surface-elevated border border-surface-border space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">{t('pricing.selectTier')}</span>
                  <span className="font-semibold text-foreground">{selectedPlan.name}</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Billing Cadence</span>
                  <span className="font-mono text-foreground-secondary">Monthly auto-renew</span>
                </div>
                <div className="pt-2 border-t border-surface-border flex items-center justify-between">
                  <span className="text-xs font-medium text-foreground-secondary">Total Due Today</span>
                  <span className="text-lg font-bold text-foreground font-mono">
                    {selectedPlan.priceFormatted}
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-foreground-secondary">
                  {t('pricing.payWithProvider')}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'STRIPE', title: 'Stripe', sub: 'Credit / Debit Card' },
                      { id: 'LEMON_SQUEEZY', title: 'Lemon Squeezy', sub: 'Merchant of Record' },
                      { id: 'RAZORPAY', title: 'Razorpay', sub: 'UPI & NetBanking' },
                    ] as const
                  ).map((prov) => (
                    <button
                      key={prov.id}
                      type="button"
                      onClick={() => setSelectedProvider(prov.id)}
                      className={`p-3 rounded-xl border text-center transition-all ${
                        selectedProvider === prov.id
                          ? 'bg-blue-50 border-primary text-foreground font-semibold dark:bg-indigo-950/50 dark:text-white'
                          : 'bg-surface-elevated border-surface-border text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      <div className="text-xs font-bold">{prov.title}</div>
                      <div className="text-[10px] text-muted-foreground">{prov.sub}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-surface-border">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isCreatingCheckout}
                  onClick={() => setIsCheckoutModalOpen(false)}
                >
                  {t('common.cancel')}
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  isLoading={isCreatingCheckout}
                  onClick={handleInitiateSubscriptionCheckout}
                >
                  {t('pricing.proceedToPayment')}
                </Button>
              </div>
            </div>
          </Dialog>
        )}
      </div>
    </AppShell>
  );
}
