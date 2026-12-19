'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { apiClient, ApiError } from '@/lib/api-client';
import {
  formatMonetaryAmount,
  getAdminPayoutRequests,
  approveAdminPayoutRequest,
  cancelAdminPayoutRequest,
  type CreatorPayoutRequestRecord,
} from '@/lib/monetization';
import { isDemoModeActive } from '@/lib/demo/demo-service';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/feedback';
import { useToast } from '@/components/ui/toast';
import { useI18n } from '@/lib/i18n/context';
import type {
  CreatorEligibilityEvaluation,
} from '@platform/types';
import {
  ShieldAlert,
  Activity,
  Flag,
  Settings,
  Server,
  Lock,
  RefreshCw,
  UserCheck,
} from 'lucide-react';

interface ModerationReport {
  id: string;
  targetType: 'POST' | 'COMMENT' | 'USER';
  reason: string;
  reportedBy: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH';
  timestamp: string;
  status: 'PENDING' | 'RESOLVED' | 'DISMISSED';
}

const DEMO_ADMIN_REPORTS: ModerationReport[] = [
  {
    id: 'rep-101',
    targetType: 'COMMENT',
    reason: 'Suspected unauthorized exam solution dump without academic derivation',
    reportedBy: 'dr_alan_turing',
    severity: 'MEDIUM',
    timestamp: '12 mins ago',
    status: 'PENDING',
  },
  {
    id: 'rep-102',
    targetType: 'POST',
    reason: 'Commercial spam promotion unrelated to computational optics curriculum',
    reportedBy: 'prof_elena_vance',
    severity: 'LOW',
    timestamp: '45 mins ago',
    status: 'PENDING',
  },
];

interface LiveHealthResult {
  webHealth: { ok: boolean; latencyMs: number; statusText: string } | null;
  apiHealth: { ok: boolean; latencyMs: number; statusText: string } | null;
  checkedAt: string;
}

export default function AdminOperationsPage() {
  const toast = useToast();
  const { t, formatNumber, formatTime } = useI18n();
  const [reports, setReports] = useState<ModerationReport[]>([]);
  const [telemetry, setTelemetry] = useState<{
    activeUsers: number | null;
    totalCourses: number | null;
    totalCommunities: number | null;
    pendingReports: number | null;
    generatedAt?: string;
  } | null>(null);
  const [healthStatus, setHealthStatus] = useState<LiveHealthResult | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'MODERATION' | 'CREATORS' | 'HEALTH' | 'FLAGS'>('OVERVIEW');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isUnauthorized, setIsUnauthorized] = useState(false);

  // P2.1 Creator Verification Review State
  const [reviewTargetUserId, setReviewTargetUserId] = useState('');
  const [inspectedCreator, setInspectedCreator] = useState<CreatorEligibilityEvaluation | null>(null);
  const [isInspectingCreator, setIsInspectingCreator] = useState(false);
  const [creatorInspectError, setCreatorInspectError] = useState<string | null>(null);
  const [reviewDecisionStatus, setReviewDecisionStatus] = useState<'VERIFIED' | 'REJECTED' | 'PENDING'>('VERIFIED');
  const [reviewPromoteRole, setReviewPromoteRole] = useState<'UNCHANGED' | 'CREATOR' | 'EDUCATOR' | 'RESEARCHER'>('UNCHANGED');
  const [reviewNotes, setReviewNotes] = useState('');
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);

  // P2.4 Admin Payout Review Queue (Sandbox / Dual-Admin Enforced)
  const [adminPayouts, setAdminPayouts] = useState<CreatorPayoutRequestRecord[]>([]);
  const [isLoadingAdminPayouts, setIsLoadingAdminPayouts] = useState(false);
  const [adminPayoutError, setAdminPayoutError] = useState<string | null>(null);
  const [isMutatingAdminPayout, setIsMutatingAdminPayout] = useState(false);

  const loadAdminPayouts = useCallback(async () => {
    setIsLoadingAdminPayouts(true);
    setAdminPayoutError(null);
    try {
      const res = await getAdminPayoutRequests();
      if (res.success && Array.isArray(res.data)) {
        setAdminPayouts(res.data);
      }
    } catch (err) {
      setAdminPayoutError(
        err instanceof Error ? err.message : 'Unable to load admin payout queue.'
      );
    } finally {
      setIsLoadingAdminPayouts(false);
    }
  }, []);

  const probeSystemHealth = useCallback(async () => {
    setCheckingHealth(true);
    const probe = async (url: string) => {
      const start = performance.now();
      try {
        const res = await fetch(url, { cache: 'no-store' });
        const latencyMs = Math.round(performance.now() - start);
        return {
          ok: res.ok,
          latencyMs,
          statusText: res.ok ? `HTTP ${res.status} OK` : `HTTP ${res.status}`,
        };
      } catch {
        return {
          ok: false,
          latencyMs: Math.round(performance.now() - start),
          statusText: 'Unreachable',
        };
      }
    };

    const [webHealth, apiHealth] = await Promise.all([
      probe('/api/health'),
      probe('/backend-api/api/v1/health'),
    ]);

    setHealthStatus({
      webHealth,
      apiHealth,
      checkedAt: formatTime(new Date()),
    });
    setCheckingHealth(false);
  }, [formatTime]);

  useEffect(() => {
    let active = true;
    async function loadAdminData() {
      setLoading(true);
      setErrorMsg(null);
      setIsUnauthorized(false);

      if (isDemoModeActive()) {
        if (active) {
          setReports(DEMO_ADMIN_REPORTS);
          setLoading(false);
        }
        return;
      }

      try {
        interface RawReportItem {
          id: string;
          target_type?: 'POST' | 'COMMENT' | 'USER';
          reason?: string;
          reporter_id?: string;
          severity?: 'LOW' | 'MEDIUM' | 'HIGH';
          created_at?: string;
          status?: 'PENDING' | 'RESOLVED' | 'DISMISSED';
        }
        interface TelemetryPayload {
          activeUsers: number | null;
          totalCourses: number | null;
          totalCommunities: number | null;
          pendingReports: number | null;
          generatedAt?: string;
        }
        const [reportsResult, telemetryResult] = await Promise.allSettled([
          apiClient<RawReportItem[]>('reports?limit=20'),
          apiClient<TelemetryPayload>('reports/telemetry'),
        ]);

        if (reportsResult.status === 'fulfilled') {
          const items = Array.isArray(reportsResult.value.data) ? reportsResult.value.data : [];
          const mapped: ModerationReport[] = items.map((r) => ({
            id: r.id,
            targetType: r.target_type || 'POST',
            reason: r.reason || 'Reported content',
            reportedBy: r.reporter_id || 'scholar',
            severity: r.severity || 'LOW',
            timestamp: r.created_at || 'Recent',
            status: r.status || 'PENDING',
          }));
          if (active) setReports(mapped);
        } else {
          const err = reportsResult.reason;
          if (!active) return;
          if (err instanceof ApiError && (err.statusCode === 401 || err.statusCode === 403)) {
            setIsUnauthorized(true);
            setErrorMsg('Administrator authorization required to view moderation reports.');
          } else {
            setErrorMsg(err instanceof Error ? err.message : 'Failed to load moderation queue.');
          }
        }

        if (telemetryResult.status === 'fulfilled' && active) {
          setTelemetry(telemetryResult.value.data ?? null);
        } else if (telemetryResult.status === 'rejected' && active) {
          const err = telemetryResult.reason;
          if (err instanceof ApiError && (err.statusCode === 401 || err.statusCode === 403)) {
            setIsUnauthorized(true);
          }
          setTelemetry(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadAdminData();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (activeTab === 'HEALTH' && !healthStatus) {
      void probeSystemHealth();
    }
  }, [activeTab, healthStatus, probeSystemHealth]);

  const handleResolveReport = async (id: string, action: 'RESOLVE' | 'DISMISS') => {
    const nextStatus = action === 'RESOLVE' ? 'RESOLVED' : 'DISMISSED';
    if (!isDemoModeActive()) {
      try {
        await apiClient(`reports/${id}/resolve`, {
          method: 'PATCH',
          body: JSON.stringify({ status: nextStatus, resolution_notes: `Action: ${action}` }),
        });
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Failed to update report status.');
        return;
      }
    }
    setReports((prev) => prev.map((r) => (r.id === id ? { ...r, status: nextStatus } : r)));
    toast.success(`Report marked as ${nextStatus}.`);
  };

  const handleInspectCreator = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = reviewTargetUserId.trim();
    if (!targetId) return;

    setIsInspectingCreator(true);
    setCreatorInspectError(null);
    try {
      const res = await apiClient<CreatorEligibilityEvaluation>(`creator/eligibility/admin/${encodeURIComponent(targetId)}`);
      if (res.success && res.data) {
        setInspectedCreator(res.data);
      } else {
        setInspectedCreator(null);
        setCreatorInspectError('Unable to load creator eligibility profile.');
      }
    } catch (err) {
      setInspectedCreator(null);
      setCreatorInspectError(err instanceof Error ? err.message : 'Failed to inspect creator eligibility.');
    } finally {
      setIsInspectingCreator(false);
    }
  };

  const handleReviewCreatorVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectedCreator) return;

    setIsSubmittingReview(true);
    setCreatorInspectError(null);
    try {
      const res = await apiClient<CreatorEligibilityEvaluation>(
        `creator/eligibility/admin/${encodeURIComponent(inspectedCreator.user_id)}/verification`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            verification_status: reviewDecisionStatus,
            promote_role: reviewPromoteRole === 'UNCHANGED' ? undefined : reviewPromoteRole,
            decision_notes: reviewNotes.trim() || undefined,
          }),
        }
      );
      if (res.success && res.data) {
        setInspectedCreator(res.data);
        setReviewNotes('');
        toast.success(`Verification status updated to ${res.data.verification_status}.`);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to update creator verification.';
      setCreatorInspectError(message);
      toast.error(message);
    } finally {
      setIsSubmittingReview(false);
    }
  };

  return (
    <AppShell>
      <div className="max-w-6xl mx-auto space-y-6 pb-20">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-surface-border">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-rose-600 dark:text-rose-400 uppercase tracking-wider mb-1">
              <Lock className="w-4 h-4" /> Operations &amp; Governance Center
            </div>
            <h1 className="text-2xl font-bold text-foreground tracking-tight flex items-center gap-2">
              <ShieldAlert className="w-6 h-6 text-primary" /> {t('admin.consoleTitle')}
            </h1>
            <p className="text-xs text-muted-foreground mt-1">
              {t('admin.telemetryTitle')}
            </p>
          </div>

          <Badge variant="default" className="text-xs self-start sm:self-auto">
            {isDemoModeActive() ? t('admin.demoModeBadge') : 'Role: Platform Admin (API)'}
          </Badge>
        </div>

        {loading && (
          <div className="rounded-xl border border-surface-border bg-surface-card px-4 py-2.5 text-xs text-muted-foreground">
            Loading moderation queue and telemetry...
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

        <div className="flex flex-wrap items-center gap-2 border-b border-surface-border pb-3">
          {[
            { id: 'OVERVIEW', label: 'Platform Overview', icon: <Activity className="w-4 h-4" /> },
            { id: 'MODERATION', label: 'Content Moderation Queue', icon: <Flag className="w-4 h-4" /> },
            { id: 'CREATORS', label: 'Creator Verification', icon: <UserCheck className="w-4 h-4" /> },
            { id: 'HEALTH', label: 'Live Health Probes', icon: <Server className="w-4 h-4" /> },
            { id: 'FLAGS', label: 'Runtime Policy Status', icon: <Settings className="w-4 h-4" /> },
          ].map((tab) => (
            <Button
              key={tab.id}
              size="sm"
              variant={activeTab === tab.id ? 'primary' : 'outline'}
              leftIcon={tab.icon}
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
            >
              {tab.label}
            </Button>
          ))}
        </div>

        {activeTab === 'OVERVIEW' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="p-4">
              <span className="text-xs text-muted-foreground block mb-1">Active Scholars</span>
              <span className="text-2xl font-bold text-foreground">
                {isDemoModeActive()
                  ? 'Demo'
                  : telemetry?.activeUsers != null
                  ? formatNumber(telemetry.activeUsers)
                  : 'Unavailable'}
              </span>
              <span className="text-[10px] text-emerald-700 dark:text-emerald-400 block mt-1">
                {isDemoModeActive()
                  ? 'Exhibition mode'
                  : telemetry?.activeUsers != null
                  ? 'Live API telemetry'
                  : 'API telemetry required'}
              </span>
            </Card>

            <Card className="p-4">
              <span className="text-xs text-muted-foreground block mb-1">Verified Curricula</span>
              <span className="text-2xl font-bold text-foreground">
                {isDemoModeActive()
                  ? '3'
                  : telemetry?.totalCourses != null
                  ? telemetry.totalCourses.toLocaleString()
                  : 'Unavailable'}
              </span>
              <span className="text-[10px] text-primary block mt-1">
                {isDemoModeActive()
                  ? 'Demo fixtures'
                  : telemetry?.totalCourses != null
                  ? 'Live API telemetry'
                  : 'API telemetry required'}
              </span>
            </Card>

            <Card className="p-4">
              <span className="text-xs text-muted-foreground block mb-1">Research Guilds</span>
              <span className="text-2xl font-bold text-foreground">
                {isDemoModeActive()
                  ? '2'
                  : telemetry?.totalCommunities != null
                  ? telemetry.totalCommunities.toLocaleString()
                  : 'Unavailable'}
              </span>
              <span className="text-[10px] text-emerald-700 dark:text-emerald-400 block mt-1">
                {isDemoModeActive()
                  ? 'Demo fixtures'
                  : telemetry?.totalCommunities != null
                  ? 'Live API telemetry'
                  : 'API telemetry required'}
              </span>
            </Card>

            <Card className="p-4">
              <span className="text-xs text-muted-foreground block mb-1">Pending Safety Flags</span>
              <span className="text-2xl font-bold text-amber-600 dark:text-amber-400">
                {telemetry?.pendingReports != null
                  ? telemetry.pendingReports
                  : reports.filter((r) => r.status === 'PENDING').length}
              </span>
              <span className="text-[10px] text-muted-foreground block mt-1">Moderation queue</span>
            </Card>
          </div>
        )}

        {activeTab === 'MODERATION' && (
          <Card className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-border pb-3">
              <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <Flag className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                Pending Content &amp; Conduct Flags
              </h2>
              <span className="text-xs text-muted-foreground">
                {reports.filter((r) => r.status === 'PENDING').length} items awaiting review
              </span>
            </div>

            {reports.length === 0 ? (
              <EmptyState
                title="Moderation Queue Clear"
                description="There are no moderation or safety reports currently awaiting review."
              />
            ) : (
              <div className="space-y-3">
                {reports.map((rep) => (
                  <div
                    key={rep.id}
                    className="p-4 rounded-xl border border-surface-border bg-surface-elevated flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="secondary" className="text-[10px]">
                          {rep.targetType}
                        </Badge>
                        <Badge
                          variant={rep.severity === 'HIGH' ? 'danger' : 'outline'}
                          className="text-[10px]"
                        >
                          {rep.severity} Severity
                        </Badge>
                        <span className="text-[11px] text-muted-foreground font-mono">
                          Report #{rep.id}
                        </span>
                      </div>
                      <p className="text-xs text-foreground font-medium">{rep.reason}</p>
                      <span className="text-[10px] text-muted-foreground block">
                        Reported by @{rep.reportedBy} &bull; {rep.timestamp} &bull; Status:{' '}
                        <strong>{rep.status}</strong>
                      </span>
                    </div>

                    {rep.status === 'PENDING' && (
                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => handleResolveReport(rep.id, 'RESOLVE')}
                        >
                          Resolve
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleResolveReport(rep.id, 'DISMISS')}
                        >
                          Dismiss
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}

        {activeTab === 'CREATORS' && (
          <Card className="p-5 space-y-5">
            <div className="border-b border-surface-border pb-3">
              <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-primary" /> Academic Creator Verification Review
              </h2>
              <p className="text-xs text-muted-foreground mt-1">
                Inspect server-authoritative age assurance and eligibility state before approving creator verification. No raw PII or identity documents are handled here.
              </p>
            </div>

            <form onSubmit={handleInspectCreator} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                required
                placeholder="Enter creator User ID (UUID)"
                value={reviewTargetUserId}
                onChange={(e) => setReviewTargetUserId(e.target.value)}
                className="flex-1 px-3.5 py-2 rounded-xl bg-surface-subtle border border-surface-border text-xs font-mono text-foreground focus:outline-none focus:border-primary"
              />
              <Button type="submit" size="sm" variant="secondary" isLoading={isInspectingCreator}>
                Inspect Eligibility
              </Button>
            </form>

            {creatorInspectError && (
              <div
                role="alert"
                className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/40 dark:bg-rose-950/30 dark:text-rose-200 text-xs"
              >
                {creatorInspectError}
              </div>
            )}

            {inspectedCreator && (
              <div className="space-y-4 p-4 rounded-xl border border-surface-border bg-surface-elevated">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="text-[10px] font-mono">
                    User: {inspectedCreator.user_id}
                  </Badge>
                  <Badge variant="secondary" className="text-[10px]">
                    Role: {inspectedCreator.role}
                  </Badge>
                  <Badge variant="secondary" className="text-[10px]">
                    Age Group: {inspectedCreator.age_bracket} ({inspectedCreator.age_assurance_level})
                  </Badge>
                  <Badge
                    variant={
                      inspectedCreator.verification_status === 'VERIFIED'
                        ? 'success'
                        : inspectedCreator.verification_status === 'PENDING'
                        ? 'warning'
                        : inspectedCreator.verification_status === 'REJECTED'
                        ? 'danger'
                        : 'outline'
                    }
                    className="text-[10px]"
                  >
                    Verification: {inspectedCreator.verification_status}
                  </Badge>
                  <Badge variant={inspectedCreator.can_publish_paid_courses ? 'success' : 'outline'} className="text-[10px]">
                    Paid Courses: {inspectedCreator.can_publish_paid_courses ? 'Eligible' : 'Locked'}
                  </Badge>
                  <Badge variant={inspectedCreator.can_receive_payouts ? 'success' : 'outline'} className="text-[10px]">
                    Payouts: {inspectedCreator.can_receive_payouts ? 'Active' : 'Locked'}
                  </Badge>
                </div>

                <p className="text-xs text-muted-foreground">{inspectedCreator.summary_message}</p>

                <form onSubmit={handleReviewCreatorVerification} className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-surface-border/60">
                  <div>
                    <label className="block text-[11px] font-semibold text-foreground-secondary mb-1">
                      Verification Decision
                    </label>
                    <select
                      value={reviewDecisionStatus}
                      onChange={(e) => setReviewDecisionStatus(e.target.value as 'VERIFIED' | 'REJECTED' | 'PENDING')}
                      className="w-full px-3 py-2 rounded-xl bg-surface-subtle border border-surface-border text-xs text-foreground focus:outline-none focus:border-primary"
                    >
                      <option value="VERIFIED">VERIFIED</option>
                      <option value="REJECTED">REJECTED</option>
                      <option value="PENDING">PENDING</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-foreground-secondary mb-1">
                      Role Promotion (Optional)
                    </label>
                    <select
                      value={reviewPromoteRole}
                      onChange={(e) => setReviewPromoteRole(e.target.value as 'UNCHANGED' | 'CREATOR' | 'EDUCATOR' | 'RESEARCHER')}
                      className="w-full px-3 py-2 rounded-xl bg-surface-subtle border border-surface-border text-xs text-foreground focus:outline-none focus:border-primary"
                    >
                      <option value="UNCHANGED">Keep Current Role ({inspectedCreator.role})</option>
                      <option value="CREATOR">Promote to CREATOR</option>
                      <option value="EDUCATOR">Promote to EDUCATOR</option>
                      <option value="RESEARCHER">Promote to RESEARCHER</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-foreground-secondary mb-1">
                      Review Notes (Non-PII)
                    </label>
                    <input
                      type="text"
                      maxLength={500}
                      placeholder="Academic review notes"
                      value={reviewNotes}
                      onChange={(e) => setReviewNotes(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-surface-subtle border border-surface-border text-xs text-foreground focus:outline-none focus:border-primary"
                    />
                  </div>

                  <div className="sm:col-span-3 flex justify-end">
                    <Button type="submit" size="sm" variant="primary" isLoading={isSubmittingReview}>
                      Submit Verification Decision
                    </Button>
                  </div>
                </form>
              </div>
            )}

            <div className="pt-5 border-t border-surface-border space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold text-foreground uppercase tracking-wider">
                    Creator Payout Review Queue (Sandbox / Dual-Admin Enforced)
                  </h3>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Live disbursements remain disabled (PAYMENT_MODE=sandbox, can_receive_payouts=false).
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  isLoading={isLoadingAdminPayouts}
                  onClick={loadAdminPayouts}
                >
                  Load Payout Queue
                </Button>
              </div>

              {adminPayoutError && (
                <p role="alert" className="text-xs text-rose-500">
                  {adminPayoutError}
                </p>
              )}

              {adminPayouts.length === 0 ? (
                <p className="text-xs text-muted-foreground italic">
                  No payout requests loaded. Click Load Payout Queue to inspect pending requests.
                </p>
              ) : (
                <div className="space-y-2">
                  {adminPayouts.map((req) => (
                    <div
                      key={req.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-surface-border bg-surface-elevated px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-[11px] text-muted-foreground">{req.id}</span>
                        <span className="font-mono font-semibold">
                          {formatMonetaryAmount(req.amount_minor, req.currency)}
                        </span>
                        <Badge variant="outline">{req.status}</Badge>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="primary"
                          disabled={isMutatingAdminPayout || req.status === 'CANCELLED' || req.status === 'APPROVED'}
                          onClick={async () => {
                            setIsMutatingAdminPayout(true);
                            setAdminPayoutError(null);
                            try {
                              const res = await approveAdminPayoutRequest(req.id);
                              if (res.success && res.data) {
                                setAdminPayouts((prev) =>
                                  prev.map((item) => (item.id === req.id ? res.data! : item))
                                );
                                toast.success('Payout request approved (sandbox).');
                              }
                            } catch (err) {
                              setAdminPayoutError(
                                err instanceof Error ? err.message : 'Unable to approve payout request.'
                              );
                            } finally {
                              setIsMutatingAdminPayout(false);
                            }
                          }}
                        >
                          Approve
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isMutatingAdminPayout || req.status === 'CANCELLED'}
                          onClick={async () => {
                            setIsMutatingAdminPayout(true);
                            setAdminPayoutError(null);
                            try {
                              const res = await cancelAdminPayoutRequest(req.id, 'Admin review cancellation');
                              if (res.success && res.data) {
                                setAdminPayouts((prev) =>
                                  prev.map((item) => (item.id === req.id ? res.data! : item))
                                );
                                toast.success('Payout request cancelled.');
                              }
                            } catch (err) {
                              setAdminPayoutError(
                                err instanceof Error ? err.message : 'Unable to cancel payout request.'
                              );
                            } finally {
                              setIsMutatingAdminPayout(false);
                            }
                          }}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Card>
        )}

        {activeTab === 'HEALTH' && (
          <Card className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-border pb-3">
              <div>
                <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <Server className="w-4 h-4 text-primary" /> Live Endpoint Health Probes
                </h2>
                {healthStatus && (
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Last probed at {healthStatus.checkedAt}
                  </p>
                )}
              </div>
              <Button
                size="sm"
                variant="outline"
                isLoading={checkingHealth}
                leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                onClick={probeSystemHealth}
              >
                Re-Probe Endpoints
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl border border-surface-border bg-surface-elevated space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-foreground">Next.js Web Health (`/api/health`)</span>
                  <Badge variant={healthStatus?.webHealth?.ok ? 'success' : 'warning'}>
                    {healthStatus?.webHealth ? healthStatus.webHealth.statusText : 'Pending'}
                  </Badge>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  {healthStatus?.webHealth
                    ? `Measured round-trip latency: ${healthStatus.webHealth.latencyMs}ms`
                    : 'Probing frontend health route...'}
                </p>
              </div>

              <div className="p-4 rounded-xl border border-surface-border bg-surface-elevated space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-foreground">
                    NestJS Core API (`/backend-api/api/v1/health`)
                  </span>
                  <Badge variant={healthStatus?.apiHealth?.ok ? 'success' : 'danger'}>
                    {healthStatus?.apiHealth ? healthStatus.apiHealth.statusText : 'Pending'}
                  </Badge>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  {healthStatus?.apiHealth
                    ? `Measured round-trip latency: ${healthStatus.apiHealth.latencyMs}ms`
                    : 'Probing backend API health route...'}
                </p>
              </div>
            </div>
          </Card>
        )}

        {activeTab === 'FLAGS' && (
          <Card className="p-5 space-y-3">
            <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
              <Settings className="w-4 h-4 text-primary" /> Active Environment Policy Readout
            </h2>
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between p-3 rounded-xl bg-surface-elevated border border-surface-border">
                <div>
                  <span className="font-semibold text-foreground block">
                    Exhibition Demo Mode Isolation
                  </span>
                  <span className="text-muted-foreground">
                    Controlled at build/runtime via NEXT_PUBLIC_ENABLE_DEMO_MODE
                  </span>
                </div>
                <Badge variant={isDemoModeActive() ? 'warning' : 'success'}>
                  {isDemoModeActive() ? 'DEMO ACTIVE' : 'ISOLATED (OFF)'}
                </Badge>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-surface-elevated border border-surface-border">
                <div>
                  <span className="font-semibold text-foreground block">
                    DPDP / COPPA Child Safety &amp; Fail-Closed Auth
                  </span>
                  <span className="text-muted-foreground">
                    Enforced in PostgreSQL RLS migrations 001–013 and Next.js middleware
                  </span>
                </div>
                <Badge variant="success">ENFORCED</Badge>
              </div>
            </div>
          </Card>
        )}
      </div>
    </AppShell>
  );
}
