'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { apiClient, ApiError } from '@/lib/api-client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/feedback';
import { useI18n } from '@/lib/i18n/context';
import { Lock, RefreshCw, ShieldCheck, ScrollText, Server, CreditCard } from 'lucide-react';

interface FounderOverviewResponse {
  success: boolean;
  role: string;
  subscriptionRequired: boolean;
  environment: string;
  payoutsEnabled: boolean;
  demoMode: boolean;
  timestamp: string;
}

interface FounderAuditEntry {
  id: string;
  actor_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  metadata?: Record<string, unknown> | null;
  created_at: string;
}

export default function FounderMasterConsolePage() {
  const { formatDate, formatTime } = useI18n();
  const [overview, setOverview] = useState<FounderOverviewResponse | null>(null);
  const [auditLogs, setAuditLogs] = useState<FounderAuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [accessDenied, setAccessDenied] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadFounderData = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setErrorMessage(null);

    try {
      // Fail-closed: always query authoritative backend endpoints (never mock or bypass in demo mode).
      const [overviewRes, logsRes] = await Promise.all([
        apiClient<FounderOverviewResponse>('/api/v1/founder/overview'),
        apiClient<FounderAuditEntry[]>('/api/v1/founder/audit-logs?limit=50'),
      ]);

      const overviewPayload = overviewRes as unknown as FounderOverviewResponse;
      if (!overviewPayload?.success || overviewPayload.role !== 'FOUNDER') {
        setOverview(null);
        setAuditLogs([]);
        setAccessDenied(true);
        return;
      }

      setAccessDenied(false);
      setOverview(overviewPayload);
      setAuditLogs(Array.isArray(logsRes?.data) ? logsRes.data : []);
    } catch (err) {
      setOverview(null);
      setAuditLogs([]);
      if (err instanceof ApiError && (err.statusCode === 401 || err.statusCode === 403)) {
        setAccessDenied(true);
      } else {
        setAccessDenied(false);
        setErrorMessage('Unable to verify exclusive Founder access with the server right now.');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadFounderData(false);
  }, [loadFounderData]);

  return (
    <AppShell>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                Founder Master Console
              </h1>
              <Badge roleType="FOUNDER" isVerified={Boolean(overview)} />
            </div>
            <p className="text-sm text-foreground-secondary">
              Exclusive governance overview verified against live database state.
            </p>
          </div>
          {!accessDenied && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => void loadFounderData(true)}
              disabled={loading || refreshing}
              className="self-start sm:self-auto"
            >
              <RefreshCw className={`w-4 h-4 me-2 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          )}
        </div>

        {loading && (
          <Card className="p-8 text-center text-sm text-foreground-secondary" role="status">
            Verifying live Founder authorization...
          </Card>
        )}

        {!loading && accessDenied && (
          <Card className="p-8 border-rose-200 dark:border-rose-500/30 bg-rose-50/40 dark:bg-rose-950/20">
            <div className="flex flex-col items-center text-center max-w-md mx-auto space-y-3">
              <div className="w-12 h-12 rounded-full bg-rose-100 dark:bg-rose-900/40 flex items-center justify-center">
                <Lock className="w-6 h-6 text-rose-700 dark:text-rose-300" aria-hidden="true" />
              </div>
              <h2 className="text-lg font-semibold text-foreground">
                Exclusive Founder Access Required
              </h2>
              <p className="text-sm text-foreground-secondary">
                This console is restricted to the single offline-authorized Founder Master Account.
                Standard administrator and public accounts cannot access these endpoints.
              </p>
            </div>
          </Card>
        )}

        {!loading && !accessDenied && errorMessage && (
          <Card className="p-8 text-center space-y-4">
            <p className="text-sm text-rose-700 dark:text-rose-300">{errorMessage}</p>
            <Button variant="outline" size="sm" onClick={() => void loadFounderData(true)}>
              Retry Verification
            </Button>
          </Card>
        )}

        {!loading && !accessDenied && overview && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <Card className="p-4 space-y-1">
                <div className="flex items-center gap-2 text-xs text-foreground-muted uppercase tracking-wider">
                  <ShieldCheck className="w-4 h-4 text-violet-600 dark:text-violet-400" aria-hidden="true" />
                  Authorization
                </div>
                <p className="text-lg font-semibold text-foreground">{overview.role}</p>
                <p className="text-xs text-foreground-secondary">
                  Subscription required: {overview.subscriptionRequired ? 'Yes' : 'No'}
                </p>
              </Card>

              <Card className="p-4 space-y-1">
                <div className="flex items-center gap-2 text-xs text-foreground-muted uppercase tracking-wider">
                  <Server className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                  Environment
                </div>
                <p className="text-lg font-semibold text-foreground capitalize">
                  {overview.environment}
                </p>
                <p className="text-xs text-foreground-secondary">
                  Demo mode: {overview.demoMode ? 'Enabled' : 'Disabled'}
                </p>
              </Card>

              <Card className="p-4 space-y-1">
                <div className="flex items-center gap-2 text-xs text-foreground-muted uppercase tracking-wider">
                  <CreditCard className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  Payout Guard
                </div>
                <p className="text-lg font-semibold text-foreground">
                  {overview.payoutsEnabled ? 'Enabled' : 'Locked'}
                </p>
                <p className="text-xs text-foreground-secondary">
                  can_receive_payouts = {overview.payoutsEnabled ? 'true' : 'false'}
                </p>
              </Card>

              <Card className="p-4 space-y-1">
                <div className="flex items-center gap-2 text-xs text-foreground-muted uppercase tracking-wider">
                  <ScrollText className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  Audit Records
                </div>
                <p className="text-lg font-semibold text-foreground">{auditLogs.length}</p>
                <p className="text-xs text-foreground-secondary">
                  Last checked: {formatTime(overview.timestamp)}
                </p>
              </Card>
            </div>

            <Card className="overflow-hidden">
              <div className="px-5 py-4 border-b border-surface-border flex items-center justify-between">
                <h2 className="text-base font-semibold text-foreground">
                  Recent System Audit Logs
                </h2>
                <span className="text-xs text-foreground-muted">Read-only • Max 50 entries</span>
              </div>

              {auditLogs.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={ScrollText}
                    title="No Audit Records Yet"
                    description="Authorized Founder and system events will appear here automatically."
                  />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-surface-subtle text-foreground-secondary text-xs uppercase tracking-wider">
                      <tr>
                        <th className="px-4 py-3 text-start font-medium">Action</th>
                        <th className="px-4 py-3 text-start font-medium">Entity</th>
                        <th className="px-4 py-3 text-start font-medium">Actor ID</th>
                        <th className="px-4 py-3 text-start font-medium">Timestamp</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-surface-border">
                      {auditLogs.map((entry) => (
                        <tr key={entry.id} className="hover:bg-surface-subtle/50">
                          <td className="px-4 py-3 font-mono text-xs text-foreground">
                            {entry.action}
                          </td>
                          <td className="px-4 py-3 text-xs text-foreground-secondary">
                            {entry.entity_type}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-foreground-muted">
                            {entry.actor_id ? `${entry.actor_id.slice(0, 8)}…` : 'system'}
                          </td>
                          <td className="px-4 py-3 text-xs text-foreground-secondary whitespace-nowrap">
                            {formatDate(entry.created_at)} {formatTime(entry.created_at)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </>
        )}
      </div>
    </AppShell>
  );
}
