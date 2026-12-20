'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { ErrorState, LoadingSpinner } from '@/components/ui/feedback';
import { apiClient, ApiError } from '@/lib/api-client';
import { isDemoModeActive } from '@/lib/demo/demo-service';
import { useI18n } from '@/lib/i18n';
import type {
  SafetyPolicyEvaluation,
  UserSafetySettingsResponse,
  UserPrivacyRequest,
} from '@platform/types';
import {
  Shield,
  ShieldCheck,
  Lock,
  Download,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Clock,
  XCircle,
  UserX,
} from 'lucide-react';

interface BlockedAccountSummary {
  id: string;
  blocked_id: string;
  created_at: string;
}

export default function SafetySettingsPage() {
  const { t, translateError, formatDate } = useI18n();
  const [settings, setSettings] = useState<UserSafetySettingsResponse | null>(null);
  const [policy, setPolicy] = useState<SafetyPolicyEvaluation | null>(null);
  const [blockedUsers, setBlockedUsers] = useState<BlockedAccountSummary[]>([]);
  const [blockUserIdInput, setBlockUserIdInput] = useState('');
  const [privacyRequests, setPrivacyRequests] = useState<UserPrivacyRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [birthYearMonth, setBirthYearMonth] = useState('');
  const [guardianEmail, setGuardianEmail] = useState('');
  const [invitationDispatched, setInvitationDispatched] = useState(false);
  const [submittedReports, setSubmittedReports] = useState<
    Array<{
      id: string;
      reason?: string;
      category?: string;
      status: string;
      appeal_status?: string;
      created_at?: string;
    }>
  >([]);
  const [enforcementActions, setEnforcementActions] = useState<
    Array<{
      id: string;
      reason?: string;
      category?: string;
      status: string;
      appeal_status?: string;
      appeal_decision_notes?: string;
      created_at?: string;
    }>
  >([]);
  const [appealDrafts, setAppealDrafts] = useState<Record<string, string>>({});

  const fetchSafetyData = useCallback(async () => {
    try {
      setLoading(true);
      setErrorMessage(null);
      const [settingsRes, requestsRes, policyRes, blocksRes, reportsRes, enforcementRes] = await Promise.all([
        apiClient<UserSafetySettingsResponse>('safety/me'),
        apiClient<UserPrivacyRequest[]>('safety/privacy-requests'),
        apiClient<SafetyPolicyEvaluation>('safety/policy/capabilities').catch(() => ({ data: null })),
        apiClient<BlockedAccountSummary[]>('safety/blocks').catch(() => ({ data: [] })),
        apiClient<
          Array<{
            id: string;
            reason?: string;
            category?: string;
            status: string;
            appeal_status?: string;
            created_at?: string;
          }>
        >('reports/me/submitted').catch(() => ({ data: [] })),
        apiClient<
          Array<{
            id: string;
            reason?: string;
            category?: string;
            status: string;
            appeal_status?: string;
            appeal_decision_notes?: string;
            created_at?: string;
          }>
        >('reports/me/enforcement').catch(() => ({ data: [] })),
      ]);

      if (settingsRes.data) {
        setSettings(settingsRes.data);
        if (settingsRes.data.birth_year_month) {
          setBirthYearMonth(settingsRes.data.birth_year_month);
        }
      }
      if (requestsRes.data) {
        setPrivacyRequests(requestsRes.data);
      }
      if (policyRes?.data) {
        setPolicy(policyRes.data);
      }
      if (Array.isArray(blocksRes?.data)) {
        setBlockedUsers(blocksRes.data);
      }
      if (Array.isArray(reportsRes?.data)) {
        setSubmittedReports(reportsRes.data);
      }
      if (Array.isArray(enforcementRes?.data)) {
        setEnforcementActions(enforcementRes.data);
      }
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof ApiError
          ? translateError(err.code, err.message)
          : translateError(undefined, err instanceof Error ? err.message : 'Failed to retrieve safety settings.')
      );
    } finally {
      setLoading(false);
    }
  }, [translateError]);

  useEffect(() => {
    void fetchSafetyData();
  }, [fetchSafetyData]);

  const handleSubmitAppeal = async (reportId: string) => {
    const appealReason = (appealDrafts[reportId] || '').trim();
    if (!appealReason) return;
    setActionLoading(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      await apiClient(`reports/${reportId}/appeal`, {
        method: 'POST',
        body: JSON.stringify({ appeal_reason: appealReason }),
      });
      setSuccessMessage('Moderation appeal submitted for independent review.');
      setAppealDrafts((prev) => ({ ...prev, [reportId]: '' }));
      await fetchSafetyData();
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof ApiError
          ? translateError(err.code, err.message)
          : translateError(undefined, err instanceof Error ? err.message : 'Failed to submit appeal.')
      );
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeclareAge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!birthYearMonth.trim()) {
      setErrorMessage('Please select your birth year and month.');
      return;
    }

    try {
      setActionLoading(true);
      setErrorMessage(null);
      const res = await apiClient<UserSafetySettingsResponse>('safety/declare-age', {
        method: 'PATCH',
        body: JSON.stringify({ birth_year_month: birthYearMonth.trim() }),
      });

      if (res.data) {
        setSettings(res.data);
        setSuccessMessage('Age declared successfully. Protective privacy settings have been applied.');
      }
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof ApiError
          ? translateError(err.code, err.message)
          : translateError(undefined, err instanceof Error ? err.message : 'Failed to update age declaration.')
      );
    } finally {
      setActionLoading(false);
    }
  };

  const handleRequestConsent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guardianEmail.trim()) {
      setErrorMessage('Please provide a valid guardian email.');
      return;
    }

    try {
      setActionLoading(true);
      setErrorMessage(null);
      const res = await apiClient<{
        consent_id: string;
        guardian_email: string;
        status: string;
        expires_at: string;
      }>('safety/guardian/consent/request', {
        method: 'POST',
        body: JSON.stringify({ guardian_email: guardianEmail.trim() }),
      });

      if (res.data) {
        setInvitationDispatched(true);
        setSuccessMessage(
          `Parental consent invitation dispatched out-of-band to ${res.data.guardian_email}. Your guardian must follow the instructions in their email.`
        );
      }
    } catch (err: unknown) {
      setErrorMessage(
        (err instanceof Error ? err.message : null) || 'Failed to request guardian consent.'
      );
    } finally {
      setActionLoading(false);
    }
  };

  const handleSubmitPrivacyRequest = async (requestType: 'EXPORT' | 'DELETE') => {
    try {
      setActionLoading(true);
      setErrorMessage(null);
      const res = await apiClient<UserPrivacyRequest>('safety/privacy-requests', {
        method: 'POST',
        body: JSON.stringify({ request_type: requestType }),
      });

      if (res.data) {
        setSuccessMessage(
          requestType === 'DELETE'
            ? 'Account deletion requested. A 30-day statutory cooling-off period has begun before tombstone execution.'
            : 'Data export request queued. You will be notified when your package is ready.'
        );
        await fetchSafetyData();
      }
    } catch (err: unknown) {
      setErrorMessage(
        (err instanceof Error ? err.message : null) || 'Failed to submit privacy request.'
      );
    } finally {
      setActionLoading(false);
    }
  };

  const handleCancelPrivacyRequest = async (requestId: string) => {
    try {
      setActionLoading(true);
      setErrorMessage(null);
      await apiClient(`safety/privacy-requests/${requestId}`, {
        method: 'DELETE',
      });
      setSuccessMessage('Privacy request cancelled successfully. Account deletion has been aborted.');
      await fetchSafetyData();
    } catch (err: unknown) {
      setErrorMessage(
        (err instanceof Error ? err.message : null) || 'Failed to cancel privacy request.'
      );
    } finally {
      setActionLoading(false);
    }
  };

  const handleBlockUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = blockUserIdInput.trim();
    if (!target) return;
    try {
      setActionLoading(true);
      setErrorMessage(null);
      await apiClient('safety/blocks', {
        method: 'POST',
        body: JSON.stringify({ target_user_id: target }),
      });
      setBlockUserIdInput('');
      setSuccessMessage(t('safety.blockConfirmSuccess'));
      await fetchSafetyData();
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof ApiError
          ? translateError(err.code, err.message)
          : translateError('USER_BLOCKED', err instanceof Error ? err.message : undefined)
      );
    } finally {
      setActionLoading(false);
    }
  };

  const handleUnblockUser = async (targetUserId: string) => {
    try {
      setActionLoading(true);
      setErrorMessage(null);
      await apiClient(`safety/blocks/${encodeURIComponent(targetUserId)}`, {
        method: 'DELETE',
      });
      setSuccessMessage(t('safety.unblockSuccess'));
      await fetchSafetyData();
    } catch (err: unknown) {
      setErrorMessage((err instanceof Error ? err.message : null) || 'Failed to unblock account.');
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <AppShell>
      <div className="max-w-4xl mx-auto py-4 space-y-8">
        <div>
          <div className="flex items-center gap-3">
            <Shield className="w-8 h-8 text-primary" aria-hidden="true" />
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              {t('safety.title')}
            </h1>
          </div>
          <p className="mt-2 text-muted-foreground text-sm">
            {t('safety.subtitle')}
          </p>
        </div>

        {isDemoModeActive() && (
          <div
            role="note"
            className="p-4 rounded-xl border border-blue-200 bg-blue-50 text-blue-900 dark:border-indigo-500/30 dark:bg-indigo-950/40 dark:text-slate-300 text-xs"
          >
            {t('safety.demoNotice')}
          </div>
        )}

        {successMessage && (
          <div
            role="status"
            aria-live="polite"
            className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 dark:bg-emerald-500/10 dark:border-emerald-500/20 dark:text-emerald-300 flex items-center gap-3 text-sm"
          >
            <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}

        {errorMessage && settings && (
          <div
            role="alert"
            className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 dark:bg-destructive/10 dark:border-destructive/20 dark:text-destructive flex items-center gap-3 text-sm"
          >
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {loading ? (
          <div className="flex justify-center py-16" aria-label="Loading settings">
            <LoadingSpinner size="lg" />
          </div>
        ) : !settings ? (
          <ErrorState
            title={t('safety.loadErrorTitle')}
            message={errorMessage || t('safety.loadErrorFallback')}
            onRetry={fetchSafetyData}
            retryLabel={t('common.retryRequest')}
          />
        ) : (
          <div className="space-y-8">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">{t('safety.ageClassification')}</CardTitle>
                <CardDescription>
                  {t('safety.legalReviewPendingNotice')}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="p-4 rounded-xl bg-surface-elevated border border-surface-border">
                    <span className="text-xs text-muted-foreground block">{t('safety.ageBracket')}</span>
                    <Badge className="mt-1.5 font-semibold">{settings.age_bracket}</Badge>
                  </div>

                  <div className="p-4 rounded-xl bg-surface-elevated border border-surface-border">
                    <span className="text-xs text-muted-foreground block">{t('safety.assuranceLevel')}</span>
                    <Badge variant="outline" className="mt-1.5 text-xs">
                      {settings.age_assurance_level}
                    </Badge>
                  </div>

                  <div className="p-4 rounded-xl bg-surface-elevated border border-surface-border">
                    <span className="text-xs text-muted-foreground block">{t('safety.profilePrivacy')}</span>
                    <span className="mt-1.5 flex items-center gap-1 text-sm font-medium text-foreground">
                      <Lock className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                      {settings.is_private ? t('safety.enforcedPrivate') : t('safety.publicProfile')}
                    </span>
                  </div>

                  <div className="p-4 rounded-xl bg-surface-elevated border border-surface-border">
                    <span className="text-xs text-muted-foreground block">{t('safety.messagingPermission')}</span>
                    <span className="mt-1.5 text-xs font-semibold text-foreground block truncate">
                      {settings.messaging_permission}
                    </span>
                  </div>
                </div>

                {policy && (
                  <div className="mt-4 p-4 rounded-xl bg-surface-elevated border border-surface-border space-y-2 text-xs">
                    <p className="font-semibold text-foreground">
                      {t('safety.whyProtectionsApply')}
                    </p>
                    <p className="text-muted-foreground">{policy.guidance_message}</p>
                    {policy.restriction_codes.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {policy.restriction_codes.map((code) => (
                          <Badge key={code} variant="outline" className="text-[11px]">
                            {code}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {settings.guardian_email && (
                  <div className="mt-4 p-3 rounded-xl bg-blue-50 border border-blue-200 dark:bg-primary/10 dark:border-primary/20 flex items-center gap-3 text-xs text-foreground-secondary">
                    <ShieldCheck className="w-4 h-4 text-primary flex-shrink-0" />
                    <span>
                      Guardian Linked:{' '}
                      <strong className="text-foreground">{settings.guardian_email}</strong>. Parental oversight active.
                    </span>
                  </div>
                )}
              </CardContent>
            </Card>

            {settings.age_bracket === 'UNKNOWN' && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Calibrate Age Bracket</CardTitle>
                  <CardDescription>
                    Provide your birth year and month to calibrate your safety settings. End-of-month conservative calculation guarantees data minimization.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleDeclareAge} className="space-y-4">
                    <div className="max-w-xs">
                      <Input
                        id="birth_year_month"
                        label="Birth Year & Month (YYYY-MM)"
                        type="month"
                        value={birthYearMonth}
                        onChange={(e) => setBirthYearMonth(e.target.value)}
                        required
                      />
                    </div>
                    <Button type="submit" size="sm" disabled={actionLoading}>
                      Update Age Declaration
                    </Button>
                  </form>
                </CardContent>
              </Card>
            )}

            {(settings.age_bracket === 'CHILD' || settings.age_bracket === 'TEEN') &&
              settings.age_assurance_level !== 'GUARDIAN_VERIFIED' && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Request Parental / Guardian Consent</CardTitle>
                    <CardDescription>
                      Minor accounts require verified parental consent to unlock educator direct messaging and community participation.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <form onSubmit={handleRequestConsent} className="space-y-4">
                      <div className="max-w-md">
                        <Input
                          id="guardian_email"
                          label="Parent or Guardian Email Address"
                          type="email"
                          placeholder="guardian@parental-protection.org"
                          value={guardianEmail}
                          onChange={(e) => setGuardianEmail(e.target.value)}
                          required
                        />
                      </div>
                      <Button type="submit" size="sm" disabled={actionLoading}>
                        Send Consent Invitation
                      </Button>
                    </form>

                    {invitationDispatched && (
                      <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 dark:bg-primary/10 dark:border-primary/20 space-y-2 text-xs">
                        <p className="font-semibold text-foreground flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          Invitation Dispatched Securely
                        </p>
                        <p className="text-muted-foreground">
                          A single-use verification link has been sent directly to your guardian&apos;s email address.
                        </p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

            <Card>
              <CardHeader>
                <CardTitle className="text-lg">{t('safety.blockedAccountsTitle')}</CardTitle>
                <CardDescription>
                  {t('safety.blockedAccountsDesc')}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <form onSubmit={handleBlockUser} className="flex flex-col sm:flex-row gap-3 items-start sm:items-end">
                  <div className="w-full sm:max-w-sm">
                    <Input
                      id="block_user_id"
                      label={t('safety.blockIdLabel')}
                      placeholder="00000000-0000-0000-0000-000000000000"
                      value={blockUserIdInput}
                      onChange={(e) => setBlockUserIdInput(e.target.value)}
                    />
                  </div>
                  <Button type="submit" variant="outline" size="sm" disabled={actionLoading || !blockUserIdInput.trim()}>
                    <UserX className="w-4 h-4 me-1.5" aria-hidden="true" />
                    {t('safety.blockBtn')}
                  </Button>
                </form>

                {blockedUsers.length === 0 ? (
                  <p className="text-xs text-muted-foreground">{t('safety.noBlockedAccounts')}</p>
                ) : (
                  <div className="space-y-2">
                    {blockedUsers.map((blk) => (
                      <div
                        key={blk.id}
                        className="p-3 rounded-xl border border-surface-border bg-surface-elevated flex items-center justify-between gap-3 text-xs"
                      >
                        <span className="font-mono text-foreground" data-ltr="true">{blk.blocked_id}</span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={actionLoading}
                          aria-label={`${t('safety.unblockBtn')} ${blk.blocked_id}`}
                          onClick={() => handleUnblockUser(blk.blocked_id)}
                        >
                          {t('safety.unblockBtn')}
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg">{t('safety.privacyTitle')}</CardTitle>
                <CardDescription>
                  {t('safety.privacyDesc')}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl border border-surface-border bg-surface-elevated space-y-3">
                    <div className="flex items-center gap-2">
                      <Download className="w-5 h-5 text-primary" />
                      <h2 className="font-semibold text-sm text-foreground">Export Account Data</h2>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Generate a standardized JSON archive of your profile, learning completions, and contributions.
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={actionLoading}
                      onClick={() => handleSubmitPrivacyRequest('EXPORT')}
                    >
                      Request Data Archive
                    </Button>
                  </div>

                  <div className="p-4 rounded-xl border border-rose-200 bg-rose-50/70 dark:border-rose-500/20 dark:bg-rose-950/20 space-y-3">
                    <div className="flex items-center gap-2 text-rose-700 dark:text-rose-400">
                      <Trash2 className="w-5 h-5" />
                      <h2 className="font-semibold text-sm">
                        Account Deletion &amp; Privacy Tombstone
                      </h2>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Initiates a privacy tombstone after a 30-day cooling-off period.
                    </p>
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={actionLoading}
                      onClick={() => handleSubmitPrivacyRequest('DELETE')}
                    >
                      Request Account Deletion
                    </Button>
                  </div>
                </div>

                {privacyRequests.length > 0 && (
                  <div className="pt-4 border-t border-surface-border">
                    <h3 className="text-xs font-semibold uppercase text-foreground mb-3">
                      Recent Privacy Requests ({privacyRequests.length})
                    </h3>
                    <div className="space-y-2">
                      {privacyRequests.map((req) => (
                        <div
                          key={req.id}
                          className="p-3 rounded-xl border border-surface-border bg-surface-elevated flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <Clock className="w-4 h-4 text-muted-foreground" />
                            <span className="font-semibold text-foreground">{req.request_type}</span>
                            <span className="text-muted-foreground">
                              (Scheduled: {formatDate(req.scheduled_for)})
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge variant={req.status === 'COMPLETED' ? 'default' : 'secondary'}>
                              {req.status}
                            </Badge>
                            {req.status === 'PENDING' && (
                              <Button
                                variant="ghost"
                                size="sm"
                                disabled={actionLoading}
                                onClick={() => handleCancelPrivacyRequest(req.id)}
                                className="text-muted-foreground hover:text-rose-600 h-7 text-xs flex items-center gap-1"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                Cancel
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg">My Submitted Reports</CardTitle>
                <CardDescription>
                  Track moderation outcomes on reports you submitted.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {submittedReports.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No submitted safety reports on file.</p>
                ) : (
                  submittedReports.map((rep) => (
                    <div
                      key={rep.id}
                      className="p-3 rounded-xl border border-surface-border bg-surface-elevated space-y-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-foreground">
                          {rep.category || 'Safety Report'}
                        </span>
                        <div className="flex items-center gap-2">
                          <Badge variant="secondary">{rep.status}</Badge>
                          {rep.appeal_status && rep.appeal_status !== 'NONE' && (
                            <Badge variant="default">Appeal: {rep.appeal_status}</Badge>
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Enforcement Decisions &amp; Appeals</CardTitle>
                <CardDescription>
                  Review resolved moderation decisions affecting your account and file an appeal for independent review.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {enforcementActions.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No resolved enforcement decisions affect your account.</p>
                ) : (
                  enforcementActions.map((rep) => (
                    <div
                      key={rep.id}
                      className="p-3 rounded-xl border border-surface-border bg-surface-elevated space-y-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-foreground">
                          {rep.category || 'Moderation Enforcement'}
                        </span>
                        <div className="flex items-center gap-2">
                          <Badge variant="secondary">{rep.status}</Badge>
                          {rep.appeal_status && rep.appeal_status !== 'NONE' && (
                            <Badge variant="default">Appeal: {rep.appeal_status}</Badge>
                          )}
                        </div>
                      </div>
                      {rep.appeal_decision_notes && (
                        <p className="text-muted-foreground">{rep.appeal_decision_notes}</p>
                      )}
                      {rep.status === 'RESOLVED' &&
                        (!rep.appeal_status || rep.appeal_status === 'NONE') && (
                          <div className="flex flex-col sm:flex-row gap-2 pt-1">
                            <input
                              type="text"
                              aria-label={`Appeal reason for report ${rep.id}`}
                              placeholder="Explain why this decision should be reviewed..."
                              value={appealDrafts[rep.id] || ''}
                              onChange={(e) =>
                                setAppealDrafts((prev) => ({ ...prev, [rep.id]: e.target.value }))
                              }
                              className="flex-1 h-8 px-2.5 rounded-lg bg-surface-card border border-surface-border text-xs text-foreground"
                            />
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={actionLoading || !(appealDrafts[rep.id] || '').trim()}
                              onClick={() => handleSubmitAppeal(rep.id)}
                            >
                              Submit Appeal
                            </Button>
                          </div>
                        )}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </AppShell>
  );
}
