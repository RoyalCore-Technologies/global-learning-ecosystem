'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/layout/app-shell';
import { Card, CardHeader, CardTitle, CardContent, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { LoadingSpinner } from '@/components/ui/feedback';
import { apiClient } from '@/lib/api-client';
import type { UserSafetySettingsResponse, UserPrivacyRequest } from '@platform/types';
import {
  Shield,
  ShieldCheck,
  ShieldAlert,
  Lock,
  Mail,
  Calendar,
  Download,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Clock,
  XCircle,
} from 'lucide-react';

export default function SafetySettingsPage() {
  const [settings, setSettings] = useState<UserSafetySettingsResponse | null>(null);
  const [privacyRequests, setPrivacyRequests] = useState<UserPrivacyRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Form states
  const [birthYearMonth, setBirthYearMonth] = useState('');
  const [guardianEmail, setGuardianEmail] = useState('');
  const [invitationDispatched, setInvitationDispatched] = useState(false);

  const fetchSafetyData = async () => {
    try {
      setLoading(true);
      const [settingsRes, requestsRes] = await Promise.all([
        apiClient<UserSafetySettingsResponse>('safety/me'),
        apiClient<UserPrivacyRequest[]>('safety/privacy-requests'),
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
    } catch (err: unknown) {
      setErrorMessage((err instanceof Error ? err.message : null) || 'Failed to retrieve safety settings.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSafetyData();
  }, []);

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
      setErrorMessage((err instanceof Error ? err.message : null) || 'Failed to update age declaration.');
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
      const res = await apiClient<{ consent_id: string; guardian_email: string; status: string; expires_at: string }>(
        'safety/guardian/consent/request',
        {
          method: 'POST',
          body: JSON.stringify({ guardian_email: guardianEmail.trim() }),
        }
      );

      if (res.data) {
        setInvitationDispatched(true);
        setSuccessMessage(
          `Parental consent invitation dispatched out-of-band to ${res.data.guardian_email}. Your guardian must follow the instructions in their email.`
        );
      }
    } catch (err: unknown) {
      setErrorMessage((err instanceof Error ? err.message : null) || 'Failed to request guardian consent.');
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
      setErrorMessage((err instanceof Error ? err.message : null) || 'Failed to submit privacy request.');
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
      setErrorMessage((err instanceof Error ? err.message : null) || 'Failed to cancel privacy request.');
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <AppShell>
      <div className="max-w-4xl mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Header */}
        <div>
          <div className="flex items-center gap-3">
            <Shield className="w-8 h-8 text-primary" aria-hidden="true" />
            <h1 className="text-3xl font-bold tracking-tight text-foreground">
              Age Assurance, Safety & Privacy Settings
            </h1>
          </div>
          <p className="mt-2 text-muted-foreground text-sm">
            Review your platform safety profile, manage age-appropriate design controls, and exercise statutory GDPR &
            COPPA data privacy rights.
          </p>
        </div>

        {/* Notifications */}
        {successMessage && (
          <div
            role="status"
            className="p-4 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 flex items-center gap-3 text-sm"
          >
            <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="p-4 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive flex items-center gap-3 text-sm"
          >
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {loading ? (
          <div className="flex justify-center py-16" aria-label="Loading settings">
            <LoadingSpinner size="lg" />
          </div>
        ) : settings ? (
          <div className="space-y-8">
            {/* Current Classification Overview Card */}
            <Card className="border border-border">
              <CardHeader>
                <CardTitle className="text-lg">Authoritative Safety Classification</CardTitle>
                <CardDescription>
                  Protective guardrails automatically calibrated to your age bracket to ensure compliance with COPPA,
                  GDPR, and UK Age-Appropriate Design Code.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="p-4 rounded-lg bg-muted/40 border border-border">
                    <span className="text-xs text-muted-foreground block">Age Bracket</span>
                    <Badge className="mt-1 font-semibold">{settings.age_bracket}</Badge>
                  </div>

                  <div className="p-4 rounded-lg bg-muted/40 border border-border">
                    <span className="text-xs text-muted-foreground block">Assurance Level</span>
                    <Badge variant="outline" className="mt-1 text-xs">
                      {settings.age_assurance_level}
                    </Badge>
                  </div>

                  <div className="p-4 rounded-lg bg-muted/40 border border-border">
                    <span className="text-xs text-muted-foreground block">Profile Privacy</span>
                    <span className="mt-1 flex items-center gap-1 text-sm font-medium text-foreground">
                      <Lock className="w-3.5 h-3.5 text-primary" />
                      {settings.is_private ? 'Private (Enforced)' : 'Public'}
                    </span>
                  </div>

                  <div className="p-4 rounded-lg bg-muted/40 border border-border">
                    <span className="text-xs text-muted-foreground block">Messaging Permission</span>
                    <span className="mt-1 text-xs font-semibold text-foreground block truncate">
                      {settings.messaging_permission}
                    </span>
                  </div>
                </div>

                {settings.guardian_email && (
                  <div className="mt-4 p-3 rounded-lg bg-primary/5 border border-primary/20 flex items-center gap-3 text-xs">
                    <ShieldCheck className="w-4 h-4 text-primary flex-shrink-0" />
                    <span>
                      Guardian Linked:{' '}
                      <strong className="text-foreground">{settings.guardian_email}</strong>. Parental oversight active.
                    </span>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Age Calibration Form (Only if UNKNOWN or unverified) */}
            {settings.age_bracket === 'UNKNOWN' && (
              <Card className="border border-border">
                <CardHeader>
                  <CardTitle className="text-lg">Calibrate Age Bracket</CardTitle>
                  <CardDescription>
                    Provide your birth year and month to adjust your safety settings. End-of-month conservative
                    calculation guarantees data minimization without requiring exact birth dates.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleDeclareAge} className="space-y-4">
                    <div className="max-w-xs space-y-1">
                      <label htmlFor="birth_year_month" className="text-xs font-medium text-foreground">
                        Birth Year & Month (YYYY-MM)
                      </label>
                      <Input
                        id="birth_year_month"
                        type="month"
                        value={birthYearMonth}
                        onChange={(e) => setBirthYearMonth(e.target.value)}
                        required
                        aria-label="Birth year and month"
                      />
                    </div>
                    <Button type="submit" size="sm" disabled={actionLoading}>
                      Update Age Declaration
                    </Button>
                  </form>
                </CardContent>
              </Card>
            )}

            {/* Parental Consent Invitation Form (for Minors without verified guardian) */}
            {(settings.age_bracket === 'CHILD' || settings.age_bracket === 'TEEN') &&
              settings.age_assurance_level !== 'GUARDIAN_VERIFIED' && (
                <Card className="border border-border">
                  <CardHeader>
                    <CardTitle className="text-lg">Request Parental / Guardian Consent</CardTitle>
                    <CardDescription>
                      Minor accounts require verified parental consent to unlock direct messaging with educators and
                      collaborative community spaces.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <form onSubmit={handleRequestConsent} className="space-y-4">
                      <div className="max-w-md space-y-1">
                        <label htmlFor="guardian_email" className="text-xs font-medium text-foreground">
                          Parent or Guardian Email Address
                        </label>
                        <Input
                          id="guardian_email"
                          type="email"
                          placeholder="guardian@parental-protection.org"
                          value={guardianEmail}
                          onChange={(e) => setGuardianEmail(e.target.value)}
                          required
                          aria-label="Guardian email"
                        />
                      </div>
                      <Button type="submit" size="sm" disabled={actionLoading}>
                        Send Consent Invitation
                      </Button>
                    </form>

                    {invitationDispatched && (
                      <div className="p-4 rounded-lg bg-primary/5 border border-primary/20 space-y-2 text-xs">
                        <p className="font-semibold text-foreground flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                          Invitation Dispatched Securely
                        </p>
                        <p className="text-muted-foreground">
                          A single-use verification link has been sent directly to your guardian&apos;s email address.
                          For security and COPPA compliance, the redemption token is never displayed in the scholar portal.
                        </p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

            {/* Statutory Privacy Rights (GDPR & COPPA) */}
            <Card className="border border-border">
              <CardHeader>
                <CardTitle className="text-lg">Statutory Privacy Controls (GDPR & COPPA)</CardTitle>
                <CardDescription>
                  Download an archive of your academic records or initiate an authoritative account deletion and privacy
                  tombstone.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Export */}
                  <div className="p-4 rounded-lg border border-border bg-card space-y-3">
                    <div className="flex items-center gap-2">
                      <Download className="w-5 h-5 text-primary" />
                      <h4 className="font-semibold text-sm text-foreground">Export Account Data</h4>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Generate a standardized JSON archive of your profile, learning completions, forum contributions,
                      and badges.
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

                  {/* Delete / Tombstone */}
                  <div className="p-4 rounded-lg border border-destructive/20 bg-destructive/5 space-y-3">
                    <div className="flex items-center gap-2 text-destructive">
                      <Trash2 className="w-5 h-5" />
                      <h4 className="font-semibold text-sm">Account Deletion & Privacy Tombstone</h4>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Initiates an irreversible privacy tombstone. PII is scrubbed, messages redacted, and guardian links
                      severed after a 30-day cooling off period.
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

                {/* Privacy Requests History */}
                {privacyRequests.length > 0 && (
                  <div className="pt-4 border-t border-border">
                    <h4 className="text-xs font-semibold uppercase text-foreground mb-3">
                      Recent Privacy Requests ({privacyRequests.length})
                    </h4>
                    <div className="space-y-2">
                      {privacyRequests.map((req) => (
                        <div
                          key={req.id}
                          className="p-3 rounded-lg border border-border bg-muted/20 flex items-center justify-between text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <Clock className="w-4 h-4 text-muted-foreground" />
                            <span className="font-semibold text-foreground">{req.request_type}</span>
                            <span className="text-muted-foreground">
                              (Scheduled: {new Date(req.scheduled_for).toLocaleDateString()})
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
                                className="text-muted-foreground hover:text-destructive h-7 text-xs flex items-center gap-1"
                                aria-label={`Cancel ${req.request_type} request`}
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
          </div>
        ) : null}
      </div>
    </AppShell>
  );
}
