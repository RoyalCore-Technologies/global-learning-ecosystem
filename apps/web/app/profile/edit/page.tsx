'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { AppShell } from '@/components/layout/app-shell';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { LoadingSpinner } from '@/components/ui/feedback';
import { useAuth } from '@/lib/auth/auth-context';
import { apiClient } from '@/lib/api-client';
import { useI18n } from '@/lib/i18n';
import {
  SUPPORTED_LANGUAGES,
  isSupportedLanguage,
  type SupportedLanguage,
  type Profile,
} from '@platform/types';
import { cn } from '@/lib/utils';
import {
  User,
  Link as LinkIcon,
  Bell,
  Save,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Globe,
} from 'lucide-react';

export default function EditProfilePage() {
  const router = useRouter();
  const { refreshProfile } = useAuth();
  const { t, language: activeLang, setLanguage } = useI18n();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [displayName, setDisplayName] = useState('');
  const [headline, setHeadline] = useState('');
  const [bio, setBio] = useState('');
  const [skillsString, setSkillsString] = useState('');
  const [githubUrl, setGithubUrl] = useState('');
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [selectedLanguage, setSelectedLanguage] = useState<SupportedLanguage>(activeLang);

  const [inAppComments, setInAppComments] = useState(true);
  const [inAppUpvotes, setInAppUpvotes] = useState(true);
  const [inAppEndorsements, setInAppEndorsements] = useState(true);
  const [inAppFollows, setInAppFollows] = useState(true);
  const [inAppSystem, setInAppSystem] = useState(true);
  const [emailDigest, setEmailDigest] = useState(true);
  const [emailAnnouncements, setEmailAnnouncements] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiClient<Profile>('profiles/me')
      .then((res) => {
        if (res.data) {
          const p = res.data;
          setProfile(p);
          setDisplayName(p.display_name || '');
          setHeadline(p.headline || '');
          setBio(p.bio || '');
          setSkillsString((p.skills || []).join(', '));
          setGithubUrl(p.github_url || '');
          setLinkedinUrl(p.linkedin_url || '');
          setWebsiteUrl(p.website_url || '');

          if (p.preferred_language && isSupportedLanguage(p.preferred_language)) {
            setSelectedLanguage(p.preferred_language);
          }

          if (p.notification_preferences) {
            const prefs = p.notification_preferences;
            setInAppComments(prefs.in_app?.comments ?? true);
            setInAppUpvotes(prefs.in_app?.upvotes ?? true);
            setInAppEndorsements(prefs.in_app?.endorsements ?? true);
            setInAppFollows(prefs.in_app?.follows ?? true);
            setInAppSystem(prefs.in_app?.system ?? true);
            setEmailDigest(prefs.email?.weekly_digest ?? true);
            setEmailAnnouncements(prefs.email?.major_announcements ?? true);
          }
        }
      })
      .catch((err) => {
        setErrorMessage(err instanceof Error ? err.message : 'Failed to load profile.');
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSuccessMessage(null);
    setErrorMessage(null);

    const skills = skillsString
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    const payload = {
      display_name: displayName.trim(),
      headline: headline.trim() || undefined,
      bio: bio.trim() || undefined,
      skills,
      github_url: githubUrl.trim() || undefined,
      linkedin_url: linkedinUrl.trim() || undefined,
      website_url: websiteUrl.trim() || undefined,
      preferred_language: selectedLanguage,
      notification_preferences: {
        in_app: {
          comments: inAppComments,
          upvotes: inAppUpvotes,
          endorsements: inAppEndorsements,
          follows: inAppFollows,
          system: inAppSystem,
        },
        email: {
          weekly_digest: emailDigest,
          major_announcements: emailAnnouncements,
        },
      },
    };

    try {
      const res = await apiClient<Profile>('profiles/me', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });

      if (res.data) {
        await setLanguage(selectedLanguage, false);
        await refreshProfile();
        setSuccessMessage(t('settings.savedSuccessfully'));
        setTimeout(() => {
          if (profile?.username) {
            router.push(`/profile/${profile.username}`);
          }
        }, 1200);
      }
    } catch (err: unknown) {
      setErrorMessage((err instanceof Error ? err.message : null) || t('settings.saveError'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <AppShell>
        <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
          <LoadingSpinner size="lg" />
          <p className="text-xs text-muted-foreground font-mono">
            Loading your profile preferences...
          </p>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="max-w-3xl mx-auto space-y-6 pb-16">
        <div className="flex items-center justify-between">
          <Link
            href={profile ? `/profile/${profile.username}` : '/dashboard'}
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
            <span>Back to Profile</span>
          </Link>
          <span className="text-xs text-muted-foreground font-mono">Profile Settings</span>
        </div>

        {successMessage && (
          <div
            role="status"
            className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 dark:bg-emerald-950/70 dark:border-emerald-500/50 dark:text-emerald-300 flex items-center gap-3 text-xs"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>{successMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 dark:bg-rose-950/70 dark:border-rose-500/50 dark:text-rose-300 flex items-center gap-3 text-xs"
          >
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <span>{errorMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          <Card variant="elevated">
            <CardHeader className="pb-3">
              <div className="flex items-center gap-2 text-foreground">
                <User className="w-4 h-4 text-primary" />
                <CardTitle className="text-base font-bold">
                  Scholar Identity &amp; Credentials
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 pt-4">
              <Input
                label="Display Name *"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Dr. Alex Rivera"
                required
              />

              <Input
                label="Academic Headline"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="e.g. Doctoral Researcher in Distributed Systems & Quantum Circuits"
                helperText="Max 160 characters"
                maxLength={160}
              />

              <Textarea
                label="Scholarly Biography"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Detail your academic background, research inquiries, active projects, or teaching areas..."
                helperText="Max 2,000 characters"
                rows={4}
                maxLength={2000}
              />

              <Input
                label="Research Disciplines & Skills"
                value={skillsString}
                onChange={(e) => setSkillsString(e.target.value)}
                placeholder="rust, distributed-systems, peano-arithmetic, machine-learning"
                helperText="Separate tags with commas. These will be highlighted on your profile."
              />
            </CardContent>
          </Card>

          <Card variant="elevated">
            <CardHeader className="pb-3">
              <div className="flex items-center gap-2 text-foreground">
                <LinkIcon className="w-4 h-4 text-primary" />
                <CardTitle className="text-base font-bold">
                  Academic Presence &amp; External Repositories
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 pt-4">
              <Input
                label="GitHub Profile URL"
                type="url"
                value={githubUrl}
                onChange={(e) => setGithubUrl(e.target.value)}
                placeholder="https://github.com/username"
              />
              <Input
                label="LinkedIn Profile URL"
                type="url"
                value={linkedinUrl}
                onChange={(e) => setLinkedinUrl(e.target.value)}
                placeholder="https://linkedin.com/in/username"
              />
              <Input
                label="Personal Research Website URL"
                type="url"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://scholar.research.edu"
              />
            </CardContent>
          </Card>

          <Card variant="elevated">
            <CardHeader className="pb-3">
              <div className="flex items-center gap-2 text-foreground">
                <Globe className="w-4 h-4 text-primary" />
                <CardTitle className="text-base font-bold">{t('settings.languageAndRegion')}</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 pt-4">
              <div>
                <p className="text-xs font-semibold text-foreground-secondary mb-1">
                  {t('settings.interfaceLanguage')}
                </p>
                <p className="text-[11px] text-muted-foreground mb-3">
                  {t('settings.interfaceLanguageDesc')}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {SUPPORTED_LANGUAGES.map((lang) => {
                    const isSelected = selectedLanguage === lang.code;
                    return (
                      <button
                        type="button"
                        key={lang.code}
                        onClick={() => setSelectedLanguage(lang.code)}
                        className={cn(
                          'flex items-center justify-between p-3 rounded-xl border text-start transition-all',
                          isSelected
                            ? 'bg-blue-50 border-primary text-foreground dark:bg-indigo-950/60 dark:text-white shadow-sm'
                            : 'bg-surface-card border-surface-border text-foreground-secondary hover:border-surface-border-hover hover:text-foreground'
                        )}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold">{lang.nativeLabel}</span>
                            <span className="text-[11px] text-muted-foreground">({lang.label})</span>
                            {lang.isRTL && (
                              <span className="text-[9px] px-1.5 rounded bg-blue-100 text-brand-700 border border-blue-200 dark:bg-indigo-950 dark:text-indigo-300 dark:border-indigo-500/30">
                                RTL
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-muted-foreground font-mono">
                            BCP 47: {lang.bcp47} &bull; {lang.dir.toUpperCase()}
                          </span>
                        </div>
                        {isSelected && <CheckCircle2 className="w-4 h-4 text-primary shrink-0 ms-2" />}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-3 p-3 rounded-xl bg-surface-subtle border border-surface-border text-[11px] text-muted-foreground flex items-start gap-2">
                  <span className="text-primary font-bold shrink-0">&bull;</span>
                  <span>{t('settings.courseLanguageNote')}</span>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card variant="elevated">
            <CardHeader className="pb-3">
              <div className="flex items-center gap-2 text-foreground">
                <Bell className="w-4 h-4 text-primary" />
                <CardTitle className="text-base font-bold">
                  Notification &amp; Alert Preferences
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 pt-4">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                  In-App Notification Alerts
                </h3>
                <div className="space-y-2.5">
                  {[
                    {
                      label: 'Discussion replies to your posts and comments',
                      checked: inAppComments,
                      onChange: setInAppComments,
                    },
                    {
                      label: 'Academic accuracy endorsements from verified peers',
                      checked: inAppEndorsements,
                      onChange: setInAppEndorsements,
                    },
                    {
                      label: 'Insightful votes from scholars',
                      checked: inAppUpvotes,
                      onChange: setInAppUpvotes,
                    },
                    {
                      label: 'New scholar followers',
                      checked: inAppFollows,
                      onChange: setInAppFollows,
                    },
                    {
                      label: 'System safety & account notifications',
                      checked: inAppSystem,
                      onChange: setInAppSystem,
                    },
                  ].map((pref) => (
                    <label
                      key={pref.label}
                      className="flex items-center justify-between p-3 rounded-xl bg-surface-card border border-surface-border cursor-pointer hover:bg-surface-subtle transition-colors"
                    >
                      <span className="text-xs text-foreground">{pref.label}</span>
                      <input
                        type="checkbox"
                        checked={pref.checked}
                        onChange={(e) => pref.onChange(e.target.checked)}
                        className="w-4 h-4 accent-brand-600 rounded cursor-pointer"
                      />
                    </label>
                  ))}
                </div>
              </div>

              <div className="pt-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                  Email Communications
                </h3>
                <div className="space-y-2.5">
                  <label className="flex items-center justify-between p-3 rounded-xl bg-surface-card border border-surface-border cursor-pointer hover:bg-surface-subtle transition-colors">
                    <span className="text-xs text-foreground">
                      Weekly academic digest and top peer inquiries
                    </span>
                    <input
                      type="checkbox"
                      checked={emailDigest}
                      onChange={(e) => setEmailDigest(e.target.checked)}
                      className="w-4 h-4 accent-brand-600 rounded cursor-pointer"
                    />
                  </label>

                  <label className="flex items-center justify-between p-3 rounded-xl bg-surface-card border border-surface-border cursor-pointer hover:bg-surface-subtle transition-colors">
                    <span className="text-xs text-foreground">
                      Major platform security and academic announcements
                    </span>
                    <input
                      type="checkbox"
                      checked={emailAnnouncements}
                      onChange={(e) => setEmailAnnouncements(e.target.checked)}
                      className="w-4 h-4 accent-brand-600 rounded cursor-pointer"
                    />
                  </label>
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="flex items-center justify-end gap-3 pt-2">
            <Link href={profile ? `/profile/${profile.username}` : '/dashboard'}>
              <Button type="button" variant="outline" size="md">
                {t('common.cancel')}
              </Button>
            </Link>

            <Button
              type="submit"
              variant="primary"
              size="md"
              leftIcon={<Save className="w-4 h-4" />}
              isLoading={saving}
            >
              {saving ? t('settings.saving') : t('settings.saveChanges')}
            </Button>
          </div>
        </form>
      </div>
    </AppShell>
  );
}
