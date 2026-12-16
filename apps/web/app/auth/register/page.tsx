'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LearnovaLogo } from '@/components/brand/learnova-logo';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { Card, CardContent, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  getSupabaseBrowserClient,
  isSupabaseBrowserConfigured,
} from '@/lib/supabase/client';
import {
  User,
  Mail,
  Lock,
  School,
  ShieldCheck,
  ArrowRight,
  Check,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { useI18n } from '@/lib/i18n';

export default function RegisterPage() {
  const router = useRouter();
  const { t } = useI18n();
  const [selectedRole, setSelectedRole] = useState<'STUDENT' | 'BEGINNER'>('STUDENT');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [institution, setInstitution] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessNotice(null);

    if (!name.trim() || !email.trim() || !password) {
      setError('Please fill in all required registration fields.');
      return;
    }

    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    if (!agreed) {
      setError('Please accept the Learnova Academic Integrity & Community Honor Code.');
      return;
    }

    if (!isSupabaseBrowserConfigured()) {
      setError(
        'Supabase authentication is not configured in this environment. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to register accounts.'
      );
      return;
    }

    setIsLoading(true);

    try {
      const supabase = getSupabaseBrowserClient();
      const redirectOrigin = typeof window !== 'undefined' ? window.location.origin : '';

      const cleanUsername =
        name
          .toLowerCase()
          .replace(/[^a-z0-9_]/g, '_')
          .replace(/^_+|_+$/g, '')
          .slice(0, 24) || `scholar_${Date.now().toString(36).slice(-5)}`;

      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: `${redirectOrigin}/auth/callback?next=/dashboard`,
          data: {
            username: cleanUsername,
            display_name: name.trim(),
            role: selectedRole,
            institution: institution.trim() || undefined,
          },
        },
      });

      if (signUpError) {
        setError(signUpError.message);
        setIsLoading(false);
        return;
      }

      if (data.user && !data.session) {
        setSuccessNotice(
          `Account registration initiated! A verification link has been dispatched to ${email.trim()}. Please confirm your email address to begin learning.`
        );
        setIsLoading(false);
      } else if (data.session) {
        router.push('/dashboard');
        router.refresh();
      } else {
        router.push('/dashboard');
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to complete registration due to a network error.'
      );
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface-secondary flex flex-col items-center justify-center p-4 sm:p-6 text-foreground py-12 relative">
      <div className="absolute top-4 end-4">
        <ThemeToggle />
      </div>

      <div className="w-full max-w-lg space-y-6">
        <div className="text-center space-y-2">
          <div className="flex justify-center">
            <LearnovaLogo size="lg" showTagline />
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-foreground tracking-tight mt-4">
            {t('auth.registerHeading')}
          </h1>
          <p className="text-xs text-muted-foreground">{t('auth.registerSubtitle')}</p>
        </div>

        <Card className="border-surface-border bg-surface-card shadow-lg">
          {successNotice ? (
            <div className="p-8 text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-full bg-emerald-50 border border-emerald-200 dark:bg-emerald-950/60 dark:border-emerald-500/40 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h2 className="text-lg font-bold text-foreground">Verification Link Dispatched</h2>
              <p className="text-xs text-foreground-secondary leading-relaxed max-w-sm mx-auto">
                {successNotice}
              </p>
              <div className="pt-4 flex flex-wrap justify-center gap-3">
                <Link href="/auth/verify-email">
                  <Button size="md" variant="outline">
                    Resend / Verification Help
                  </Button>
                </Link>
                <Link href="/auth/login">
                  <Button size="md" variant="primary">
                    Return to Sign In
                  </Button>
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate>
              <CardContent className="space-y-5 pt-6">
                {error && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 dark:bg-rose-950/40 dark:border-rose-500/30 dark:text-rose-300 flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                {/* Onboarding Learning Path */}
                <fieldset className="space-y-2 text-start">
                  <legend className="block text-xs font-semibold uppercase tracking-wider text-foreground-secondary mb-2">
                    Select Onboarding Learning Path
                  </legend>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedRole('STUDENT')}
                      aria-pressed={selectedRole === 'STUDENT'}
                      className={`p-3.5 rounded-xl border text-start transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                        selectedRole === 'STUDENT'
                          ? 'border-brand-600 bg-blue-50 dark:bg-indigo-950/40 dark:border-brand-500 shadow-sm'
                          : 'border-surface-border bg-surface-elevated hover:border-surface-border-hover'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-foreground">Student</span>
                        {selectedRole === 'STUDENT' && (
                          <span className="p-1 rounded-full bg-brand-600 text-white">
                            <Check className="w-3 h-3" />
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-1">
                        Enrolled in formal degrees, bootcamps, or structured tracks.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelectedRole('BEGINNER')}
                      aria-pressed={selectedRole === 'BEGINNER'}
                      className={`p-3.5 rounded-xl border text-start transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                        selectedRole === 'BEGINNER'
                          ? 'border-brand-cyan-600 bg-cyan-50 dark:bg-cyan-950/40 dark:border-brand-cyan-500 shadow-sm'
                          : 'border-surface-border bg-surface-elevated hover:border-surface-border-hover'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-foreground">Beginner</span>
                        {selectedRole === 'BEGINNER' && (
                          <span className="p-1 rounded-full bg-brand-cyan-600 text-white">
                            <Check className="w-3 h-3" />
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-1">
                        Starting a new domain from ground up with foundational guides.
                      </p>
                    </button>
                  </div>

                  <div className="flex items-start gap-2 p-2.5 rounded-xl bg-surface-elevated border border-surface-border text-[11px] text-muted-foreground">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      <strong className="text-foreground-secondary">Educator &amp; Researcher Roles:</strong> To maintain academic integrity, Educator, Creator, and Researcher credentials require institutional accreditation and cannot be self-assigned.
                    </span>
                  </div>
                </fieldset>

                <div className="space-y-3">
                  <Input
                    label={t('auth.fullName')}
                    placeholder="Ada Lovelace"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    leftIcon={<User className="w-4 h-4" />}
                    required
                  />

                  <Input
                    label={t('auth.email')}
                    type="email"
                    placeholder="ada@university.edu"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    leftIcon={<Mail className="w-4 h-4" />}
                    helperText="Use your institutional email for expedited domain verification."
                    required
                    autoComplete="email"
                  />

                  <Input
                    label="University / Organization (Optional)"
                    placeholder="Oxford University / Self-Directed"
                    value={institution}
                    onChange={(e) => setInstitution(e.target.value)}
                    leftIcon={<School className="w-4 h-4" />}
                  />

                  <Input
                    label={t('auth.password')}
                    type="password"
                    placeholder="At least 8 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    leftIcon={<Lock className="w-4 h-4" />}
                    required
                    autoComplete="new-password"
                  />

                  <Input
                    label="Confirm Password"
                    type="password"
                    placeholder="Re-enter your password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    leftIcon={<Lock className="w-4 h-4" />}
                    error={
                      confirmPassword && password !== confirmPassword
                        ? 'Passwords do not match'
                        : undefined
                    }
                    required
                    autoComplete="new-password"
                  />
                </div>

                <label className="flex items-start gap-2.5 text-xs text-foreground-secondary cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={agreed}
                    onChange={(e) => setAgreed(e.target.checked)}
                    className="rounded border-surface-border text-primary focus:ring-primary mt-0.5"
                  />
                  <span>
                    I agree to uphold the{' '}
                    <strong className="text-foreground">Terms of Service</strong> and pledge adherence to the{' '}
                    <strong className="text-foreground">Learnova Academic Integrity Honor Code</strong>.
                  </span>
                </label>

                <Button
                  type="submit"
                  size="md"
                  className="w-full mt-2"
                  isLoading={isLoading}
                  rightIcon={<ArrowRight className="w-4 h-4 rtl:rotate-180" />}
                >
                  {isLoading ? t('auth.creatingAccount') : t('auth.createAccountBtn')}
                </Button>
              </CardContent>

              <CardFooter className="justify-center border-t border-surface-border py-4 text-xs text-muted-foreground">
                {t('auth.alreadyHaveAccount')}{' '}
                <Link href="/auth/login" className="ms-1 font-semibold text-primary hover:underline">
                  {t('auth.signIn')}
                </Link>
              </CardFooter>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}
