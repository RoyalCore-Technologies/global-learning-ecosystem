'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/layout/app-shell';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, LoadingSpinner } from '@/components/ui/feedback';
import { useAuth } from '@/lib/auth/auth-context';
import { useI18n } from '@/lib/i18n/context';
import { apiClient } from '@/lib/api-client';
import { isDemoModeActive } from '@/lib/demo/demo-service';
import { DEMO_NOTIFICATIONS } from '@/lib/demo/demo-fixtures';
import type { Notification } from '@platform/types';
import {
  Bell,
  CheckCircle2,
  Sparkles,
  MessageSquare,
  UserPlus,
  CheckCheck,
  AlertTriangle,
  Info,
  SlidersHorizontal,
  Mail,
  Smartphone,
  Award,
  Users,
  BookOpen,
  Check,
} from 'lucide-react';

export interface NotificationPreferences {
  emailAlerts: boolean;
  pushAlerts: boolean;
  endorsements: boolean;
  studyGroups: boolean;
  courseUpdates: boolean;
}

const DEFAULT_PREFERENCES: NotificationPreferences = {
  emailAlerts: true,
  pushAlerts: true,
  endorsements: true,
  studyGroups: true,
  courseUpdates: false,
};

export default function NotificationsPage() {
  const { refreshUnreadCount } = useAuth();
  const { t, tp, formatDateTime } = useI18n();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<'ALL' | 'UNREAD' | 'ENDORSEMENTS' | 'COMMENTS'>('ALL');
  const [showPreferences, setShowPreferences] = useState(false);
  const [preferences, setPreferences] = useState<NotificationPreferences>(DEFAULT_PREFERENCES);
  const [prefsSaved, setPrefsSaved] = useState(false);

  // Load persisted notification preferences from backend API (and local cache in demo mode)
  useEffect(() => {
    let active = true;
    async function loadPreferences() {
      if (isDemoModeActive()) {
        try {
          const saved = localStorage.getItem('learnova_notification_prefs');
          if (saved && active) setPreferences(JSON.parse(saved));
        } catch {
          // Ignore storage error
        }
        return;
      }

      try {
        const res = await apiClient<{
          in_app?: { comments?: boolean; upvotes?: boolean; endorsements?: boolean; follows?: boolean; system?: boolean };
          email?: { weekly_digest?: boolean; major_announcements?: boolean };
        }>('notifications/preferences');
        if (active && res.success && res.data) {
          setPreferences({
            emailAlerts: Boolean(res.data.email?.weekly_digest ?? true),
            pushAlerts: Boolean(res.data.in_app?.system ?? true),
            endorsements: Boolean(res.data.in_app?.endorsements ?? true),
            studyGroups: Boolean(res.data.in_app?.follows ?? true),
            courseUpdates: Boolean(res.data.email?.major_announcements ?? false),
          });
        }
      } catch {
        // Fallback silently to default preferences if offline
      }
    }
    void loadPreferences();
    return () => {
      active = false;
    };
  }, []);

  const handleTogglePreference = async (key: keyof NotificationPreferences) => {
    const next = { ...preferences, [key]: !preferences[key] };
    setPreferences(next);

    if (isDemoModeActive()) {
      try {
        localStorage.setItem('learnova_notification_prefs', JSON.stringify(next));
      } catch {
        // Ignore
      }
      setPrefsSaved(true);
      setTimeout(() => setPrefsSaved(false), 2000);
      return;
    }

    try {
      await apiClient('notifications/preferences', {
        method: 'PATCH',
        body: JSON.stringify({
          in_app: {
            comments: true,
            upvotes: next.endorsements,
            endorsements: next.endorsements,
            follows: next.studyGroups,
            system: next.pushAlerts,
          },
          email: {
            weekly_digest: next.emailAlerts,
            major_announcements: next.courseUpdates,
          },
        }),
      });
      setPrefsSaved(true);
      setTimeout(() => setPrefsSaved(false), 2000);
    } catch {
      setPreferences(preferences);
    }
  };

  const fetchNotifications = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiClient<{ data?: Notification[]; unreadCount?: number } | Notification[]>(
        'notifications?limit=50'
      );
      if (res.data) {
        const payload = res.data;
        const notifs = !Array.isArray(payload) && 'data' in payload ? payload.data : payload;
        if (Array.isArray(notifs)) {
          setNotifications(notifs);
          const unread =
            !Array.isArray(payload) && 'unreadCount' in payload ? payload.unreadCount : undefined;
          setUnreadCount(unread ?? notifs.filter((n) => !n.is_read).length);
          return;
        }
      }

      if (isDemoModeActive()) {
        setNotifications(DEMO_NOTIFICATIONS as unknown as Notification[]);
        setUnreadCount(DEMO_NOTIFICATIONS.filter((n) => !n.is_read).length);
      } else {
        setNotifications([]);
        setUnreadCount(0);
      }
    } catch (err) {
      if (isDemoModeActive()) {
        setNotifications(DEMO_NOTIFICATIONS as unknown as Notification[]);
        setUnreadCount(DEMO_NOTIFICATIONS.filter((n) => !n.is_read).length);
      } else {
        setNotifications([]);
        setUnreadCount(0);
        setErrorMsg(err instanceof Error ? err.message : 'Unable to load notifications.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchNotifications();
  }, [fetchNotifications]);

  const handleMarkAsRead = async (id: string) => {
    try {
      await apiClient(`notifications/${id}/read`, { method: 'PATCH' });
    } catch (err) {
      if (!isDemoModeActive()) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to mark notification as read.');
        return;
      }
    }
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    setUnreadCount((prev) => Math.max(0, prev - 1));
    void refreshUnreadCount();
  };

  const handleMarkAllRead = async () => {
    try {
      await apiClient('notifications/read-all', { method: 'POST' });
    } catch (err) {
      if (!isDemoModeActive()) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to mark all notifications as read.');
        return;
      }
    }
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadCount(0);
    void refreshUnreadCount();
  };

  const filteredNotifications = notifications.filter((n) => {
    if (activeFilter === 'UNREAD') return !n.is_read;
    if (activeFilter === 'ENDORSEMENTS')
      return n.type === 'ACCURACY_ENDORSEMENT' || n.type === 'POST_UPVOTE';
    if (activeFilter === 'COMMENTS') return n.type === 'NEW_COMMENT';
    return true;
  });

  const getIconForType = (type: string) => {
    switch (type) {
      case 'ACCURACY_ENDORSEMENT':
        return <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />;
      case 'POST_UPVOTE':
        return <Sparkles className="w-4 h-4 text-primary" />;
      case 'NEW_COMMENT':
        return <MessageSquare className="w-4 h-4 text-brand-violet-600 dark:text-brand-violet-400" />;
      case 'NEW_FOLLOWER':
        return <UserPlus className="w-4 h-4 text-brand-cyan-600 dark:text-brand-cyan-400" />;
      case 'SYSTEM_ALERT':
        return <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />;
      default:
        return <Info className="w-4 h-4 text-muted-foreground" />;
    }
  };

  return (
    <AppShell>
      <div className="max-w-3xl mx-auto space-y-6 pb-16">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-surface-border">
          <div>
            <h1 className="text-2xl font-bold text-foreground tracking-tight flex items-center gap-2 flex-wrap">
              <Bell className="w-6 h-6 text-primary" /> {t('notifications.title')}
              {unreadCount > 0 && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-primary text-primary-foreground">
                  {tp('plurals.unreadCount', unreadCount)}
                </span>
              )}
            </h1>
            <p className="text-xs text-muted-foreground mt-1">
              Peer endorsements, discussion responses, and academic updates.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant={showPreferences ? 'primary' : 'outline'}
              leftIcon={<SlidersHorizontal className="w-4 h-4" />}
              onClick={() => setShowPreferences((prev) => !prev)}
            >
              {t('notifications.preferencesBtn')}
            </Button>
            {unreadCount > 0 && (
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<CheckCheck className="w-4 h-4 text-primary" />}
                onClick={handleMarkAllRead}
              >
                {t('notifications.markAllRead')}
              </Button>
            )}
          </div>
        </div>

        {showPreferences && (
          <Card className="p-5 border-primary/30 space-y-4 animate-fade-in">
            <div className="flex items-center justify-between border-b border-surface-border pb-3">
              <div>
                <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-primary" /> Notification Delivery Preferences
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Configure alerting channels and academic digest frequencies.
                </p>
              </div>
              {prefsSaved && (
                <span className="flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 dark:text-emerald-400 dark:bg-emerald-950/60 dark:border-emerald-800/50 px-2.5 py-0.5 rounded-full">
                  <Check className="w-3 h-3" /> Saved
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="flex items-center justify-between p-3 rounded-xl bg-surface-elevated border border-surface-border cursor-pointer hover:bg-surface-subtle transition">
                <div className="flex items-center gap-2.5">
                  <Mail className="w-4 h-4 text-primary shrink-0" />
                  <div>
                    <span className="font-medium text-foreground block">Email Digests</span>
                    <span className="text-[11px] text-muted-foreground">Weekly activity summaries</span>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={preferences.emailAlerts}
                  onChange={() => handleTogglePreference('emailAlerts')}
                  className="rounded border-surface-border text-primary focus:ring-primary w-4 h-4 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between p-3 rounded-xl bg-surface-elevated border border-surface-border cursor-pointer hover:bg-surface-subtle transition">
                <div className="flex items-center gap-2.5">
                  <Smartphone className="w-4 h-4 text-brand-cyan-600 dark:text-brand-cyan-400 shrink-0" />
                  <div>
                    <span className="font-medium text-foreground block">System &amp; In-App Alerts</span>
                    <span className="text-[11px] text-muted-foreground">Live workspace alerts</span>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={preferences.pushAlerts}
                  onChange={() => handleTogglePreference('pushAlerts')}
                  className="rounded border-surface-border text-primary focus:ring-primary w-4 h-4 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between p-3 rounded-xl bg-surface-elevated border border-surface-border cursor-pointer hover:bg-surface-subtle transition">
                <div className="flex items-center gap-2.5">
                  <Award className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <div>
                    <span className="font-medium text-foreground block">Peer Endorsements</span>
                    <span className="text-[11px] text-muted-foreground">Academic proof citations</span>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={preferences.endorsements}
                  onChange={() => handleTogglePreference('endorsements')}
                  className="rounded border-surface-border text-primary focus:ring-primary w-4 h-4 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between p-3 rounded-xl bg-surface-elevated border border-surface-border cursor-pointer hover:bg-surface-subtle transition">
                <div className="flex items-center gap-2.5">
                  <Users className="w-4 h-4 text-brand-violet-600 dark:text-brand-violet-400 shrink-0" />
                  <div>
                    <span className="font-medium text-foreground block">Follower &amp; Circle Updates</span>
                    <span className="text-[11px] text-muted-foreground">Scholars and study tables</span>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={preferences.studyGroups}
                  onChange={() => handleTogglePreference('studyGroups')}
                  className="rounded border-surface-border text-primary focus:ring-primary w-4 h-4 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between p-3 rounded-xl bg-surface-elevated border border-surface-border cursor-pointer hover:bg-surface-subtle transition sm:col-span-2">
                <div className="flex items-center gap-2.5">
                  <BookOpen className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <div>
                    <span className="font-medium text-foreground block">Curriculum Releases</span>
                    <span className="text-[11px] text-muted-foreground">
                      New lesson modules from enrolled instructors
                    </span>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={preferences.courseUpdates}
                  onChange={() => handleTogglePreference('courseUpdates')}
                  className="rounded border-surface-border text-primary focus:ring-primary w-4 h-4 cursor-pointer"
                />
              </label>
            </div>
          </Card>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant={activeFilter === 'ALL' ? 'primary' : 'outline'}
            onClick={() => setActiveFilter('ALL')}
          >
            {t('notifications.allTab')}
          </Button>
          <Button
            size="sm"
            variant={activeFilter === 'UNREAD' ? 'primary' : 'outline'}
            onClick={() => setActiveFilter('UNREAD')}
          >
            {t('notifications.unreadOnly')} ({unreadCount})
          </Button>
          <Button
            size="sm"
            variant={activeFilter === 'ENDORSEMENTS' ? 'primary' : 'outline'}
            onClick={() => setActiveFilter('ENDORSEMENTS')}
          >
            Endorsements
          </Button>
          <Button
            size="sm"
            variant={activeFilter === 'COMMENTS' ? 'primary' : 'outline'}
            onClick={() => setActiveFilter('COMMENTS')}
          >
            Discussions
          </Button>
        </div>

        <div className="space-y-3">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3">
              <LoadingSpinner size="lg" />
              <p className="text-xs text-muted-foreground font-mono">Fetching notifications...</p>
            </div>
          ) : errorMsg ? (
            <ErrorState
              title="Unable to Load Notifications"
              message={errorMsg}
              onRetry={fetchNotifications}
            />
          ) : filteredNotifications.length > 0 ? (
            filteredNotifications.map((notif) => (
              <Card
                key={notif.id}
                className={`p-4 flex items-start justify-between gap-4 transition-all ${
                  !notif.is_read
                    ? 'border-blue-300 bg-blue-50/70 dark:border-indigo-500/40 dark:bg-indigo-950/20'
                    : 'hover:border-surface-border-hover'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="p-2 rounded-xl bg-surface-subtle shrink-0 mt-0.5 border border-surface-border">
                    {getIconForType(notif.type)}
                  </div>

                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-foreground text-xs sm:text-sm">
                        {notif.title}
                      </span>
                      {!notif.is_read && (
                        <span className="w-2 h-2 rounded-full bg-primary shrink-0" />
                      )}
                    </div>

                    <p className="text-xs text-foreground-secondary leading-relaxed">{notif.body}</p>

                    <span className="text-[10px] text-muted-foreground font-mono block pt-0.5">
                      {formatDateTime(notif.created_at)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {notif.resource_path && (
                    <Link href={notif.resource_path}>
                      <Button size="sm" variant="ghost" className="text-xs">
                        View &rarr;
                      </Button>
                    </Link>
                  )}

                  {!notif.is_read && (
                    <button
                      type="button"
                      onClick={() => handleMarkAsRead(notif.id)}
                      className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-surface-subtle transition-colors"
                      title="Mark as read"
                      aria-label="Mark notification as read"
                    >
                      <CheckCheck className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </Card>
            ))
          ) : (
            <EmptyState
              title={t('notifications.emptyTitle')}
              description={t('messages.minorPrivacyPreviewNote')}
            />
          )}
        </div>
      </div>
    </AppShell>
  );
}
