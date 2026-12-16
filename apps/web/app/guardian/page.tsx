'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/layout/app-shell';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { ErrorState, LoadingSpinner } from '@/components/ui/feedback';
import { apiClient } from '@/lib/api-client';
import { useI18n } from '@/lib/i18n';
import { isDemoModeActive } from '@/lib/demo/demo-service';
import type { WardDetails, GuardianApprovedContact } from '@platform/types';
import {
  Shield,
  ShieldCheck,
  ShieldAlert,
  UserCheck,
  UserX,
  Plus,
  Trash2,
  Lock,
  MessageSquare,
  Sparkles,
  Users,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';

export default function GuardianPortalPage() {
  const { t } = useI18n();
  const [wards, setWards] = useState<WardDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [activeChildForContact, setActiveChildForContact] = useState<string | null>(null);
  const [newContactUserId, setNewContactUserId] = useState('');
  const [newContactRelationship, setNewContactRelationship] = useState<
    'VERIFIED_EDUCATOR' | 'PARENT_GUARDIAN' | 'PEER_FAMILY_FRIEND'
  >('VERIFIED_EDUCATOR');

  const [revokeChildId, setRevokeChildId] = useState<string | null>(null);
  const [revokeReason, setRevokeReason] = useState('');

  const fetchWards = useCallback(async () => {
    try {
      setLoading(true);
      setFetchError(null);
      const res = await apiClient<WardDetails[]>('safety/guardian/wards');
      if (res.data) {
        setWards(res.data);
      } else {
        setWards([]);
      }
    } catch (err: unknown) {
      setFetchError(
        (err instanceof Error ? err.message : null) || 'Failed to load scholar wards.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchWards();
  }, [fetchWards]);

  const handleAddApprovedContact = async (childId: string) => {
    if (!newContactUserId.trim()) {
      setErrorMessage('Please provide a valid user UUID for the approved contact.');
      return;
    }

    try {
      setActionLoading(true);
      setErrorMessage(null);
      const res = await apiClient<GuardianApprovedContact>(
        `safety/guardian/wards/${childId}/contacts`,
        {
          method: 'POST',
          body: JSON.stringify({
            approved_user_id: newContactUserId.trim(),
            relationship: newContactRelationship,
          }),
        }
      );

      if (res.data) {
        setSuccessMessage('Approved contact successfully registered.');
        setNewContactUserId('');
        setActiveChildForContact(null);
        await fetchWards();
      }
    } catch (err: unknown) {
      setErrorMessage((err instanceof Error ? err.message : null) || 'Failed to add approved contact.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRemoveApprovedContact = async (childId: string, contactId: string) => {
    try {
      setActionLoading(true);
      setErrorMessage(null);
      await apiClient(`safety/guardian/wards/${childId}/contacts/${contactId}`, {
        method: 'DELETE',
      });
      setSuccessMessage('Approved contact removed. Communication permissions updated.');
      await fetchWards();
    } catch (err: unknown) {
      setErrorMessage((err instanceof Error ? err.message : null) || 'Failed to remove contact.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRevokeConsent = async (consentId: string) => {
    if (!revokeReason.trim()) {
      setErrorMessage('Please provide a reason for consent revocation.');
      return;
    }

    try {
      setActionLoading(true);
      setErrorMessage(null);
      await apiClient('safety/guardian/consent/revoke', {
        method: 'POST',
        body: JSON.stringify({
          consent_id: consentId,
          reason: revokeReason.trim(),
        }),
      });
      setSuccessMessage('Guardian consent revoked. All messaging and unvetted features have been locked.');
      setRevokeChildId(null);
      setRevokeReason('');
      await fetchWards();
    } catch (err: unknown) {
      setErrorMessage((err instanceof Error ? err.message : null) || 'Failed to revoke consent.');
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <AppShell>
      <div className="max-w-6xl mx-auto py-4 space-y-8">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-6 border-b border-surface-border">
          <div>
            <div className="flex items-center gap-3">
              <Shield className="w-8 h-8 text-primary" aria-hidden="true" />
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                {t('guardian.title')}
              </h1>
            </div>
            <p className="mt-2 text-muted-foreground text-sm max-w-2xl">
              {t('guardian.subtitle')}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Link href="/guardian/consent/redeem">
              <Button variant="primary" leftIcon={<ShieldCheck className="w-4 h-4" />}>
                {t('guardian.inviteLearner')}
              </Button>
            </Link>
          </div>
        </div>

        {isDemoModeActive() && (
          <div className="p-4 rounded-xl border border-blue-200 bg-blue-50 text-blue-900 dark:border-indigo-500/30 dark:bg-indigo-950/40 dark:text-slate-300 text-xs space-y-1">
            <div className="flex items-center gap-2 font-semibold text-brand-700 dark:text-indigo-300">
              <ShieldAlert className="w-4 h-4" />
              Simulated Exhibition Showcase Data (RSBVP 2026)
            </div>
            <p>
              This portal demonstrates the COPPA and DPDP child-safety architecture for minors. The records shown below for <strong>Aarav Sharma</strong> are simulated demonstration fixtures and do not unlock real payments or live messaging.
            </p>
          </div>
        )}

        <div
          role="note"
          className="p-4 rounded-xl border border-surface-border bg-surface-elevated text-xs text-foreground-secondary flex items-start gap-3"
        >
          <Lock className="w-4 h-4 text-primary flex-shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-semibold text-foreground">{t('safety.guardianBoundaryTitle')}</p>
            <p className="mt-0.5 text-muted-foreground">
              {t('safety.guardianBoundaryDesc')}
            </p>
          </div>
        </div>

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

        {errorMessage && (
          <div
            role="alert"
            className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 dark:bg-destructive/10 dark:border-destructive/20 dark:text-destructive flex items-center gap-3 text-sm"
          >
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {loading ? (
          <div className="flex justify-center items-center py-16" aria-label="Loading wards">
            <LoadingSpinner size="lg" />
          </div>
        ) : fetchError ? (
          <ErrorState
            title="Unable to Load Guardian Portal"
            message={fetchError}
            onRetry={fetchWards}
          />
        ) : wards.length === 0 ? (
          <Card className="text-center py-12 px-6">
            <CardHeader className="flex flex-col items-center border-b-0">
              <div className="w-16 h-16 rounded-full bg-blue-50 dark:bg-primary/10 flex items-center justify-center text-primary mb-4">
                <Users className="w-8 h-8" />
              </div>
              <CardTitle className="text-xl">{t('guardian.noLinkedLearners')}</CardTitle>
              <CardDescription className="max-w-md mx-auto mt-2">
                You have not yet established a verified guardian relationship with a scholar account. If your student sent you a verification invitation email, redeem the consent token below.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link href="/guardian/consent/redeem">
                <Button className="mt-2">Enter Consent Invitation Token</Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-8">
            {wards.map((ward) => (
              <Card key={ward.child_id} className="overflow-hidden">
                <div className="bg-surface-elevated p-6 border-b border-surface-border flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="w-14 h-14 rounded-full bg-blue-100 text-brand-700 dark:bg-primary/20 dark:text-primary flex items-center justify-center font-bold text-xl">
                      {ward.display_name?.charAt(0) || ward.username?.charAt(0) || 'S'}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-xl font-semibold text-foreground">{ward.display_name}</h2>
                        <span className="text-sm text-muted-foreground">@{ward.username}</span>
                      </div>
                      <div className="flex flex-wrap gap-2 mt-2 items-center">
                        <Badge variant="outline" className="font-semibold text-xs">
                          {ward.age_bracket}
                        </Badge>
                        <Badge
                          variant={ward.consent.status === 'ACTIVE' ? 'success' : 'secondary'}
                          className="text-xs"
                        >
                          Consent: {ward.consent.status}
                        </Badge>
                        {ward.is_private && (
                          <Badge variant="outline" className="text-xs flex items-center gap-1">
                            <Lock className="w-3 h-3" />
                            Private Account
                          </Badge>
                        )}
                        <Badge variant="outline" className="text-xs">
                          Messaging: {ward.messaging_permission}
                        </Badge>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {ward.consent.status === 'ACTIVE' && (
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => setRevokeChildId(ward.child_id)}
                        className="flex items-center gap-1 text-xs"
                      >
                        <UserX className="w-3.5 h-3.5" />
                        Revoke Consent
                      </Button>
                    )}
                  </div>
                </div>

                {revokeChildId === ward.child_id && (
                  <div className="p-4 bg-rose-50 dark:bg-destructive/5 border-b border-rose-200 dark:border-destructive/20 space-y-3">
                    <div className="flex items-center gap-2 text-rose-700 dark:text-destructive font-medium text-sm">
                      <ShieldAlert className="w-4 h-4" />
                      <span>Confirm Consent Revocation for {ward.display_name}</span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Revoking consent will immediately disconnect parental authorization and lock scholar communications. Please provide a brief reason:
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <Input
                        placeholder="Reason for revocation..."
                        value={revokeReason}
                        onChange={(e) => setRevokeReason(e.target.value)}
                        className="text-sm"
                        aria-label={t('safety.revokeReasonAria')}
                      />
                      <div className="flex gap-2">
                        <Button
                          variant="danger"
                          size="sm"
                          disabled={actionLoading}
                          onClick={() => handleRevokeConsent(ward.consent.id)}
                        >
                          Confirm Revoke
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setRevokeChildId(null);
                            setRevokeReason('');
                          }}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  </div>
                )}

                <CardContent className="p-6 space-y-6">
                  <div>
                    <h3 className="text-sm font-semibold text-foreground uppercase tracking-wider mb-3">
                      {t('guardian.controls')}
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                      {[
                        {
                          label: 'AI Socratic Assistant',
                          allowed: ward.consent.scope?.ai_assistant,
                          icon: Sparkles,
                        },
                        {
                          label: 'Community Discussion (Read)',
                          allowed: ward.consent.scope?.community_read,
                          icon: Users,
                        },
                        {
                          label: 'Community Discussion (Post)',
                          allowed: ward.consent.scope?.community_post,
                          icon: Users,
                        },
                        {
                          label: 'Direct Messaging (Educators)',
                          allowed: ward.consent.scope?.direct_messaging_educators,
                          icon: MessageSquare,
                        },
                        {
                          label: 'Direct Messaging (Peers)',
                          allowed: ward.consent.scope?.direct_messaging_peers,
                          icon: MessageSquare,
                        },
                      ].map((item) => {
                        const Icon = item.icon;
                        return (
                          <div
                            key={item.label}
                            className="p-3 rounded-xl border border-surface-border bg-surface-elevated flex items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0">
                              <Icon className="w-4 h-4 text-primary shrink-0" />
                              <span className="truncate">{item.label}</span>
                            </div>
                            <Badge variant={item.allowed ? 'success' : 'secondary'}>
                              {item.allowed ? 'Allowed' : 'Restricted'}
                            </Badge>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-surface-border">
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                      <div>
                        <h3 className="text-sm font-semibold text-foreground uppercase tracking-wider">
                          Guardian-Approved Contacts ({ward.approved_contacts.length})
                        </h3>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Scholars in this age bracket can only exchange direct messages with vetted individuals on this list.
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setActiveChildForContact(
                            activeChildForContact === ward.child_id ? null : ward.child_id
                          )
                        }
                        leftIcon={<Plus className="w-3.5 h-3.5" />}
                      >
                        Add Contact
                      </Button>
                    </div>

                    {activeChildForContact === ward.child_id && (
                      <div className="p-4 mb-4 rounded-xl bg-surface-elevated border border-surface-border space-y-3">
                        <h4 className="text-xs font-semibold uppercase text-foreground">
                          Register New Approved Contact
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="sm:col-span-2">
                            <Input
                              placeholder="Contact User UUID (e.g., 123e4567-e89b...)"
                              value={newContactUserId}
                              onChange={(e) => setNewContactUserId(e.target.value)}
                              className="text-sm"
                              aria-label="Contact User UUID"
                            />
                          </div>
                          <div>
                            <select
                              value={newContactRelationship}
                              onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
                                setNewContactRelationship(
                                  e.target.value as typeof newContactRelationship
                                )
                              }
                              className="w-full h-10 px-3 rounded-xl border border-surface-border bg-surface-card text-sm text-foreground"
                              aria-label="Relationship category"
                            >
                              <option value="VERIFIED_EDUCATOR">Verified Educator</option>
                              <option value="PARENT_GUARDIAN">Parent / Guardian</option>
                              <option value="PEER_FAMILY_FRIEND">Peer / Family Friend</option>
                            </select>
                          </div>
                        </div>
                        <div className="flex justify-end gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setActiveChildForContact(null);
                              setNewContactUserId('');
                            }}
                          >
                            Cancel
                          </Button>
                          <Button
                            size="sm"
                            disabled={actionLoading}
                            onClick={() => handleAddApprovedContact(ward.child_id)}
                          >
                            Confirm Contact
                          </Button>
                        </div>
                      </div>
                    )}

                    {ward.approved_contacts.length === 0 ? (
                      <p className="text-xs text-muted-foreground italic py-2">
                        No approved communication contacts have been registered yet. Direct messaging is currently locked.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {ward.approved_contacts.map((contact) => (
                          <div
                            key={contact.id}
                            className="p-3 rounded-xl border border-surface-border bg-surface-card flex items-center justify-between"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <UserCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                              <div className="min-w-0">
                                <p className="text-xs font-mono text-foreground truncate max-w-[200px]">
                                  {contact.approved_user_id}
                                </p>
                                <Badge variant="outline" className="text-[10px] mt-1">
                                  {contact.relationship.replace('_', ' ')}
                                </Badge>
                              </div>
                            </div>
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={actionLoading}
                              onClick={() =>
                                handleRemoveApprovedContact(ward.child_id, contact.id)
                              }
                              className="text-muted-foreground hover:text-rose-600"
                              aria-label={`Remove contact ${contact.approved_user_id}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
