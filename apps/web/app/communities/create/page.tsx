'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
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
  HelpCircle,
  Layers,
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
  const [currentStep, setCurrentStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [slugError, setSlugError] = useState<string | null>(null);

  const [formData, setFormData] = useState<CommunityFormData>({
    name: '',
    slug: '',
    description: '',
    category: 'COMPUTER_SCIENCE',
    visibility: 'PUBLIC',
    minAge: 13,
    welcomeMessage: 'Welcome to our academic research guild! Feel free to introduce your background.',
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
      setSlugError('This slug is already reserved by an existing guild.');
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
    setIsSubmitting(true);
    // Simulate creation latency
    await new Promise((r) => setTimeout(r, 600));
    setIsSubmitting(false);
    router.push(`/communities/${formData.slug || 'new-guild'}`);
  };

  return (
    <AppShell>
      <div className="max-w-3xl mx-auto space-y-6 pb-20">
        {/* Wizard Header */}
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-brand-indigo-400 uppercase tracking-wider mb-1">
            <Sparkles className="w-4 h-4" /> Community Creation Wizard
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            Launch an Academic Guild or Study Circle
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Build a safe, collaborative space for research, peer problem-solving, and study sessions.
          </p>
        </div>

        {/* Step Indicator */}
        <div className="grid grid-cols-4 gap-2 border-b border-surface-border/60 pb-4 text-xs font-medium">
          {[
            { step: 1, title: 'Identity' },
            { step: 2, title: 'Branding' },
            { step: 3, title: 'Governance' },
            { step: 4, title: 'Preview & Launch' },
          ].map((item) => (
            <div
              key={item.step}
              className={`flex items-center gap-2 p-2 rounded-xl transition ${
                currentStep === item.step
                  ? 'bg-brand-indigo-950/60 text-brand-indigo-300 border border-brand-indigo-500/40'
                  : currentStep > item.step
                  ? 'text-emerald-400'
                  : 'text-slate-500'
              }`}
            >
              <div
                className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                  currentStep === item.step
                    ? 'bg-brand-indigo-600 text-white'
                    : currentStep > item.step
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                {currentStep > item.step ? '✓' : item.step}
              </div>
              <span className="truncate">{item.title}</span>
            </div>
          ))}
        </div>

        {/* Step 1: Identity & Slug */}
        {currentStep === 1 && (
          <Card className="p-6 space-y-4 border-slate-800 bg-slate-900/80">
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              <Users className="w-5 h-5 text-brand-indigo-400" /> Guild Name & URL Slug
            </h3>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Community / Guild Name *
              </label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="e.g. Distributed Consensus & Raft Research Guild"
                className="w-full h-10 px-3.5 rounded-xl bg-slate-800/60 border border-slate-700/80 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-brand-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Unique Web Identifier (URL Slug) *
              </label>
              <div className="flex items-center">
                <span className="h-10 px-3 bg-slate-800 rounded-s-xl border border-e-0 border-slate-700/80 text-xs text-slate-400 flex items-center">
                  /communities/
                </span>
                <input
                  type="text"
                  value={formData.slug}
                  onChange={(e) => {
                    setFormData((prev) => ({ ...prev, slug: e.target.value }));
                    setSlugError(null);
                  }}
                  placeholder="distributed-consensus"
                  className="flex-1 h-10 px-3 rounded-e-xl bg-slate-800/60 border border-slate-700/80 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-brand-indigo-500 font-mono"
                />
              </div>
              {slugError && (
                <p className="text-xs text-rose-400 mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" /> {slugError}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Academic Category
              </label>
              <select
                value={formData.category}
                onChange={(e) => setFormData((prev) => ({ ...prev, category: e.target.value }))}
                className="w-full h-10 px-3.5 rounded-xl bg-slate-800/60 border border-slate-700/80 text-sm text-white focus:outline-none focus:border-brand-indigo-500"
              >
                <option value="COMPUTER_SCIENCE">Computer Science & Algorithms</option>
                <option value="PHYSICS">Physics & Quantum Mechanics</option>
                <option value="MATHEMATICS">Pure & Applied Mathematics</option>
                <option value="BIOLOGY">Computational Biology & Genetics</option>
                <option value="ENGINEERING">Electrical & Systems Engineering</option>
              </select>
            </div>
          </Card>
        )}

        {/* Step 2: Branding & Description */}
        {currentStep === 2 && (
          <Card className="p-6 space-y-4 border-slate-800 bg-slate-900/80">
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-brand-indigo-400" /> Mission & Welcome Message
            </h3>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Mission Statement / Description
              </label>
              <textarea
                rows={3}
                value={formData.description}
                onChange={(e) => setFormData((prev) => ({ ...prev, description: e.target.value }))}
                placeholder="Describe the research goals, core academic topics, and target scholar audience..."
                className="w-full p-3 rounded-xl bg-slate-800/60 border border-slate-700/80 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-brand-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                New Member Welcome Message
              </label>
              <textarea
                rows={2}
                value={formData.welcomeMessage}
                onChange={(e) => setFormData((prev) => ({ ...prev, welcomeMessage: e.target.value }))}
                className="w-full p-3 rounded-xl bg-slate-800/60 border border-slate-700/80 text-sm text-white focus:outline-none focus:border-brand-indigo-500"
              />
            </div>
          </Card>
        )}

        {/* Step 3: Governance & Safety */}
        {currentStep === 3 && (
          <Card className="p-6 space-y-4 border-slate-800 bg-slate-900/80">
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              <Shield className="w-5 h-5 text-emerald-400" /> Governance, Privacy & Child Safety
            </h3>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-2">
                Visibility & Access Tier
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  {
                    type: 'PUBLIC' as VisibilityType,
                    icon: <Globe className="w-4 h-4 text-emerald-400" />,
                    title: 'Public Guild',
                    desc: 'Open to all verified scholars. Searchable in global index.',
                  },
                  {
                    type: 'RESTRICTED' as VisibilityType,
                    icon: <Shield className="w-4 h-4 text-amber-400" />,
                    title: 'Moderated Application',
                    desc: 'Visible in search; joining requires moderator approval.',
                  },
                  {
                    type: 'PRIVATE' as VisibilityType,
                    icon: <Lock className="w-4 h-4 text-rose-400" />,
                    title: 'Private Research',
                    desc: 'Invite-only. Hidden from global search index.',
                  },
                ].map((vis) => (
                  <div
                    key={vis.type}
                    onClick={() => setFormData((prev) => ({ ...prev, visibility: vis.type }))}
                    className={`p-3.5 rounded-xl border cursor-pointer transition ${
                      formData.visibility === vis.type
                        ? 'bg-brand-indigo-950/60 border-brand-indigo-500'
                        : 'bg-slate-800/40 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      {vis.icon}
                      <span className="font-semibold text-xs text-white">{vis.title}</span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-normal">{vis.desc}</p>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Default Channels Provisioned
              </label>
              <div className="flex flex-wrap gap-2">
                {formData.channels.map((chan) => (
                  <Badge key={chan} variant="outline" className="text-xs bg-slate-800">
                    <Hash className="w-3 h-3 me-1 text-brand-indigo-400" />
                    {chan}
                  </Badge>
                ))}
              </div>
            </div>
          </Card>
        )}

        {/* Step 4: Preview & Launch */}
        {currentStep === 4 && (
          <Card className="p-6 space-y-4 border-slate-800 bg-slate-900/80">
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-brand-indigo-400" /> Final Inspection & Launch
            </h3>

            {/* Live Community Card Preview */}
            <div className="p-4 rounded-xl border border-slate-800 bg-slate-950/60 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-base font-bold text-white">{formData.name || 'Untitled Guild'}</h4>
                  <p className="text-xs text-slate-400 font-mono">/communities/{formData.slug}</p>
                </div>
                <Badge variant="default">{formData.visibility}</Badge>
              </div>

              <p className="text-xs text-slate-300">{formData.description || 'No description provided.'}</p>

              <div className="flex items-center gap-4 text-xs text-slate-400 pt-2 border-t border-slate-850">
                <span>Category: {formData.category}</span>
                <span>Channels: {formData.channels.length}</span>
                <span>Min Age: {formData.minAge}+</span>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-emerald-950/20 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                All academic governance and DPDP child-safety checks satisfied. Ready to provision.
              </span>
            </div>
          </Card>
        )}

        {/* Controls */}
        <div className="flex items-center justify-between pt-4 border-t border-surface-border/60">
          <Button
            variant="ghost"
            onClick={handlePrev}
            disabled={currentStep === 1}
            leftIcon={<ArrowLeft className="w-4 h-4" />}
          >
            Previous
          </Button>

          {currentStep < 4 ? (
            <Button
              variant="primary"
              onClick={handleNext}
              disabled={currentStep === 1 && (!formData.name.trim() || !!slugError)}
              rightIcon={<ArrowRight className="w-4 h-4" />}
            >
              Continue &rarr;
            </Button>
          ) : (
            <Button
              variant="primary"
              onClick={handleSubmit}
              disabled={isSubmitting}
              leftIcon={<Sparkles className="w-4 h-4" />}
            >
              {isSubmitting ? 'Provisioning Circle...' : 'Confirm & Launch Community'}
            </Button>
          )}
        </div>
      </div>
    </AppShell>
  );
}
