'use client';

import React, { useState } from 'react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { LoadingSpinner } from '@/components/ui/feedback';
import { apiClient } from '@/lib/api-client';
import { useI18n } from '@/lib/i18n';
import type { ReportCategory, ReportTarget, SafetyReportSeverity } from '@platform/types';
import { ShieldAlert, CheckCircle2, AlertCircle, Flag } from 'lucide-react';

export interface ReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetType: ReportTarget;
  targetId: string;
  targetLabel?: string;
  onSuccess?: () => void;
}

export function ReportModal({
  isOpen,
  onClose,
  targetType,
  targetId,
  targetLabel,
  onSuccess,
}: ReportModalProps) {
  const { t } = useI18n();
  const [reason, setReason] = useState('');
  const [category, setCategory] = useState<ReportCategory>('OTHER');
  const [severity, setSeverity] = useState<SafetyReportSeverity>('LOW');
  const [isChildSafetyAlert, setIsChildSafetyAlert] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleCategoryChange = (value: ReportCategory) => {
    setCategory(value);
    if (value === 'INAPPROPRIATE_CONTACT' || value === 'PRIVACY_VIOLATION') {
      if (severity === 'LOW') setSeverity('HIGH');
      if (value === 'INAPPROPRIATE_CONTACT') setIsChildSafetyAlert(true);
    }
  };

  const handleChildSafetyToggle = (e: React.ChangeEvent<HTMLInputElement>) => {
    const checked = e.target.checked;
    setIsChildSafetyAlert(checked);
    if (checked && severity === 'LOW') {
      setSeverity('HIGH');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 5) {
      setErrorMessage('Please provide a detailed explanation of at least 5 characters.');
      return;
    }

    try {
      setSubmitting(true);
      setErrorMessage(null);
      await apiClient('reports', {
        method: 'POST',
        body: JSON.stringify({
          target_type: targetType,
          target_id: targetId,
          category,
          reason: reason.trim(),
          severity,
          is_child_safety_alert: isChildSafetyAlert,
        }),
      });

      setSuccess(true);
      if (onSuccess) {
        onSuccess();
      }
    } catch (err: unknown) {
      setErrorMessage(
        (err instanceof Error ? err.message : null) || t('moderation.duplicateOrError')
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setReason('');
    setCategory('OTHER');
    setSeverity('LOW');
    setIsChildSafetyAlert(false);
    setSuccess(false);
    setErrorMessage(null);
    onClose();
  };

  const footer = success ? (
    <Button size="sm" onClick={handleReset}>
      {t('common.close')}
    </Button>
  ) : (
    <>
      <Button type="button" variant="outline" size="sm" onClick={handleReset}>
        {t('common.cancel')}
      </Button>
      <Button
        type="button"
        variant={isChildSafetyAlert ? 'danger' : 'primary'}
        size="sm"
        disabled={submitting || reason.trim().length < 5}
        onClick={handleSubmit}
        className="flex items-center gap-1.5"
      >
        {submitting ? (
          <>
            <LoadingSpinner size="sm" />
            <span>{t('common.loading')}</span>
          </>
        ) : (
          <>
            {isChildSafetyAlert ? (
              <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Flag className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{isChildSafetyAlert ? t('moderation.submitUrgentAlert') : t('moderation.submitReport')}</span>
          </>
        )}
      </Button>
    </>
  );

  return (
    <Dialog
      isOpen={isOpen}
      onClose={handleReset}
      title={t('moderation.title')}
      description={
        targetLabel
          ? `${t('moderation.title')}: ${targetLabel}`
          : t('moderation.confidentialNote')
      }
      footer={footer}
      maxWidth="lg"
    >
      {success ? (
        <div className="py-4 text-center space-y-4" role="status" aria-live="polite">
          <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-foreground">{t('moderation.successTitle')}</h3>
            <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
              {t('moderation.successDesc')}
            </p>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {errorMessage && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 dark:bg-destructive/10 dark:border-destructive/20 dark:text-destructive flex items-center gap-2 text-xs"
            >
              <AlertCircle className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Confidential non-confrontation guidance */}
          <div className="p-3 rounded-lg bg-surface-elevated border border-surface-border text-[11px] text-muted-foreground">
            {t('moderation.confidentialNote')}
          </div>

          {/* Report Category */}
          <div className="space-y-1">
            <label htmlFor="report-category" className="text-xs font-medium text-foreground-secondary">
              {t('moderation.categoryLabel')}
            </label>
            <select
              id="report-category"
              value={category}
              onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
                handleCategoryChange(e.target.value as ReportCategory)
              }
              className="w-full h-9 px-3 rounded-lg border border-surface-border bg-surface-card text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
              aria-label={t('moderation.categoryLabel')}
            >
              <option value="HARASSMENT">{t('moderation.categories.HARASSMENT')}</option>
              <option value="INAPPROPRIATE_CONTACT">{t('moderation.categories.INAPPROPRIATE_CONTACT')}</option>
              <option value="IMPERSONATION">{t('moderation.categories.IMPERSONATION')}</option>
              <option value="UNSAFE_CONTENT">{t('moderation.categories.UNSAFE_CONTENT')}</option>
              <option value="PRIVACY_VIOLATION">{t('moderation.categories.PRIVACY_VIOLATION')}</option>
              <option value="SPAM">{t('moderation.categories.SPAM')}</option>
              <option value="SUSPICIOUS_ACTIVITY">{t('moderation.categories.SUSPICIOUS_ACTIVITY')}</option>
              <option value="OTHER">{t('moderation.categories.OTHER')}</option>
            </select>
          </div>

          {/* Child Safety Alert Checkbox */}
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 dark:bg-amber-500/10 dark:border-amber-500/30 space-y-2">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={isChildSafetyAlert}
                onChange={handleChildSafetyToggle}
                className="mt-0.5 rounded border-amber-600 text-amber-600 focus:ring-amber-500"
                aria-label={t('moderation.childSafetyLabel')}
              />
              <div>
                <span className="text-xs font-semibold text-amber-950 dark:text-amber-200 block">
                  {t('moderation.childSafetyLabel')}
                </span>
                <span className="text-[11px] text-amber-900 dark:text-amber-300 block mt-0.5">
                  {t('moderation.childSafetyDesc')}
                </span>
              </div>
            </label>
          </div>

          {/* Severity Selection */}
          <div className="space-y-1">
            <label htmlFor="report-severity" className="text-xs font-medium text-foreground-secondary">
              {t('moderation.severityLabel')}
            </label>
            <select
              id="report-severity"
              value={severity}
              onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
                setSeverity(e.target.value as typeof severity)
              }
              className="w-full h-9 px-3 rounded-lg border border-surface-border bg-surface-card text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
              aria-label="Report severity"
            >
              <option value="LOW">Low — Academic inaccuracy, minor formatting issue</option>
              <option value="MEDIUM">Medium — Copyright concern, spam, or hostile behavior</option>
              <option value="HIGH">High — Direct harassment, plagiarism, or minor safety concern</option>
              <option value="CRITICAL">Critical — Imminent harm, predatory behavior, or severe abuse</option>
            </select>
          </div>

          {/* Reason Textarea */}
          <div className="space-y-1">
            <label htmlFor="report-reason" className="text-xs font-medium text-foreground-secondary">
              Violation Details & Context
            </label>
            <textarea
              id="report-reason"
              rows={4}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Describe what occurred and why this violates platform safety rules..."
              className="w-full p-2.5 rounded-lg border border-surface-border bg-surface-card text-xs text-foreground resize-none focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
              required
              minLength={5}
              maxLength={1000}
              aria-label="Report reason"
            />
            <span className="text-[10px] text-muted-foreground block text-end">
              {reason.length}/1000 characters
            </span>
          </div>
        </form>
      )}
    </Dialog>
  );
}
