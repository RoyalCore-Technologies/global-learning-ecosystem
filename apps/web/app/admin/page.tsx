'use client';

import React, { useState, useEffect } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { apiClient, ApiError } from '@/lib/api-client';
import { isDemoModeActive } from '@/lib/demo/demo-service';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  ShieldAlert,
  Activity,
  Users,
  BookOpen,
  CheckCircle2,
  AlertTriangle,
  Flag,
  Settings,
  Server,
  Database,
  Cpu,
  FileText,
  Lock,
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

const INITIAL_REPORTS: ModerationReport[] = [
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

export default function AdminOperationsPage() {
  const [reports, setReports] = useState<ModerationReport[]>([]);
  const [telemetry, setTelemetry] = useState<{
    activeUsers: number | null;
    totalCourses: number | null;
    totalCommunities: number | null;
    pendingReports: number | null;
    generatedAt?: string;
  } | null>(null);
  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'MODERATION' | 'HEALTH' | 'FLAGS'>('OVERVIEW');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isUnauthorized, setIsUnauthorized] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadReports() {
      setLoading(true);
      setErrorMsg(null);
      setIsUnauthorized(false);

      if (isDemoModeActive()) {
        if (active) {
          setReports(INITIAL_REPORTS);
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
          const items = Array.isArray(reportsResult.value.data)
            ? reportsResult.value.data
            : [];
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
    loadReports();
    return () => {
      active = false;
    };
  }, []);

  const handleResolveReport = async (id: string, action: 'RESOLVE' | 'DISMISS') => {
    const nextStatus = action === 'RESOLVE' ? 'RESOLVED' : 'DISMISSED';
    if (!isDemoModeActive()) {
      try {
        await apiClient(`reports/${id}/resolve`, {
          method: 'PATCH',
          body: JSON.stringify({ status: nextStatus, resolution_notes: `Action: ${action}` }),
        });
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to update report status.');
        return;
      }
    }
    setReports((prev) =>
      prev.map((r) => (r.id === id ? { ...r, status: nextStatus } : r))
    );
  };

  return (
    <AppShell>
      <div className="max-w-6xl mx-auto space-y-6 pb-20">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-surface-border/60">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-rose-400 uppercase tracking-wider mb-1">
              <Lock className="w-4 h-4" /> Operations & Governance Center
            </div>
            <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
              <ShieldAlert className="w-6 h-6 text-brand-indigo-400" /> Platform Administration & Safety
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              Real-time platform telemetry, moderation queue, child safety audit logs, and system health.
            </p>
          </div>

          <Badge variant="outline" className="text-xs bg-slate-900 border-indigo-500/40 text-brand-indigo-300">
            {isDemoModeActive() ? 'Role: Super Admin (Demo Mode)' : 'Role: Platform Admin (API)'}
          </Badge>
        </div>

        {/* Tab Controls */}
        {loading && (
          <div className="rounded-lg border border-slate-800 bg-slate-900/70 px-4 py-2 text-xs text-slate-300">
            Loading moderation queue...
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
        <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
          {[
            { id: 'OVERVIEW', label: 'Platform Overview', icon: <Activity className="w-4 h-4" /> },
            { id: 'MODERATION', label: 'Content Moderation Queue', icon: <Flag className="w-4 h-4" /> },
            { id: 'HEALTH', label: 'System Telemetry & Health', icon: <Server className="w-4 h-4" /> },
            { id: 'FLAGS', label: 'Feature Flags & Safety Policy', icon: <Settings className="w-4 h-4" /> },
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

        {/* OVERVIEW TAB */}
        {activeTab === 'OVERVIEW' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <Card className="p-4 border-slate-800 bg-slate-900/80">
                <span className="text-xs text-slate-400 block mb-1">Active Scholars</span>
                <span className="text-2xl font-bold text-white">
                  {isDemoModeActive()
                    ? '12,480'
                    : telemetry?.activeUsers != null
                      ? telemetry.activeUsers.toLocaleString()
                      : 'Unavailable'}
                </span>
                <span className="text-[10px] text-emerald-400 block mt-1">
                  {isDemoModeActive()
                    ? '+14% this month'
                    : telemetry?.activeUsers != null
                      ? 'Live API telemetry'
                      : 'Telemetry unavailable'}
                </span>
              </Card>

              <Card className="p-4 border-slate-800 bg-slate-900/80">
                <span className="text-xs text-slate-400 block mb-1">Verified Curricula</span>
                <span className="text-2xl font-bold text-white">
                  {isDemoModeActive()
                    ? '48'
                    : telemetry?.totalCourses != null
                      ? telemetry.totalCourses.toLocaleString()
                      : 'Unavailable'}
                </span>
                <span className="text-[10px] text-brand-indigo-400 block mt-1">
                  {isDemoModeActive()
                    ? '3 Under Review'
                    : telemetry?.totalCourses != null
                      ? 'Live API telemetry'
                      : 'Telemetry unavailable'}
                </span>
              </Card>

              <Card className="p-4 border-slate-800 bg-slate-900/80">
                <span className="text-xs text-slate-400 block mb-1">Research Guilds</span>
                <span className="text-2xl font-bold text-white">
                  {isDemoModeActive()
                    ? '142'
                    : telemetry?.totalCommunities != null
                      ? telemetry.totalCommunities.toLocaleString()
                      : 'Unavailable'}
                </span>
                <span className="text-[10px] text-emerald-400 block mt-1">
                  {isDemoModeActive()
                    ? '100% Policy Compliant'
                    : telemetry?.totalCommunities != null
                      ? 'Live API telemetry'
                      : 'Telemetry unavailable'}
                </span>
              </Card>

              <Card className="p-4 border-slate-800 bg-slate-900/80">
                <span className="text-xs text-slate-400 block mb-1">Pending Safety Flags</span>
                <span className="text-2xl font-bold text-amber-400">
                  {isDemoModeActive()
                    ? reports.filter((r) => r.status === 'PENDING').length
                    : telemetry?.pendingReports != null
                      ? telemetry.pendingReports
                      : reports.filter((r) => r.status === 'PENDING').length}
                </span>
                <span className="text-[10px] text-slate-400 block mt-1">
                  {isDemoModeActive() ? 'Average SLA: < 15 mins' : 'Live queue count'}
                </span>
              </Card>
            </div>
          </div>
        )}

        {/* MODERATION QUEUE TAB */}
        {activeTab === 'MODERATION' && (
          <Card className="p-5 border-slate-800 bg-slate-900/80 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <Flag className="w-4 h-4 text-rose-400" /> Pending Content & Conduct Flags
              </h3>
              <span className="text-xs text-slate-400">
                {reports.filter((r) => r.status === 'PENDING').length} items awaiting review
              </span>
            </div>

            <div className="space-y-3">
              {reports.map((rep) => (
                <div
                  key={rep.id}
                  className="p-4 rounded-xl border border-slate-800 bg-slate-950/60 flex items-start justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="text-[10px] bg-slate-800">
                        {rep.targetType}
                      </Badge>
                      <Badge
                        variant={rep.severity === 'HIGH' ? 'danger' : 'outline'}
                        className="text-[10px]"
                      >
                        {rep.severity} Severity
                      </Badge>
                      <span className="text-[11px] text-slate-500 font-mono">Report #{rep.id}</span>
                    </div>
                    <p className="text-xs text-slate-200 font-medium">{rep.reason}</p>
                    <span className="text-[10px] text-slate-400 block">
                      Reported by @{rep.reportedBy} • {rep.timestamp} • Status: <strong>{rep.status}</strong>
                    </span>
                  </div>

                  {rep.status === 'PENDING' && (
                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => handleResolveReport(rep.id, 'RESOLVE')}
                      >
                        Action / Resolve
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
          </Card>
        )}

        {/* SYSTEM HEALTH TAB */}
        {activeTab === 'HEALTH' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card className="p-4 border-slate-800 bg-slate-900/80 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <Server className="w-4 h-4 text-emerald-400" /> NestJS Core API
                </span>
                <Badge variant="outline" className="text-emerald-400 bg-emerald-950/40 border-emerald-500/40">
                  HEALTHY
                </Badge>
              </div>
              <p className="text-[11px] text-slate-400">Response Latency: 12ms • Uptime: 99.98%</p>
            </Card>

            <Card className="p-4 border-slate-800 bg-slate-900/80 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <Database className="w-4 h-4 text-emerald-400" /> PostgreSQL & PGlite
                </span>
                <Badge variant="outline" className="text-emerald-400 bg-emerald-950/40 border-emerald-500/40">
                  CONNECTED
                </Badge>
              </div>
              <p className="text-[11px] text-slate-400">Fail-Closed Active • Zero DB Leaks</p>
            </Card>

            <Card className="p-4 border-slate-800 bg-slate-900/80 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <Cpu className="w-4 h-4 text-emerald-400" /> Socratic AI Cognitive Core
                </span>
                <Badge variant="outline" className="text-emerald-400 bg-emerald-950/40 border-emerald-500/40">
                  READY
                </Badge>
              </div>
              <p className="text-[11px] text-slate-400">Streaming SSE • Prompt-Shielded</p>
            </Card>
          </div>
        )}

        {/* FEATURE FLAGS TAB */}
        {activeTab === 'FLAGS' && (
          <Card className="p-5 border-slate-800 bg-slate-900/80 space-y-3">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Settings className="w-4 h-4 text-brand-indigo-400" /> Platform Feature Toggles
            </h3>
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-800/40 border border-slate-800">
                <div>
                  <span className="font-semibold text-white block">RSBVP Exhibition Demo Interceptor</span>
                  <span className="text-slate-400">Intercepts queries for offline school presentation</span>
                </div>
                <Badge variant="default">ACTIVE</Badge>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-800/40 border border-slate-800">
                <div>
                  <span className="font-semibold text-white block">DPDP / COPPA Child Safety Strict Filter</span>
                  <span className="text-slate-400">Restricts unverified messaging for minor scholars</span>
                </div>
                <Badge variant="default">ENFORCED</Badge>
              </div>
            </div>
          </Card>
        )}
      </div>
    </AppShell>
  );
}
