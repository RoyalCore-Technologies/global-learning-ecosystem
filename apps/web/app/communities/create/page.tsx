'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/components/ui/toast';
import { apiClient, ApiError } from '@/lib/api-client';
import { useI18n } from '@/lib/i18n';
import { isDemoModeActive } from '@/lib/demo/demo-service';
import type { Community } from '@platform/types';
import {
  Users,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Shield,
  Hash,
  Sparkles,
  Globe,
  Lock,
  BookOpen,
  AlertCircle,
} from 'lucide-react';

export type VisibilityType = 'PUBLIC' | 'RESTRICTED' | 'PRIVATE';

export interface CommunityFormData {
  name: string;
  slug: string;
  description: string;
  category: string;
  visibility: VisibilityType;
  minAge: number;
  welcomeMessage: string;
  rules: string[];
  channels: string[];
}

const DEFAULT_CHANNELS = [
  '#announcements',
  '#discussions',
  '#qa-mentorship',
  '#study-rooms',
];

const DEFAULT_RULES = [
  'Maintain academic honesty and cite peer-reviewed sources.',
  'Respectful scholarly debate; zero harassment or hate speech.',
  'Protect minors and adhere to DPDP/COPPA safety boundaries.',
];

export default function CreateCommunityWizardPage() {
  const router = useRouter();
  const toast = useToast();
  const { t, translateError } = useI18n();
  const [currentStep, setCurrentStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [slugError, setSlugError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [formData, setFormData] = useState<CommunityFormData>({
    name: '',
    slug: '',
    description: '',
    category: 'COMPUTER_SCIENCE',
    visibility: 'PUBLIC',
    minAge: 13,
    welcomeMessage:
      'Welcome to our academic research guild! Feel free to introduce your background.',
    rules: DEFAULT_RULES,
    channels: DEFAULT_CHANNELS,
  });

  const handleNameChange = (name: string) => {
    const generatedSlug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)+/g, '');
    setFormData((prev) => ({
      ...prev,
      name,
      slug: generatedSlug,
    }));
    if (generatedSlug === 'distributed-consensus' || generatedSlug === 'computational-optics') {
      setSlugError(t('communities.slugReservedError'));
    } else {
      setSlugError(null);
    }
  };

  const handleNext = () => {
    if (currentStep === 1) {
      if (!formData.name.trim() || !formData.slug.trim()) return;
      if (slugError) return;
    }
    setCurrentStep((prev) => Math.min(prev + 1, 4));
  };

  const handlePrev = () => {
    setCurrentStep((prev) => Math.max(prev - 1, 1));
  };

  const handleSubmit = async () => {
    setSubmitError(null);
    const parsedMinAge = Number(formData.minAge ?? 13);
    if (!Number.isFinite(parsedMinAge) || parsedMinAge < 13) {
      setSubmitError('Minimum community age must be at least 13 for child-safety compliance.');
      return;
    }
    setIsSubmitting(true);

    try {
      const channelNames = formData.channels
        .map((ch) => String(ch).trim())
        .filter(Boolean)
        .join(', ');
      const rulesText = formData.rules
        .map((r) => String(r).trim())
        .filter(Boolean)
        .join('\n');
      const descriptionWithContext = [
        formData.description.trim(),
        formData.welcomeMessage.trim() ? `Welcome: ${formData.welcomeMessage.trim()}` : '',
        `Category: ${formData.category} | Visibility: ${formData.visibility} | Minimum Age: ${parsedMinAge}+`,
        channelNames ? `Channels: ${channelNames}` : '',
        rulesText ? `Community Rules:\n${rulesText}` : '',
      ]
        .filter(Boolean)
        .join('\n\n');

      const res = await apiClient<Community>('communities', {
        method: 'POST',
        body: JSON.stringify({
          name: formData.name.trim(),
          slug: formData.slug.trim(),
          description: descriptionWithContext || undefined,
          is_private: formData.visibility !== 'PUBLIC',
        }),
      });

      if (res.success && res.data?.slug) {
        toast.success(t('communities.launchToast', { name: res.data.name }));
        router.push(`/communities/${res.data.slug}`);
        return;
      }

      if (isDemoModeActive()) {
        router.push(`/communities/${formData.slug || 'computational-optics'}`);
        return;
      }

      setSubmitError(t('communities.confirmCreateError'));
    } catch (err) {
      setSubmitError(
        err instanceof ApiError
          ? translateError(err.code, err.message)
          : err instanceof Error
          ? err.message
          : t('communities.confirmCreateError')
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AppShell>
      <div className="max-w-3xl mx-auto space-y-6 pb-20">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-primary uppercase tracking-wider mb-1">
            <Sparkles className="w-4 h-4" /> {t('communities.wizardBadge')}
          </div>
          <h1 className="text-2xl font-bold text-foreground tracking-tight">
            {t('communities.wizardTitle')}
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            {t('communities.wizardSubtitle')}
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 border-b border-surface-border pb-4 text-xs font-medium">
          {[
            { step: 1, title: t('communities.stepIdentity') },
            { step: 2, title: t('communities.stepBranding') },
            { step: 3, title: t('communities.stepGovernance') },
            { step: 4, title: t('communities.stepPreview') },
          ].map((item) => (
            <div
              key={item.step}
              className={`flex items-center gap-2 p-2 rounded-xl transition ${
                currentStep === item.step
                  ? 'bg-blue-50 text-brand-700 border border-blue-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-500/40'
                  : currentStep > item.step
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-muted-foreground'
              }`}
            >
              <div
                className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
                  currentStep === item.step
                    ? 'bg-primary text-primary-foreground'
                    : currentStep > item.step
                    ? 'bg-emerald-600 text-white'
                    : 'bg-surface-subtle text-muted-foreground'
                }`}
              >
                {currentStep > item.step ? '✓' : item.step}
              </div>
              <span className="truncate">{item.title}</span>
            </div>
          ))}
        </div>

        {submitError && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-500/30 dark:text-rose-300 text-xs flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{submitError}</span>
          </div>
        )}

        {currentStep === 1 && (
          <Card className="p-6 space-y-4">
            <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
              <Users className="w-5 h-5 text-primary" /> {t('communities.guildIdentityHeading')}
            </h2>

            <div>
              <label
                htmlFor="wizard-name"
                className="block text-xs font-semibold text-foreground-secondary mb-1.5"
              >
                {t('communities.guildNameLabel')}
              </label>
              <input
                id="wizard-name"
                type="text"
                dir="auto"
                value={formData.name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder={t('communities.guildNamePlaceholder')}
                className="w-full h-10 px-3.5 rounded-xl bg-surface-card border border-surface-border text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
              />
            </div>

            <div>
              <label
                htmlFor="wizard-slug"
                className="block text-xs font-semibold text-foreground-secondary mb-1.5"
              >
                {t('communities.guildSlugLabel')}
              </label>
              <div className="flex items-center" dir="ltr">
                <span className="h-10 px-3 bg-surface-subtle rounded-s-xl border border-e-0 border-surface-border text-xs text-muted-foreground flex items-center">
                  /communities/
                </span>
                <input
                  id="wizard-slug"
                  type="text"
                  value={formData.slug}
                  onChange={(e) => {
                    setFormData((prev) => ({
                      ...prev,
                      slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''),
                    }));
                    setSlugError(null);
                  }}
                  placeholder="distributed-consensus-guild"
                  className="flex-1 h-10 px-3 rounded-e-xl bg-surface-card border border-surface-border text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary font-mono"
                />
              </div>
              {slugError && (
                <p className="text-xs text-rose-600 dark:text-rose-400 mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" /> {slugError}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="wizard-category"
                className="block text-xs font-semibold text-foreground-secondary mb-1.5"
              >
                {t('communities.academicCategoryLabel')}
              </label>
              <select
                id="wizard-category"
                value={formData.category}
                onChange={(e) => setFormData((prev) => ({ ...prev, category: e.target.value }))}
                className="w-full h-10 px-3.5 rounded-xl bg-surface-card border border-surface-border text-sm text-foreground focus:outline-none focus:border-primary"
              >
                <option value="COMPUTER_SCIENCE">{t('communities.catCs')}</option>
                <option value="PHYSICS">{t('communities.catPhysics')}</option>
                <option value="MATHEMATICS">{t('communities.catMath')}</option>
                <option value="BIOLOGY">{t('communities.catBio')}</option>
                <option value="ENGINEERING">{t('communities.catEng')}</option>
              </select>
            </div>
          </Card>
        )}

        {currentStep === 2 && (
          <Card className="p-6 space-y-4">
            <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-primary" /> {t('communities.missionHeading')}
            </h2>

            <div>
              <label
                htmlFor="wizard-desc"
                className="block text-xs font-semibold text-foreground-secondary mb-1.5"
              >
                {t('communities.missionLabel')}
              </label>
              <textarea
                id="wizard-desc"
                rows={3}
                dir="auto"
                value={formData.description}
                onChange={(e) => setFormData((prev) => ({ ...prev, description: e.target.value }))}
                placeholder={t('communities.missionPlaceholder')}
                className="w-full p-3 rounded-xl bg-surface-card border border-surface-border text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
              />
            </div>

            <div>
              <label
                htmlFor="wizard-welcome"
                className="block text-xs font-semibold text-foreground-secondary mb-1.5"
              >
                {t('communities.welcomeLabel')}
              </label>
              <textarea
                id="wizard-welcome"
                rows={2}
                dir="auto"
                value={formData.welcomeMessage}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, welcomeMessage: e.target.value }))
                }
                className="w-full p-3 rounded-xl bg-surface-card border border-surface-border text-sm text-foreground focus:outline-none focus:border-primary"
              />
            </div>
          </Card>
        )}

        {currentStep === 3 && (
          <Card className="p-6 space-y-4">
            <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
              <Shield className="w-5 h-5 text-emerald-600 dark:text-emerald-400" /> {t('communities.governanceHeading')}
            </h2>

            <div>
              <span className="block text-xs font-semibold text-foreground-secondary mb-2">
                {t('communities.visibilityLabel')}
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  {
                    type: 'PUBLIC' as VisibilityType,
                    icon: <Globe className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
                    title: t('communities.publicGuildTitle'),
                    desc: t('communities.publicGuildDesc'),
                  },
                  {
                    type: 'RESTRICTED' as VisibilityType,
                    icon: <Shield className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
                    title: t('communities.restrictedGuildTitle'),
                    desc: t('communities.restrictedGuildDesc'),
                  },
                  {
                    type: 'PRIVATE' as VisibilityType,
                    icon: <Lock className="w-4 h-4 text-rose-600 dark:text-rose-400" />,
                    title: t('communities.privateGuildTitle'),
                    desc: t('communities.privateGuildDesc'),
                  },
                ].map((vis) => (
                  <button
                    key={vis.type}
                    type="button"
                    aria-pressed={formData.visibility === vis.type}
                    onClick={() => setFormData((prev) => ({ ...prev, visibility: vis.type }))}
                    className={`p-3.5 rounded-xl border text-start transition ${
                      formData.visibility === vis.type
                        ? 'bg-blue-50 border-primary dark:bg-indigo-950/60 shadow-sm'
                        : 'bg-surface-elevated border-surface-border hover:border-surface-border-hover'
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      {vis.icon}
                      <span className="font-semibold text-xs text-foreground">{vis.title}</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground leading-normal">{vis.desc}</p>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-foreground-secondary mb-1.5">
                {t('communities.defaultChannelsLabel')}
              </span>
              <div className="flex flex-wrap gap-2">
                {formData.channels.map((chan) => (
                  <Badge key={chan} variant="secondary" className="text-xs">
                    <Hash className="w-3 h-3 me-1 text-primary" />
                    {chan}
                  </Badge>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-foreground-secondary mb-1.5">
                {t('communities.charterStandardsLabel')}
              </span>
              <ul className="list-disc list-inside text-xs text-muted-foreground space-y-1">
                {formData.rules.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </div>
          </Card>
        )}

        {currentStep === 4 && (
          <Card className="p-6 space-y-4">
            <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-primary" /> {t('communities.finalInspectionHeading')}
            </h2>

            <div className="p-4 rounded-xl border border-surface-border bg-surface-elevated space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 dir="auto" className="text-base font-bold text-foreground">
                    {formData.name || t('communities.stepIdentity')}
                  </h3>
                  <p className="text-xs text-muted-foreground font-mono" dir="ltr">
                    /communities/{formData.slug}
                  </p>
                </div>
                <Badge variant="default">{formData.visibility}</Badge>
              </div>

              <p dir="auto" className="text-xs text-foreground-secondary">
                {formData.description || t('communities.noCharterDesc')}
              </p>

              <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground pt-2 border-t border-surface-border">
                <span>{formData.category}</span>
                <span>{formData.channels.length}</span>
                <span>{formData.minAge}+</span>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 dark:bg-emerald-950/20 dark:border-emerald-500/30 dark:text-emerald-300 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {t('communities.safetyReadyNotice')}
              </span>
            </div>
          </Card>
        )}

        <div className="flex items-center justify-between pt-4 border-t border-surface-border">
          <Button
            variant="outline"
            onClick={handlePrev}
            disabled={currentStep === 1}
            leftIcon={<ArrowLeft className="w-4 h-4 rtl:rotate-180" />}
          >
            {t('communities.wizardPrev')}
          </Button>

          {currentStep < 4 ? (
            <Button
              variant="primary"
              onClick={handleNext}
              disabled={currentStep === 1 && (!formData.name.trim() || !!slugError)}
              rightIcon={<ArrowRight className="w-4 h-4 rtl:rotate-180" />}
            >
              {t('communities.wizardContinue')}
            </Button>
          ) : (
            <Button
              variant="primary"
              onClick={handleSubmit}
              isLoading={isSubmitting}
              leftIcon={<Sparkles className="w-4 h-4" />}
            >
              {isSubmitting ? t('communities.wizardProvisioning') : t('communities.wizardLaunch')}
            </Button>
          )}
        </div>
      </div>
    </AppShell>
  );
}
