'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog } from '@/components/ui/dialog';
import { createCheckoutSession, getMyEntitlements, formatMonetaryAmount } from '@/lib/monetization';
import { useI18n } from '@/lib/i18n';
import { isSafeCheckoutUrl } from '@/lib/security/redirect';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import type {
  SubscriptionTier,
  PaymentProvider,
  UserEntitlement,
} from '@platform/types';
import { TIER_PRICING_CENTS, TIER_ENTITLEMENT_FEATURES } from '@platform/types';
import {
  Sparkles,
  Check,
  Shield,
  CreditCard,
  Building,
  GraduationCap,
  Video,
  ArrowRight,
  AlertCircle,
  HelpCircle,
} from 'lucide-react';

interface PricingPlan {
  tier: SubscriptionTier;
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
  const [currentEntitlement, setCurrentEntitlement] = useState<UserEntitlement | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [selectedPlan, setSelectedPlan] = useState<PricingPlan | null>(null);
  const [selectedProvider, setSelectedProvider] = useState<PaymentProvider>('STRIPE');
  const [isCheckoutModalOpen, setIsCheckoutModalOpen] = useState(false);
  const [isCreatingCheckout, setIsCreatingCheckout] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  useEffect(() => {
    async function checkAuthAndEntitlements() {
      try {
        const supabase = getSupabaseBrowserClient();
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (session?.user) {
          setIsAuthenticated(true);
          try {
            const entRes = await getMyEntitlements();
            if (entRes.success && entRes.data) {
              setCurrentEntitlement(entRes.data);
            }
          } catch {
            // Guest or entitlement fetch failed
          }
        }
      } catch {
        // Not authenticated
      }
    }
    checkAuthAndEntitlements();
  }, []);

  const plans: PricingPlan[] = [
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
        'Interactive code playgrounds & formal verifiers',
        'Offline PDF lecture monographs and slides',
        'Peer discussion & solution review community access',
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
        'Full unlimited platform access across all tracks',
        'SAML 2.0 / Single Sign-On (SSO) integration',
        'Dedicated compute instances for AI models',
        'SLA-backed priority academic support',
      ],
    },
  ];

  const handleSelectTier = (plan: PricingPlan) => {
    if (!isAuthenticated) {
      router.push(`/auth/login?next=${encodeURIComponent('/pricing')}&message=Please sign in to select a membership tier`);
      return;
    }
    setSelectedPlan(plan);
    setIsCheckoutModalOpen(true);
  };

  const handleInitiateSubscriptionCheckout = async () => {
    if (!selectedPlan) return;

    setIsCreatingCheckout(true);
    setCheckoutError(null);

    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const successUrl = `${origin}/checkout/success?session_id={CHECKOUT_SESSION_ID}&tier=${selectedPlan.tier}`;
      const cancelUrl = `${origin}/checkout/cancel?tier=${selectedPlan.tier}`;

      // Server validates pricing and generates authorized checkout URL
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
          setCheckoutError('Security Error: Received untrusted payment checkout gateway destination.');
        }
      } else {
        setCheckoutError('Failed to initialize subscription checkout. Please try again.');
      }
    } catch (err: unknown) {
      setCheckoutError((err instanceof Error ? err.message : null) || 'Payment service unreachable. Please retry shortly.');
    } finally {
      setIsCreatingCheckout(false);
    }
  };

  return (
    <AppShell>
      <div className="space-y-12 max-w-6xl mx-auto pb-20">
        {/* Header Banner */}
        <div className="text-center space-y-4 max-w-3xl mx-auto pt-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-brand-indigo-500/30 bg-brand-indigo-950/40 text-brand-indigo-300 text-xs font-medium">
            <Sparkles className="w-3.5 h-3.5 text-brand-indigo-400" />
            <span>Learnova Academic Membership</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight">
            {t('pricing.pageTitle')}
          </h1>
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
            {t('pricing.pageSubtitle')}
          </p>

          {currentEntitlement && currentEntitlement.status === 'ACTIVE' && (
            <div className="p-3 bg-brand-indigo-950/50 border border-brand-indigo-500/40 rounded-xl text-xs text-brand-indigo-200 inline-flex items-center gap-2">
              <Shield className="w-4 h-4 text-brand-indigo-400" />
              <span>
                {t('pricing.currentTier')}:{' '}
                <strong className="text-white font-mono uppercase">{currentEntitlement.tier}</strong>
              </span>
            </div>
          )}
        </div>

        {/* Pricing Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4">
          {plans.map((plan) => {
            const isCurrent = currentEntitlement?.tier === plan.tier && currentEntitlement.status === 'ACTIVE';

            return (
              <Card
                key={plan.tier}
                variant={plan.isPopular ? 'elevated' : 'default'}
                className={`relative flex flex-col justify-between transition-all duration-200 ${
                  plan.isPopular
                    ? 'border-brand-indigo-500/70 shadow-lg shadow-brand-indigo-500/10'
                    : 'border-surface-border'
                }`}
              >
                {plan.badge && (
                  <div className="absolute -top-3 start-1/2 -translate-x-1/2">
                    <span className="px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-brand-indigo-600 text-white shadow-md">
                      {plan.badge}
                    </span>
                  </div>
                )}

                <CardHeader className="space-y-3 pb-4">
                  <div className="space-y-1">
                    <CardTitle className="text-lg font-bold text-white">{plan.name}</CardTitle>
                    <CardDescription className="text-xs text-slate-400 min-h-[32px]">
                      {plan.description}
                    </CardDescription>
                  </div>

                  <div className="flex items-baseline gap-1 pt-2">
                    <span className="text-3xl sm:text-4xl font-extrabold text-white font-mono">
                      {plan.priceFormatted}
                    </span>
                    <span className="text-xs text-slate-400 font-medium">{plan.cadence}</span>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4 flex-1">
                  <div className="pt-2 border-t border-surface-border/60">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-3">
                      Included Capabilities
                    </p>
                    <ul className="space-y-2.5 text-xs text-slate-300">
                      {plan.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2.5">
                          <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </CardContent>

                <CardFooter className="pt-4 border-t border-surface-border/60">
                  <Button
                    variant={plan.isPopular ? 'primary' : 'secondary'}
                    size="md"
                    className="w-full"
                    disabled={isCurrent}
                    onClick={() => handleSelectTier(plan)}
                  >
                    {isCurrent ? t('pricing.currentTier') : `${t('pricing.upgradePlan')} (${plan.name})`}
                  </Button>
                </CardFooter>
              </Card>
            );
          })}
        </div>

        {/* Security & Guarantee Notice */}
        <div className="p-6 rounded-2xl bg-surface-elevated/40 border border-surface-border flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <div className="flex items-center gap-3">
            <Shield className="w-6 h-6 text-emerald-400 shrink-0" />
            <div>
              <p className="font-semibold text-white text-sm">Enterprise-Grade Financial Security</p>
              <p className="mt-0.5 text-slate-300">
                {t('pricing.secureCheckoutNote')}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="px-2.5 py-1 rounded bg-surface-subtle border border-surface-border font-mono text-[11px] text-slate-300">
              Stripe Verified
            </span>
            <span className="px-2.5 py-1 rounded bg-surface-subtle border border-surface-border font-mono text-[11px] text-slate-300">
              Lemon Squeezy
            </span>
            <span className="px-2.5 py-1 rounded bg-surface-subtle border border-surface-border font-mono text-[11px] text-slate-300">
              Razorpay UPI
            </span>
          </div>
        </div>

        {/* Checkout Modal Dialog */}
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
                <div className="p-3 bg-red-950/40 border border-red-500/30 text-red-300 text-xs rounded-xl flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{checkoutError}</span>
                </div>
              )}

              {/* Order Summary */}
              <div className="p-4 rounded-xl bg-surface-subtle border border-surface-border space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">{t('pricing.selectTier')}</span>
                  <span className="font-semibold text-white">{selectedPlan.name}</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">Billing Cadence</span>
                  <span className="font-mono text-slate-300">Monthly auto-renew</span>
                </div>
                <div className="pt-2 border-t border-surface-border flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-300">Total Due Today</span>
                  <span className="text-lg font-bold text-white font-mono">
                    {selectedPlan.priceFormatted}
                  </span>
                </div>
              </div>

              {/* Provider Selection */}
              <div className="space-y-2">
                <label className="block text-xs font-medium text-slate-300">
                  {t('pricing.payWithProvider')}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedProvider('STRIPE')}
                    className={`p-3 rounded-xl border text-center transition-all ${
                      selectedProvider === 'STRIPE'
                        ? 'bg-brand-indigo-600/20 border-brand-indigo-500 text-white font-semibold'
                        : 'bg-surface-subtle border-surface-border text-slate-400 hover:text-white'
                    }`}
                  >
                    <div className="text-xs font-bold">Stripe</div>
                    <div className="text-[10px] text-slate-400">Credit / Debit Card</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedProvider('LEMON_SQUEEZY')}
                    className={`p-3 rounded-xl border text-center transition-all ${
                      selectedProvider === 'LEMON_SQUEEZY'
                        ? 'bg-brand-indigo-600/20 border-brand-indigo-500 text-white font-semibold'
                        : 'bg-surface-subtle border-surface-border text-slate-400 hover:text-white'
                    }`}
                  >
                    <div className="text-xs font-bold">Lemon Squeezy</div>
                    <div className="text-[10px] text-slate-400">Merchant of Record</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedProvider('RAZORPAY')}
                    className={`p-3 rounded-xl border text-center transition-all ${
                      selectedProvider === 'RAZORPAY'
                        ? 'bg-brand-indigo-600/20 border-brand-indigo-500 text-white font-semibold'
                        : 'bg-surface-subtle border-surface-border text-slate-400 hover:text-white'
                    }`}
                  >
                    <div className="text-xs font-bold">Razorpay</div>
                    <div className="text-[10px] text-slate-400">UPI &amp; NetBanking</div>
                  </button>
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
