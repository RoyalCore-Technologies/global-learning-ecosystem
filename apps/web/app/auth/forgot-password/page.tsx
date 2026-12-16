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
import { Mail, ArrowLeft, CheckCircle2, AlertCircle } from 'lucide-react';

export default function ForgotPasswordPage() {
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!email.trim()) {
      setError(t('auth.enterEmailError'));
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
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        {
          redirectTo: `${origin}/auth/callback?next=/auth/reset-password`,
        }
      );

      if (resetError) {
        setError(resetError.message);
      } else {
        setSent(true);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t('errors.tryAgain')
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface-secondary flex flex-col items-center justify-center p-4 sm:p-6 text-foreground relative">
      <div className="absolute top-4 end-4 flex items-center gap-2">
        <LanguageSwitcher menuId="forgot-password-lang-menu" />
        <ThemeToggle />
      </div>

      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="flex justify-center">
            <LearnovaLogo size="lg" showTagline />
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-foreground tracking-tight mt-4">
            {t('auth.forgotHeading')}
          </h1>
          <p className="text-xs text-muted-foreground">
            {t('auth.forgotSubtitle')}
          </p>
        </div>

        <Card className="border-surface-border bg-surface-card shadow-lg">
          {sent ? (
            <CardContent className="pt-6 text-center space-y-4">
              <div className="w-12 h-12 mx-auto rounded-full bg-emerald-50 border border-emerald-200 dark:bg-emerald-950/60 dark:border-emerald-500/40 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h2 className="text-base font-bold text-foreground">{t('auth.recoverySentTitle')}</h2>
              <p className="text-xs text-foreground-secondary leading-relaxed">
                {t('auth.recoverySentDesc', { email: email.trim() })}
              </p>
              <Link href="/auth/login" className="inline-block pt-2">
                <Button size="sm" variant="primary">
                  {t('auth.returnToSignIn')}
                </Button>
              </Link>
            </CardContent>
          ) : (
            <form onSubmit={handleSubmit} noValidate>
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

                <Input
                  label={t('auth.email')}
                  type="email"
                  placeholder="learner@university.edu"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  leftIcon={<Mail className="w-4 h-4" />}
                  required
                  autoComplete="email"
                />

                <Button type="submit" size="md" className="w-full" isLoading={isLoading}>
                  {t('auth.sendRecoveryLink')}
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
          )}
        </Card>
      </div>
    </div>
  );
}
