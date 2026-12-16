'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { LearnovaLogo } from '@/components/brand/learnova-logo';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { LanguageSwitcher } from '@/components/layout/language-switcher';
import { useI18n } from '@/lib/i18n';
import { Card, CardContent, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  getSupabaseBrowserClient,
  isSupabaseBrowserConfigured,
} from '@/lib/supabase/client';
import { Mail, CheckCircle2, AlertCircle, ArrowLeft } from 'lucide-react';

export default function VerifyEmailPage() {
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const handleResend = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSent(false);

    if (!email.trim()) {
      setError(t('auth.enterRegisteredEmailError'));
      return;
    }

    if (!isSupabaseBrowserConfigured()) {
      setError(t('auth.supabaseNotConfigured'));
      return;
    }

    setIsLoading(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const { error: resendErr } = await supabase.auth.resend({
        type: 'signup',
        email: email.trim(),
        options: {
          emailRedirectTo: `${origin}/auth/callback?next=/dashboard`,
        },
      });
      if (resendErr) {
        setError(resendErr.message);
      } else {
        setSent(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to resend verification email.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface-secondary flex flex-col items-center justify-center p-4 sm:p-6 text-foreground relative">
      <div className="absolute top-4 end-4 flex items-center gap-2">
        <LanguageSwitcher menuId="verify-email-lang-menu" />
        <ThemeToggle />
      </div>

      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="flex justify-center">
            <LearnovaLogo size="lg" showTagline />
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-foreground tracking-tight mt-4">
            {t('auth.verifyHeading')}
          </h1>
          <p className="text-xs text-muted-foreground">
            {t('auth.verifySubtitle')}
          </p>
        </div>

        <Card className="border-surface-border bg-surface-card shadow-lg">
          <form onSubmit={handleResend} noValidate>
            <CardContent className="space-y-4 pt-6">
              {error && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 dark:bg-rose-950/40 dark:border-rose-500/30 dark:text-rose-300 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {sent && (
                <div
                  role="status"
                  className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-500/30 dark:text-emerald-300 flex items-start gap-2"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" />
                  <span>
                    {t('auth.verificationDispatched', { email: email.trim() })}
                  </span>
                </div>
              )}

              <Input
                label={t('auth.registeredEmailLabel')}
                type="email"
                placeholder="ada@university.edu"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                leftIcon={<Mail className="w-4 h-4" />}
                required
                autoComplete="email"
              />

              <Button type="submit" size="md" className="w-full" isLoading={isLoading}>
                {t('auth.resendVerificationBtn')}
              </Button>
            </CardContent>
            <CardFooter className="justify-center border-t border-surface-border py-4 text-xs">
              <Link
                href="/auth/login"
                className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline"
              >
                <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
                <span>{t('auth.backToSignIn')}</span>
              </Link>
            </CardFooter>
          </form>
        </Card>
      </div>
    </div>
  );
}
