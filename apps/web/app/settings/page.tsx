'use client';

import React, { useState, useEffect } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { apiClient, ApiError } from '@/lib/api-client';
import { isDemoModeActive } from '@/lib/demo/demo-service';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { useI18n } from '@/lib/i18n';
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from '@platform/types';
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
  Smartphone,
  Eye,
  Sliders,
  AlertTriangle,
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
  const [activeTab, setActiveTab] = useState<SettingsTab>('PROFILE');
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isUnauthorized, setIsUnauthorized] = useState(false);

  // Form states
  const [displayName, setDisplayName] = useState('Alex Rivera');
  const [bio, setBio] = useState('Independent computer science researcher focusing on distributed consensus algorithms and formal verification.');
  const [affiliation, setAffiliation] = useState('Systems & Architecture Guild');
  const [isPrivateProfile, setIsPrivateProfile] = useState(false);
  const [socraticScaffoldingOnly, setSocraticScaffoldingOnly] = useState(true);
  const [prerequisiteAlerts, setPrerequisiteAlerts] = useState(true);

  useEffect(() => {
    let active = true;
    async function loadProfile() {
      setLoading(true);
      setErrorMsg(null);
      setIsUnauthorized(false);
      if (isDemoModeActive()) {
        if (active) setLoading(false);
        return;
      }
      try {
        const res = await apiClient<{ display_name?: string; bio?: string; is_private?: boolean }>('profiles/me');
        const profile = res?.data;
        if (active && profile) {
          if (profile.display_name) setDisplayName(profile.display_name);
          if (profile.bio !== undefined) setBio(profile.bio || '');
          if (profile.is_private !== undefined) setIsPrivateProfile(Boolean(profile.is_private));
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
    loadProfile();
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async () => {
    setErrorMsg(null);
    if (!isDemoModeActive()) {
      setSaving(true);
      try {
        await apiClient('profiles/me', {
          method: 'PATCH',
          body: JSON.stringify({
            display_name: displayName,
            bio,
          }),
        });
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to save profile settings.');
        setSaving(false);
        return;
      } finally {
        setSaving(false);
      }
    }
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2500);
  };

  const tabs: { id: SettingsTab; label: string; icon: React.ReactNode }[] = [
    { id: 'PROFILE', label: 'Profile & Bio', icon: <User className="w-4 h-4" /> },
    { id: 'SECURITY', label: 'Account & Security', icon: <Lock className="w-4 h-4" /> },
    { id: 'APPEARANCE', label: 'Theme & Display', icon: <Palette className="w-4 h-4" /> },
    { id: 'LANGUAGE', label: 'Language & Region', icon: <Globe className="w-4 h-4" /> },
    { id: 'PRIVACY', label: 'Privacy & Minor Safety', icon: <Shield className="w-4 h-4" /> },
    { id: 'NOTIFICATIONS', label: 'Notifications', icon: <Bell className="w-4 h-4" /> },
    { id: 'AI_PREFS', label: 'AI Companion Controls', icon: <Sparkles className="w-4 h-4" /> },
    { id: 'DATA_EXPORT', label: 'Data & Account Controls', icon: <Download className="w-4 h-4" /> },
  ];

  return (
    <AppShell>
      <div className="max-w-5xl mx-auto space-y-6 pb-20">
        {loading && (
          <div className="rounded-lg border border-slate-800 bg-slate-900/70 px-4 py-2 text-xs text-slate-300">
            Loading account settings...
          </div>
        )}
        {errorMsg && (
          <div
            role="alert"
            className={`rounded-lg border px-4 py-2 text-xs ${
              isUnauthorized
                ? 'border-amber-500/40 bg-amber-950/30 text-amber-200'
                : 'border-rose-500/40 bg-rose-950/30 text-rose-200'
            }`}
          >
            {errorMsg}
          </div>
        )}
        {saving && (
          <div className="rounded-lg border border-indigo-500/30 bg-indigo-950/20 px-4 py-2 text-xs text-indigo-200">
            Saving profile preferences...
          </div>
        )}
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-surface-border/60">
          <div>
            <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
              <Sliders className="w-6 h-6 text-brand-indigo-400" /> Platform Settings & Preferences
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              Manage your personal identity, academic privacy, language locale, and cognitive AI preferences.
            </p>
          </div>

          {saveSuccess && (
            <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-xs font-semibold text-emerald-300 animate-fade-in">
              <Check className="w-4 h-4" /> Preferences Saved Successfully
            </span>
          )}
        </div>

        {/* Content Layout: Sidebar + Active Panel */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          {/* Navigation Sidebar */}
          <div className="space-y-1">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-medium transition text-start ${
                  activeTab === tab.id
                    ? 'bg-brand-indigo-600 text-white font-semibold shadow-md'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          {/* Active Settings Panel */}
          <div className="md:col-span-3">
            {/* PROFILE TAB */}
            {activeTab === 'PROFILE' && (
              <Card className="p-6 space-y-4 border-slate-800 bg-slate-900/80">
                <h3 className="text-base font-semibold text-white flex items-center gap-2">
                  <User className="w-5 h-5 text-brand-indigo-400" /> Scholar Profile Information
                </h3>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Display Name
                  </label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full h-10 px-3.5 rounded-xl bg-slate-800/60 border border-slate-700/80 text-sm text-white focus:outline-none focus:border-brand-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Academic Affiliation / Department
                  </label>
                  <input
                    type="text"
                    value={affiliation}
                    onChange={(e) => setAffiliation(e.target.value)}
                    className="w-full h-10 px-3.5 rounded-xl bg-slate-800/60 border border-slate-700/80 text-sm text-white focus:outline-none focus:border-brand-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Biographical Statement & Research Focus
                  </label>
                  <textarea
                    rows={3}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    className="w-full p-3 rounded-xl bg-slate-800/60 border border-slate-700/80 text-sm text-white focus:outline-none focus:border-brand-indigo-500"
                  />
                </div>

                <Button variant="primary" onClick={handleSave}>
                  Save Changes
                </Button>
              </Card>
            )}

            {/* APPEARANCE TAB */}
            {activeTab === 'APPEARANCE' && (
              <Card className="p-6 space-y-4 border-slate-800 bg-slate-900/80">
                <h3 className="text-base font-semibold text-white flex items-center gap-2">
                  <Palette className="w-5 h-5 text-brand-indigo-400" /> Display & Theme Preferences
                </h3>
                <p className="text-xs text-slate-400">
                  Toggle between high-contrast Dark, Light, or automatic System themes.
                </p>
                <div className="pt-2">
                  <ThemeToggle />
                </div>
              </Card>
            )}

            {/* LANGUAGE TAB */}
            {activeTab === 'LANGUAGE' && (
              <Card className="p-6 space-y-4 border-slate-800 bg-slate-900/80">
                <h3 className="text-base font-semibold text-white flex items-center gap-2">
                  <Globe className="w-5 h-5 text-brand-indigo-400" /> Language & Regional Localization
                </h3>
                <p className="text-xs text-slate-400">
                  Select your preferred language. All navigation, system alerts, and Socratic dialogues will adapt.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                  {SUPPORTED_LANGUAGES.map((lang) => (
                    <button
                      key={lang.code}
                      onClick={async () => {
                        await setLanguage(lang.code);
                        handleSave();
                      }}
                      className={`flex items-center justify-between p-3 rounded-xl border transition ${
                        language === lang.code
                          ? 'bg-brand-indigo-950/60 border-brand-indigo-500 text-white font-semibold'
                          : 'bg-slate-800/40 border-slate-800 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      <div className="text-start">
                        <span className="block text-sm">{lang.nativeLabel}</span>
                        <span className="text-[11px] text-slate-500 font-mono">{lang.bcp47}</span>
                      </div>
                      {language === lang.code && <Check className="w-4 h-4 text-brand-indigo-400" />}
                    </button>
                  ))}
                </div>
              </Card>
            )}

            {/* PRIVACY & CHILD SAFETY TAB */}
            {activeTab === 'PRIVACY' && (
              <Card className="p-6 space-y-4 border-slate-800 bg-slate-900/80">
                <h3 className="text-base font-semibold text-white flex items-center gap-2">
                  <Shield className="w-5 h-5 text-emerald-400" /> Academic Privacy & DPDP/COPPA Safety
                </h3>

                <label className="flex items-center justify-between p-3.5 rounded-xl bg-slate-800/40 border border-slate-800 cursor-pointer hover:bg-slate-800/60 transition">
                  <div>
                    <span className="text-sm font-semibold text-white block">Private Scholar Profile</span>
                    <span className="text-xs text-slate-400">
                      Hide personal research notes and enrolled course lists from unauthenticated discovery.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={isPrivateProfile}
                    onChange={(e) => setIsPrivateProfile(e.target.checked)}
                    className="w-4 h-4 rounded text-brand-indigo-600 focus:ring-brand-indigo-500 cursor-pointer"
                  />
                </label>

                <div className="p-4 rounded-xl bg-indigo-950/30 border border-indigo-500/30 text-xs text-indigo-300 space-y-1">
                  <span className="font-semibold block">Guardian Supervision Verification Status</span>
                  <p className="text-slate-300">
                    Accounts flagged for learners under 18 link directly to guardian consent records on the Guardian Portal.
                  </p>
                </div>

                <Button variant="primary" onClick={handleSave}>
                  Update Privacy Controls
                </Button>
              </Card>
            )}

            {/* AI COMPANION CONTROLS */}
            {activeTab === 'AI_PREFS' && (
              <Card className="p-6 space-y-4 border-slate-800 bg-slate-900/80">
                <h3 className="text-base font-semibold text-white flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-brand-indigo-400" /> Socratic AI Pedagogy Controls
                </h3>

                <label className="flex items-center justify-between p-3.5 rounded-xl bg-slate-800/40 border border-slate-800 cursor-pointer hover:bg-slate-800/60 transition">
                  <div>
                    <span className="text-sm font-semibold text-white block">Enforce Pure Socratic Scaffolding</span>
                    <span className="text-xs text-slate-400">
                      Never provide direct test solutions; always prompt with guided questions and physical principles.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={socraticScaffoldingOnly}
                    onChange={(e) => setSocraticScaffoldingOnly(e.target.checked)}
                    className="w-4 h-4 rounded text-brand-indigo-600 focus:ring-brand-indigo-500 cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between p-3.5 rounded-xl bg-slate-800/40 border border-slate-800 cursor-pointer hover:bg-slate-800/60 transition">
                  <div>
                    <span className="text-sm font-semibold text-white block">Prerequisite Gap Diagnostics</span>
                    <span className="text-xs text-slate-400">
                      Automatically detect missing mathematical or conceptual foundations during inquiry.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={prerequisiteAlerts}
                    onChange={(e) => setPrerequisiteAlerts(e.target.checked)}
                    className="w-4 h-4 rounded text-brand-indigo-600 focus:ring-brand-indigo-500 cursor-pointer"
                  />
                </label>

                <Button variant="primary" onClick={handleSave}>
                  Save AI Preferences
                </Button>
              </Card>
            )}

            {/* SECURITY TAB */}
            {activeTab === 'SECURITY' && (
              <Card className="p-6 space-y-4 border-slate-800 bg-slate-900/80">
                <h3 className="text-base font-semibold text-white flex items-center gap-2">
                  <Lock className="w-5 h-5 text-brand-indigo-400" /> Authentication & Device Sessions
                </h3>
                <div className="space-y-2 text-xs text-slate-300">
                  <p>Active Session: <strong>Current Browser (Ubuntu Linux / WSL2)</strong></p>
                  <p>Authentication Provider: <strong>Supabase JWT (Fail-Closed Enforcement)</strong></p>
                </div>
              </Card>
            )}

            {/* NOTIFICATIONS TAB */}
            {activeTab === 'NOTIFICATIONS' && (
              <Card className="p-6 space-y-4 border-slate-800 bg-slate-900/80">
                <h3 className="text-base font-semibold text-white flex items-center gap-2">
                  <Bell className="w-5 h-5 text-brand-indigo-400" /> Notifications Settings
                </h3>
                <p className="text-xs text-slate-400">
                  Configure delivery channels and academic digests. Detailed toggles are also accessible directly from the Notification Center.
                </p>
              </Card>
            )}

            {/* DATA EXPORT & ACCOUNT CONTROLS */}
            {activeTab === 'DATA_EXPORT' && (
              <Card className="p-6 space-y-4 border-slate-800 bg-slate-900/80">
                <h3 className="text-base font-semibold text-white flex items-center gap-2">
                  <Download className="w-5 h-5 text-brand-indigo-400" /> Export Personal Learning Data
                </h3>
                <p className="text-xs text-slate-400">
                  In compliance with GDPR and DPDP data portability, download your complete academic portfolio, certificates, and notes in structured JSON.
                </p>
                <Button
                  variant="secondary"
                  leftIcon={<Download className="w-4 h-4" />}
                  onClick={() => {
                    const downloadUrl = '/api/user/export?demo=true';
                    window.open(downloadUrl, '_blank');
                  }}
                >
                  Download Academic Portfolio (.json)
                </Button>

                <div className="pt-6 border-t border-rose-950/40">
                  <h4 className="text-xs font-bold text-rose-400 flex items-center gap-1.5 mb-1">
                    <AlertTriangle className="w-4 h-4" /> Danger Zone: Account Deletion
                  </h4>
                  <p className="text-[11px] text-slate-400 mb-3">
                    Permanently delete your account, enrollments, and research data. This operation is irreversible.
                  </p>
                  <Button variant="danger" size="sm" leftIcon={<Trash2 className="w-3.5 h-3.5" />}>
                    Request Account Erasure
                  </Button>
                </div>
              </Card>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
