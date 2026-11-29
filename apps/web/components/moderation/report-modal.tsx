'use client';

import React, { useState } from 'react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { LoadingSpinner } from '@/components/ui/feedback';
import { apiClient } from '@/lib/api-client';
import type { ReportTarget, SafetyReportSeverity } from '@platform/types';
import {
  ShieldAlert,
  CheckCircle2,
  AlertCircle,
  Flag,
} from 'lucide-react';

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
  const [reason, setReason] = useState('');
  const [severity, setSeverity] = useState<SafetyReportSeverity>('LOW');
  const [isChildSafetyAlert, setIsChildSafetyAlert] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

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
        (err instanceof Error ? err.message : null) || 'Failed to submit safety report. You may already have a pending report for this item.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setReason('');
    setSeverity('LOW');
    setIsChildSafetyAlert(false);
    setSuccess(false);
    setErrorMessage(null);
    onClose();
  };

  const footer = success ? (
    <Button size="sm" onClick={handleReset}>
      Close
    </Button>
  ) : (
    <>
      <Button type="button" variant="outline" size="sm" onClick={handleReset}>
        Cancel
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
            <span>Submitting Report...</span>
          </>
        ) : (
          <>
            {isChildSafetyAlert ? <ShieldAlert className="w-3.5 h-3.5" /> : <Flag className="w-3.5 h-3.5" />}
            <span>{isChildSafetyAlert ? 'Submit Urgent Safety Alert' : 'Submit Report'}</span>
          </>
        )}
      </Button>
    </>
  );

  return (
    <Dialog
      isOpen={isOpen}
      onClose={handleReset}
      title="Submit Policy or Safety Report"
      description={
        targetLabel
          ? `Report policy violation for: ${targetLabel}`
          : 'Report content or behavior violating Learnova academic integrity or child safety rules.'
      }
      footer={footer}
      maxWidth="lg"
    >
      {success ? (
        <div className="py-4 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-emerald-500/10 text-emerald-500 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-foreground">Report Filed Successfully</h3>
            <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
              Thank you for protecting the Learnova ecosystem. Our safety moderation team will review this case.
            </p>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {errorMessage && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive flex items-center gap-2 text-xs"
            >
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Child Safety Alert Checkbox — SEC-P2-08: High Contrast Colors across Light & Dark modes */}
          <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 space-y-2">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={isChildSafetyAlert}
                onChange={handleChildSafetyToggle}
                className="mt-0.5 rounded border-amber-600 text-amber-600 focus:ring-amber-500"
                aria-label="Flag as Child Safety Alert"
              />
              <div>
                <span className="text-xs font-semibold text-amber-950 dark:text-amber-200 block">
                  Flag as Child Safety / Minor Protection Alert
                </span>
                <span className="text-[11px] text-amber-900 dark:text-amber-300 block mt-0.5">
                  Check this box if this incident involves minors, predatory behavior, harassment of children, or
                  exploitation. Immediately escalates to dedicated Child Safety Officers.
                </span>
              </div>
            </label>
          </div>

          {/* Severity Selection */}
          <div className="space-y-1">
            <label htmlFor="report-severity" className="text-xs font-medium text-slate-200">
              Urgency & Severity Level
            </label>
            <select
              id="report-severity"
              value={severity}
              onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setSeverity(e.target.value as typeof severity)}
              className="w-full h-9 px-3 rounded-md border border-surface-border bg-surface-elevated text-xs text-slate-200"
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
            <label htmlFor="report-reason" className="text-xs font-medium text-slate-200">
              Violation Details & Context
            </label>
            <textarea
              id="report-reason"
              rows={4}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Describe what occurred and why this violates platform safety rules..."
              className="w-full p-2.5 rounded-md border border-surface-border bg-surface-elevated text-xs text-slate-200 resize-none focus:outline-none focus:ring-1 focus:ring-brand-indigo-500"
              required
              minLength={5}
              maxLength={1000}
              aria-label="Report reason"
            />
            <span className="text-[10px] text-slate-400 block text-right">
              {reason.length}/1000 characters
            </span>
          </div>
        </form>
      )}
    </Dialog>
  );
}
