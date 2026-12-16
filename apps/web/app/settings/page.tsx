'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/layout/app-shell';
import { apiClient, ApiError } from '@/lib/api-client';
import { isDemoModeActive } from '@/lib/demo/demo-service';
import { useAuth } from '@/lib/auth/auth-context';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { useTheme } from '@/lib/theme';
import { useToast } from '@/components/ui/toast';
import { useI18n } from '@/lib/i18n';
import { SUPPORTED_LANGUAGES } from '@platform/types';
import {
  User,
  Shield,
  Palette,
  Globe,
  Bell,
  Sparkles,
  Download,
  Trash2,
  Check,
  Lock,
  Sliders,
  AlertTriangle,
  Sun,
  Moon,
  Laptop,
} from 'lucide-react';

type SettingsTab =
  | 'PROFILE'
  | 'SECURITY'
  | 'APPEARANCE'
  | 'LANGUAGE'
  | 'PRIVACY'
  | 'NOTIFICATIONS'
  | 'AI_PREFS'
  | 'DATA_EXPORT';

export default function SettingsCenterPage() {
  const { language, setLanguage } = useI18n();
  const { theme, setTheme } = useTheme();
  const { user, refreshProfile } = useAuth();
  const toast = useToast();

  const [activeTab, setActiveTab] = useState<SettingsTab>('PROFILE');
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isUnauthorized, setIsUnauthorized] = useState(false);

  // Profile & preferences state
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [headline, setHeadline] = useState('');
  const [browserSummary, setBrowserSummary] = useState('Active Browser Session');
  const [erasureDialogOpen, setErasureDialogOpen] = useState(false);
  const [submittingErasure, setSubmittingErasure] = useState(false);

  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.userAgent) {
      const ua = navigator.userAgent;
      if (ua.includes('Windows')) setBrowserSummary('Web Browser (Windows)');
      else if (ua.includes('Mac')) setBrowserSummary('Web Browser (macOS)');
      else if (ua.includes('Linux')) setBrowserSummary('Web Browser (Linux)');
      else setBrowserSummary('Web Browser Session');
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function loadProfile() {
      setLoading(true);
      setErrorMsg(null);
      setIsUnauthorized(false);

      if (isDemoModeActive()) {
        if (active) {
          setDisplayName(user?.displayName || 'Aarav Sharma');
          setHeadline(user?.headline || 'RSBVP Scholar');
          setBio('Exploring distributed systems, physics, and structured STEM curricula.');
          setLoading(false);
        }
        return;
      }

      try {
        const res = await apiClient<{
          display_name?: string;
          headline?: string | null;
          bio?: string | null;
        }>('profiles/me');
        const profile = res?.data;
        if (active && profile) {
          setDisplayName(profile.display_name || '');
          setHeadline(profile.headline || '');
          setBio(profile.bio || '');
        }
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiError && (err.statusCode === 401 || err.statusCode === 403)) {
          setIsUnauthorized(true);
          setErrorMsg('Please sign in to manage your account settings.');
        } else {
          setErrorMsg(err instanceof Error ? err.message : 'Failed to load settings.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadProfile();
    return () => {
      active = false;
    };
  }, [user?.displayName, user?.headline]);

  const handleSave = async () => {
    setErrorMsg(null);
    if (!isDemoModeActive()) {
      setSaving(true);
      try {
        await apiClient('profiles/me', {
          method: 'PATCH',
          body: JSON.stringify({
            display_name: displayName.trim(),
            headline: headline.trim() || undefined,
            bio: bio.trim(),
            preferred_language: language,
          }),
        });
        await refreshProfile();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to save profile settings.');
        setSaving(false);
        return;
      } finally {
        setSaving(false);
      }
    }
    setSaveSuccess(true);
    toast.success('Settings saved.');
    setTimeout(() => setSaveSuccess(false), 2500);
  };

  const handleRequestErasure = async () => {
    setSubmittingErasure(true);
    try {
      await apiClient('safety/privacy-requests', {
        method: 'POST',
        body: JSON.stringify({
          request_type: 'DELETE',
        }),
      });
      toast.success('Account erasure request submitted for safety verification.');
      setErasureDialogOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to submit erasure request.');
    } finally {
      setSubmittingErasure(false);
    }
  };

  const tabs: { id: SettingsTab; label: string; icon: React.ReactNode }[] = [
    { id: 'PROFILE', label: 'Profile & Bio', icon: <User className="w-4 h-4" /> },
    { id: 'APPEARANCE', label: 'Theme & Display', icon: <Palette className="w-4 h-4" /> },
    { id: 'LANGUAGE', label: 'Language & Region', icon: <Globe className="w-4 h-4" /> },
    { id: 'SECURITY', label: 'Account & Security', icon: <Lock className="w-4 h-4" /> },
    { id: 'PRIVACY', label: 'Privacy & Minor Safety', icon: <Shield className="w-4 h-4" /> },
    { id: 'NOTIFICATIONS', label: 'Notifications', icon: <Bell className="w-4 h-4" /> },
    { id: 'AI_PREFS', label: 'AI Companion Controls', icon: <Sparkles className="w-4 h-4" /> },
    { id: 'DATA_EXPORT', label: 'Data & Account Controls', icon: <Download className="w-4 h-4" /> },
  ];

  return (
    <AppShell>
      <div className="max-w-5xl mx-auto space-y-6 pb-20">
        {loading && (
          <div className="rounded-xl border border-surface-border bg-surface-card px-4 py-2.5 text-xs text-muted-foreground">
            Loading account settings...
          </div>
        )}
        {errorMsg && (
          <div
            role="alert"
            className={`rounded-xl border px-4 py-2.5 text-xs ${
              isUnauthorized
                ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-200'
                : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/40 dark:bg-rose-950/30 dark:text-rose-200'
            }`}
          >
            {errorMsg}
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-surface-border">
          <div>
            <h1 className="text-2xl font-bold text-foreground tracking-tight flex items-center gap-2">
              <Sliders className="w-6 h-6 text-primary" /> Platform Settings &amp; Preferences
            </h1>
            <p className="text-xs text-muted-foreground mt-1">
              Manage your personal identity, appearance theme, language locale, and privacy controls.
            </p>
          </div>

          {saveSuccess && (
            <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 dark:bg-emerald-950/60 dark:border-emerald-500/40 dark:text-emerald-300 text-xs font-semibold animate-fade-in">
              <Check className="w-4 h-4" /> Preferences Saved
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <nav aria-label="Settings sections" className="flex md:flex-col gap-1 overflow-x-auto no-scrollbar pb-1 md:pb-0">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`shrink-0 md:w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-medium transition text-start ${
                  activeTab === tab.id
                    ? 'bg-primary text-primary-foreground font-semibold shadow-sm'
                    : 'text-foreground-secondary hover:text-foreground hover:bg-surface-subtle'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </nav>

          <div className="md:col-span-3">
            {activeTab === 'PROFILE' && (
              <Card className="p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
                    <User className="w-5 h-5 text-primary" /> Scholar Profile Information
                  </h2>
                  <Link href="/profile/edit" className="text-xs font-semibold text-primary hover:underline">
                    Full Profile Editor &rarr;
                  </Link>
                </div>

                <div>
                  <label
                    htmlFor="settings-display-name"
                    className="block text-xs font-semibold text-foreground-secondary mb-1.5"
                  >
                    Display Name
                  </label>
                  <input
                    id="settings-display-name"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full h-10 px-3.5 rounded-xl bg-surface-card border border-surface-border text-sm text-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="settings-headline"
                    className="block text-xs font-semibold text-foreground-secondary mb-1.5"
                  >
                    Academic Headline / Affiliation
                  </label>
                  <input
                    id="settings-headline"
                    type="text"
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    placeholder="e.g. M.Sc. Computer Science · Distributed Systems"
                    className="w-full h-10 px-3.5 rounded-xl bg-surface-card border border-surface-border text-sm text-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="settings-bio"
                    className="block text-xs font-semibold text-foreground-secondary mb-1.5"
                  >
                    Biographical Statement &amp; Research Focus
                  </label>
                  <textarea
                    id="settings-bio"
                    rows={3}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    className="w-full p-3 rounded-xl bg-surface-card border border-surface-border text-sm text-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </div>

                <Button variant="primary" onClick={handleSave} isLoading={saving}>
                  Save Changes
                </Button>
              </Card>
            )}

            {activeTab === 'APPEARANCE' && (
              <Card className="p-6 space-y-5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
                      <Palette className="w-5 h-5 text-primary" /> Display &amp; Theme Preferences
                    </h2>
                    <p className="text-xs text-muted-foreground mt-1">
                      Light mode is the default Learnova experience. Choose Light, Dark, or follow your OS System preference.
                    </p>
                  </div>
                  <ThemeToggle showLabel />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {(
                    [
                      { id: 'light', label: 'Light (Default)', desc: 'Crisp white & high-contrast navy', icon: Sun },
                      { id: 'dark', label: 'Dark', desc: 'Low-glare midnight surface', icon: Moon },
                      { id: 'system', label: 'System', desc: 'Matches OS preference', icon: Laptop },
                    ] as const
                  ).map((opt) => {
                    const Icon = opt.icon;
                    const active = theme === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setTheme(opt.id)}
                        aria-pressed={active}
                        className={`p-4 rounded-xl border text-start transition-all ${
                          active
                            ? 'border-primary bg-blue-50 dark:bg-indigo-950/40 shadow-sm'
                            : 'border-surface-border bg-surface-elevated hover:border-surface-border-hover'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1.5">
                          <Icon className={`w-4 h-4 ${active ? 'text-primary' : 'text-muted-foreground'}`} />
                          {active && <Check className="w-4 h-4 text-primary" />}
                        </div>
                        <p className="text-xs font-bold text-foreground">{opt.label}</p>
                        <p className="text-[11px] text-muted-foreground mt-0.5">{opt.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </Card>
            )}

            {activeTab === 'LANGUAGE' && (
              <Card className="p-6 space-y-4">
                <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
                  <Globe className="w-5 h-5 text-primary" /> Language &amp; Regional Localization
                </h2>
                <p className="text-xs text-muted-foreground">
                  Select your preferred interface language across navigation, alerts, and Socratic dialogues.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                  {SUPPORTED_LANGUAGES.map((lang) => (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={async () => {
                        await setLanguage(lang.code);
                        toast.success(`Interface language switched to ${lang.nativeLabel}`);
                      }}
                      className={`flex items-center justify-between p-3 rounded-xl border transition ${
                        language === lang.code
                          ? 'bg-blue-50 border-primary text-foreground font-semibold dark:bg-indigo-950/60 dark:text-white'
                          : 'bg-surface-elevated border-surface-border text-foreground-secondary hover:bg-surface-subtle hover:text-foreground'
                      }`}
                    >
                      <div className="text-start">
                        <span className="block text-sm">{lang.nativeLabel}</span>
                        <span className="text-[11px] text-muted-foreground font-mono">
                          {lang.bcp47}
                        </span>
                      </div>
                      {language === lang.code && <Check className="w-4 h-4 text-primary" />}
                    </button>
                  ))}
                </div>
              </Card>
            )}

            {activeTab === 'PRIVACY' && (
              <Card className="p-6 space-y-4">
                <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
                  <Shield className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                  Academic Privacy &amp; DPDP/COPPA Safety
                </h2>

                <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 dark:bg-indigo-950/30 dark:border-indigo-500/30 text-xs space-y-1.5">
                  <span className="font-semibold text-brand-700 dark:text-indigo-300 block">
                    Authoritative Age &amp; Minor Protection Settings
                  </span>
                  <p className="text-foreground-secondary">
                    Underage learner privacy, parental consent verification, and approved educator contacts are governed by PostgreSQL Row-Level Security in the Safety Center.
                  </p>
                </div>

                <div className="flex flex-wrap gap-3">
                  <Link href="/profile/safety">
                    <Button variant="primary">Open Safety &amp; Privacy Center</Button>
                  </Link>
                  <Link href="/guardian">
                    <Button variant="outline">Open Guardian Portal</Button>
                  </Link>
                </div>
              </Card>
            )}

            {activeTab === 'AI_PREFS' && (
              <Card className="p-6 space-y-4">
                <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-primary" /> Socratic AI Pedagogy Policy
                </h2>
                <p className="text-xs text-foreground-secondary leading-relaxed">
                  Learnova AI enforces Socratic cognitive scaffolding on the server side (`POST /api/v1/ai/query` &amp; `stream`): prompt-injection shielding, academic integrity non-cheating rules, and age-appropriate safety filtering are active automatically for every session.
                </p>
                <Link href="/ai-assistant" className="inline-block">
                  <Button variant="ai" size="sm">
                    Open AI Learning Core
                  </Button>
                </Link>
              </Card>
            )}

            {activeTab === 'SECURITY' && (
              <Card className="p-6 space-y-4">
                <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
                  <Lock className="w-5 h-5 text-primary" /> Authentication &amp; Device Sessions
                </h2>
                <div className="space-y-2 text-xs text-foreground-secondary bg-surface-elevated p-4 rounded-xl border border-surface-border">
                  <p>
                    Active Session: <strong className="text-foreground">{browserSummary}</strong>
                  </p>
                  <p>
                    Authentication Provider:{' '}
                    <strong className="text-foreground">Supabase SSR Cookie Session &amp; JWT Validation</strong>
                  </p>
                </div>
                <div className="flex flex-wrap gap-3">
                  <Link href="/auth/forgot-password">
                    <Button variant="outline" size="sm">
                      Reset Account Password
                    </Button>
                  </Link>
                </div>
              </Card>
            )}

            {activeTab === 'NOTIFICATIONS' && (
              <Card className="p-6 space-y-4">
                <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
                  <Bell className="w-5 h-5 text-primary" /> Notification Delivery Settings
                </h2>
                <p className="text-xs text-foreground-secondary">
                  Configure email digests, peer endorsement alerts, and curriculum updates backed by your profile preferences.
                </p>
                <Link href="/notifications" className="inline-block">
                  <Button variant="primary" size="sm">
                    Manage Notification Preferences
                  </Button>
                </Link>
              </Card>
            )}

            {activeTab === 'DATA_EXPORT' && (
              <Card className="p-6 space-y-5">
                <div className="space-y-2">
                  <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
                    <Download className="w-5 h-5 text-primary" /> Export Personal Learning Data
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    In compliance with GDPR and DPDP data portability, download your academic portfolio, enrollments, and social contributions in structured JSON.
                  </p>
                  <Button
                    variant="secondary"
                    leftIcon={<Download className="w-4 h-4" />}
                    onClick={() => {
                      const downloadUrl = isDemoModeActive()
                        ? '/api/user/export?demo=true'
                        : '/api/user/export';
                      window.open(downloadUrl, '_blank');
                    }}
                  >
                    Download Academic Portfolio (.json)
                  </Button>
                </div>

                <div className="pt-6 border-t border-surface-border space-y-3">
                  <h3 className="text-xs font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" /> Danger Zone: Account Deletion
                  </h3>
                  <p className="text-[11px] text-muted-foreground">
                    Submit a formal account erasure request under DPDP / GDPR data subject rights.
                  </p>
                  <Button
                    variant="danger"
                    size="sm"
                    leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                    onClick={() => setErasureDialogOpen(true)}
                  >
                    Request Account Erasure
                  </Button>
                </div>
              </Card>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        isOpen={erasureDialogOpen}
        onClose={() => setErasureDialogOpen(false)}
        onConfirm={handleRequestErasure}
        title="Confirm Account Erasure Request"
        description="This submits a formal data erasure request to Learnova Privacy Operations. Once processed, your profile and personal records will be permanently tombstoned."
        confirmLabel="Submit Erasure Request"
        variant="danger"
        isLoading={submittingErasure}
      />
    </AppShell>
  );
}
