'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { LearnovaLogo } from '@/components/brand/learnova-logo';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { Card, CardContent, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  getSupabaseBrowserClient,
  isSupabaseBrowserConfigured,
} from '@/lib/supabase/client';
import { Lock, Mail, ArrowRight, Github, AlertCircle, CheckCircle2, ShieldCheck } from 'lucide-react';
import { sanitizeRedirectUrl } from '@/lib/security/redirect';
import { useI18n } from '@/lib/i18n';

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  auth_unconfigured:
    'Supabase authentication environment variables are not configured in this local environment. Configure NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY, or use RSBVP Demo Mode.',
  session_expired: 'Your session has expired. Please sign in again to continue.',
  oauth_exchange_failed: 'Authentication link expired or could not be verified. Please request a new link or sign in.',
  oauth_error: 'External OAuth sign-in was cancelled or returned an error.',
};

function LoginForm() {
  const router = useRouter();
  const { t } = useI18n();
  const searchParams = useSearchParams();
  const nextUrl = sanitizeRedirectUrl(searchParams.get('next'), '/dashboard');
  const queryError = searchParams.get('error');
  const queryReset = searchParams.get('reset');
  const queryVerified = searchParams.get('verified');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isOauthLoading, setIsOauthLoading] = useState(false);
  const [error, setError] = useState(
    queryError ? AUTH_ERROR_MESSAGES[queryError] || 'Authentication error occurred.' : ''
  );
  const [notice, setNotice] = useState(
    queryReset === 'success'
      ? 'Your password has been updated. Sign in with your new credentials.'
      : queryVerified === 'success'
      ? 'Email address verified. You may now sign in.'
      : ''
  );
  const [needsEmailConfirm, setNeedsEmailConfirm] = useState(false);

  useEffect(() => {
    if (queryError && AUTH_ERROR_MESSAGES[queryError]) {
      setError(AUTH_ERROR_MESSAGES[queryError]);
    }
  }, [queryError]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setNeedsEmailConfirm(false);

    if (!email.trim() || !password) {
      setError('Please provide both your academic email and password.');
      return;
    }

    if (!isSupabaseBrowserConfigured()) {
      setError(AUTH_ERROR_MESSAGES.auth_unconfigured);
      return;
    }

    setIsLoading(true);

    try {
      const supabase = getSupabaseBrowserClient();
      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (authError) {
        if (authError.message.includes('Invalid login credentials')) {
          setError('Invalid email or password. Please verify your credentials.');
        } else if (authError.message.includes('Email not confirmed')) {
          setNeedsEmailConfirm(true);
          setError('Your email has not been confirmed yet. Please verify via the link sent to your inbox.');
        } else {
          setError(authError.message);
        }
        setIsLoading(false);
        return;
      }

      if (data.session) {
        router.push(nextUrl);
        router.refresh();
      } else {
        router.push('/dashboard');
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'A network error occurred while connecting to authentication servers.'
      );
      setIsLoading(false);
    }
  };

  const handleResendConfirmation = async () => {
    if (!email.trim()) return;
    if (!isSupabaseBrowserConfigured()) {
      setError(AUTH_ERROR_MESSAGES.auth_unconfigured);
      return;
    }
    try {
      const supabase = getSupabaseBrowserClient();
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const { error: resendErr } = await supabase.auth.resend({
        type: 'signup',
        email: email.trim(),
        options: { emailRedirectTo: `${origin}/auth/callback?next=/dashboard` },
      });
      if (resendErr) {
        setError(resendErr.message);
      } else {
        setNotice(`Verification link re-sent to ${email.trim()}.`);
        setError('');
        setNeedsEmailConfirm(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to resend confirmation email.');
    }
  };

  const handleGithubOAuth = async () => {
    setError('');
    setNotice('');

    if (!isSupabaseBrowserConfigured()) {
      setError(AUTH_ERROR_MESSAGES.auth_unconfigured);
      return;
    }

    setIsOauthLoading(true);

    try {
      const supabase = getSupabaseBrowserClient();
      const redirectOrigin = typeof window !== 'undefined' ? window.location.origin : '';
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'github',
        options: {
          redirectTo: `${redirectOrigin}/auth/callback?next=${encodeURIComponent(nextUrl)}`,
        },
      });

      if (oauthError) {
        setNotice(
          'GitHub OAuth provider is not enabled on this Supabase project. Please sign in with email and password.'
        );
        setIsOauthLoading(false);
      }
    } catch {
      setNotice(
        'GitHub OAuth provider is unavailable. Please sign in with email and password.'
      );
      setIsOauthLoading(false);
    }
  };

  return (
    <Card className="border-surface-border bg-surface-card shadow-lg">
      <form onSubmit={handleSubmit} noValidate>
        <CardContent className="space-y-4 pt-6">
          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 dark:bg-rose-950/40 dark:border-rose-500/30 dark:text-rose-300 space-y-2"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400 mt-0.5" />
                <span>{error}</span>
              </div>
              {needsEmailConfirm && (
                <button
                  type="button"
                  onClick={handleResendConfirmation}
                  className="text-xs font-semibold underline text-rose-700 dark:text-rose-200 hover:opacity-80"
                >
                  Resend verification email
                </button>
              )}
            </div>
          )}

          {notice && (
            <div
              role="status"
              className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-500/30 dark:text-emerald-300 flex items-start gap-2"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" />
              <span>{notice}</span>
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

          <Input
            label={t('auth.password')}
            type="password"
            placeholder="••••••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            leftIcon={<Lock className="w-4 h-4" />}
            required
            autoComplete="current-password"
          />

          <div className="flex items-center justify-between text-xs pt-0.5">
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Encrypted cookie session</span>
            </span>
            <Link
              href="/auth/forgot-password"
              className="font-semibold text-primary hover:underline"
            >
              {t('auth.forgotPassword')}
            </Link>
          </div>

          <Button
            type="submit"
            size="md"
            className="w-full mt-2"
            isLoading={isLoading}
            rightIcon={<ArrowRight className="w-4 h-4 rtl:rotate-180" />}
          >
            {isLoading ? t('auth.signingIn') : t('auth.signIn')}
          </Button>

          <div className="relative my-4">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-surface-border" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-surface-card px-2.5 text-muted-foreground font-mono text-[11px]">
                OAuth &amp; Recovery
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              isLoading={isOauthLoading}
              onClick={handleGithubOAuth}
              leftIcon={<Github className="w-4 h-4" />}
              className="w-full"
            >
              GitHub OAuth
            </Button>
            <Link href="/auth/verify-email" className="w-full">
              <Button type="button" variant="outline" size="sm" className="w-full">
                Verify Email Link
              </Button>
            </Link>
          </div>
        </CardContent>

        <CardFooter className="justify-center border-t border-surface-border py-4 text-xs text-muted-foreground">
          {t('auth.dontHaveAccount')}{' '}
          <Link href="/auth/register" className="ms-1 font-semibold text-primary hover:underline">
            {t('auth.signUp')}
          </Link>
        </CardFooter>
      </form>
    </Card>
  );
}

export default function LoginPage() {
  const { t } = useI18n();

  return (
    <div className="min-h-screen bg-surface-secondary flex flex-col items-center justify-center p-4 sm:p-6 text-foreground relative">
      <div className="absolute top-4 end-4">
        <ThemeToggle />
      </div>

      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="flex justify-center">
            <LearnovaLogo size="lg" showTagline />
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-foreground tracking-tight mt-4">
            {t('auth.signInHeading')}
          </h1>
          <p className="text-xs text-muted-foreground">{t('auth.signInSubtitle')}</p>
        </div>

        <Suspense
          fallback={<div className="h-96 rounded-2xl bg-surface-card border border-surface-border animate-pulse" />}
        >
          <LoginForm />
        </Suspense>

        <p className="text-center text-[11px] text-muted-foreground">
          Knowledge over popularity &middot; Zero-trust verification &middot; Learnova
        </p>
      </div>
    </div>
  );
}
