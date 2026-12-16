'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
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
import { Lock, CheckCircle2, AlertCircle, ShieldCheck } from 'lucide-react';

export default function ResetPasswordPage() {
  const router = useRouter();
  const { t } = useI18n();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [hasRecoverySession, setHasRecoverySession] = useState<boolean | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (!isSupabaseBrowserConfigured()) {
      setHasRecoverySession(false);
      return;
    }
    const supabase = getSupabaseBrowserClient();
    supabase.auth
      .getSession()
      .then(({ data: { session } }) => {
        setHasRecoverySession(Boolean(session));
      })
      .catch(() => {
        setHasRecoverySession(false);
      });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (password.length < 8) {
      setError(t('auth.passwordTooShort'));
      return;
    }

    if (password !== confirmPassword) {
      setError(t('auth.passwordsMismatch'));
      return;
    }

    if (!isSupabaseBrowserConfigured()) {
      setError(t('auth.supabaseNotConfigured'));
      return;
    }

    setIsLoading(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError(updateError.message);
      } else {
        setSuccess(true);
        setTimeout(() => {
          router.push('/auth/login?reset=success');
        }, 1800);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface-secondary flex flex-col items-center justify-center p-4 sm:p-6 text-foreground relative">
      <div className="absolute top-4 end-4 flex items-center gap-2">
        <LanguageSwitcher menuId="reset-password-lang-menu" />
        <ThemeToggle />
      </div>

      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="flex justify-center">
            <LearnovaLogo size="lg" showTagline />
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-foreground tracking-tight mt-4">
            {t('auth.resetHeading')}
          </h1>
          <p className="text-xs text-muted-foreground">
            {t('auth.resetSubtitle')}
          </p>
        </div>

        <Card className="border-surface-border bg-surface-card shadow-lg">
          {success ? (
            <CardContent className="pt-6 text-center space-y-4">
              <div className="w-12 h-12 mx-auto rounded-full bg-emerald-50 border border-emerald-200 dark:bg-emerald-950/60 dark:border-emerald-500/40 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h2 className="text-base font-bold text-foreground">{t('auth.passwordUpdatedTitle')}</h2>
              <p className="text-xs text-foreground-secondary">
                {t('auth.passwordUpdatedDesc')}
              </p>
            </CardContent>
          ) : hasRecoverySession === false ? (
            <CardContent className="pt-6 text-center space-y-4">
              <div className="w-12 h-12 mx-auto rounded-full bg-amber-50 border border-amber-200 dark:bg-amber-950/60 dark:border-amber-500/40 flex items-center justify-center text-amber-600 dark:text-amber-400">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h2 className="text-base font-bold text-foreground">{t('auth.recoveryRequiredTitle')}</h2>
              <p className="text-xs text-foreground-secondary leading-relaxed">
                {t('auth.recoveryRequiredDesc')}
              </p>
              <Link href="/auth/forgot-password" className="inline-block">
                <Button size="sm" variant="primary">
                  {t('auth.requestRecoveryLink')}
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
                  label={t('auth.newPasswordLabel')}
                  type="password"
                  placeholder={t('auth.newPasswordPlaceholder')}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  leftIcon={<Lock className="w-4 h-4" />}
                  required
                  autoComplete="new-password"
                />

                <Input
                  label={t('auth.confirmPasswordLabel')}
                  type="password"
                  placeholder={t('auth.confirmPasswordPlaceholder')}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  leftIcon={<Lock className="w-4 h-4" />}
                  required
                  autoComplete="new-password"
                />

                <Button type="submit" size="md" className="w-full" isLoading={isLoading}>
                  {t('auth.updatePasswordBtn')}
                </Button>
              </CardContent>
              <CardFooter className="justify-center border-t border-surface-border py-4 text-xs">
                <Link href="/auth/login" className="font-semibold text-primary hover:underline">
                  {t('auth.returnToSignIn')}
                </Link>
              </CardFooter>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}
