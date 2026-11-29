'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/layout/app-shell';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { EmptyState, LoadingSpinner } from '@/components/ui/feedback';
import { apiClient } from '@/lib/api-client';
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
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState<'ALL' | 'UNREAD' | 'ENDORSEMENTS' | 'COMMENTS'>('ALL');
  const [showPreferences, setShowPreferences] = useState(false);
  const [preferences, setPreferences] = useState<NotificationPreferences>(DEFAULT_PREFERENCES);
  const [prefsSaved, setPrefsSaved] = useState(false);

  // Load preferences from localStorage on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem('learnova_notification_prefs');
      if (saved) {
        setPreferences(JSON.parse(saved));
      }
    } catch {
      // Ignored
    }
  }, []);

  const handleTogglePreference = (key: keyof NotificationPreferences) => {
    setPreferences((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem('learnova_notification_prefs', JSON.stringify(next));
      } catch {
        // Ignored
      }
      setPrefsSaved(true);
      setTimeout(() => setPrefsSaved(false), 2000);
      return next;
    });
  };

  const fetchNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient<{ data?: Notification[]; unreadCount?: number } | Notification[]>('notifications?limit=50');
      if (res.data) {
        const payload = res.data;
        const notifs = !Array.isArray(payload) && 'data' in payload ? payload.data : payload;
        if (Array.isArray(notifs) && notifs.length > 0) {
          setNotifications(notifs);
          const unread = !Array.isArray(payload) && 'unreadCount' in payload ? payload.unreadCount : undefined;
          setUnreadCount(unread ?? notifs.filter((n) => !n.is_read).length);
          return;
        }
      }
      // Demo fallback
      setNotifications(DEMO_NOTIFICATIONS as unknown as Notification[]);
      setUnreadCount(DEMO_NOTIFICATIONS.filter((n) => !n.is_read).length);
    } catch {
      setNotifications(DEMO_NOTIFICATIONS as unknown as Notification[]);
      setUnreadCount(DEMO_NOTIFICATIONS.filter((n) => !n.is_read).length);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  const handleMarkAsRead = async (id: string) => {
    try {
      await apiClient(`notifications/${id}/read`, { method: 'PATCH' });
    } catch {
      // Fallback local update
    }
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
    );
    setUnreadCount((prev) => Math.max(0, prev - 1));
  };

  const handleMarkAllRead = async () => {
    try {
      await apiClient('notifications/read-all', { method: 'POST' });
    } catch {
      // Fallback local update
    }
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadCount(0);
  };

  const filteredNotifications = notifications.filter((n) => {
    if (activeFilter === 'UNREAD') return !n.is_read;
    if (activeFilter === 'ENDORSEMENTS') return n.type === 'ACCURACY_ENDORSEMENT' || n.type === 'POST_UPVOTE';
    if (activeFilter === 'COMMENTS') return n.type === 'NEW_COMMENT';
    return true;
  });

  const getIconForType = (type: string) => {
    switch (type) {
      case 'ACCURACY_ENDORSEMENT':
        return <CheckCircle2 className="w-4 h-4 text-emerald-400" />;
      case 'POST_UPVOTE':
        return <Sparkles className="w-4 h-4 text-brand-indigo-400" />;
      case 'NEW_COMMENT':
        return <MessageSquare className="w-4 h-4 text-brand-violet-400" />;
      case 'NEW_FOLLOWER':
        return <UserPlus className="w-4 h-4 text-cyan-400" />;
      case 'SYSTEM_ALERT':
        return <AlertTriangle className="w-4 h-4 text-amber-400" />;
      default:
        return <Info className="w-4 h-4 text-slate-400" />;
    }
  };

  return (
    <AppShell>
      <div className="max-w-3xl mx-auto space-y-6 pb-16">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-surface-border/60">
          <div>
            <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
              <Bell className="w-6 h-6 text-brand-indigo-400" /> Notifications
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-brand-indigo-600 text-white">
                  {unreadCount} unread
                </span>
              )}
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              Peer endorsements, discussion responses, and academic updates.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant={showPreferences ? 'primary' : 'outline'}
              leftIcon={<SlidersHorizontal className="w-4 h-4" />}
              onClick={() => setShowPreferences((prev) => !prev)}
            >
              Preferences
            </Button>
            {unreadCount > 0 && (
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<CheckCheck className="w-4 h-4 text-brand-indigo-400" />}
                onClick={handleMarkAllRead}
              >
                Mark All as Read
              </Button>
            )}
          </div>
        </div>

        {/* Notification Preferences Drawer/Panel */}
        {showPreferences && (
          <Card className="p-5 border-indigo-500/30 bg-slate-900/90 shadow-xl space-y-4 animate-fade-in">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-indigo-400" /> Notification Delivery Preferences
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Configure real-time alerting channels and academic digest frequencies.
                </p>
              </div>
              {prefsSaved && (
                <span className="flex items-center gap-1 text-[11px] font-medium text-emerald-400 bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-800/50">
                  <Check className="w-3 h-3" /> Saved
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="flex items-center justify-between p-3 rounded-xl bg-slate-800/40 border border-slate-800 cursor-pointer hover:bg-slate-800/70 transition">
                <div className="flex items-center gap-2.5">
                  <Mail className="w-4 h-4 text-indigo-400" />
                  <div>
                    <span className="font-medium text-slate-200 block">Email Digests</span>
                    <span className="text-[11px] text-slate-400">Weekly summaries of activity</span>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={preferences.emailAlerts}
                  onChange={() => handleTogglePreference('emailAlerts')}
                  className="rounded border-slate-700 text-indigo-600 focus:ring-indigo-500 w-4 h-4 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between p-3 rounded-xl bg-slate-800/40 border border-slate-800 cursor-pointer hover:bg-slate-800/70 transition">
                <div className="flex items-center gap-2.5">
                  <Smartphone className="w-4 h-4 text-cyan-400" />
                  <div>
                    <span className="font-medium text-slate-200 block">Push Notifications</span>
                    <span className="text-[11px] text-slate-400">Browser desktop alerts</span>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={preferences.pushAlerts}
                  onChange={() => handleTogglePreference('pushAlerts')}
                  className="rounded border-slate-700 text-indigo-600 focus:ring-indigo-500 w-4 h-4 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between p-3 rounded-xl bg-slate-800/40 border border-slate-800 cursor-pointer hover:bg-slate-800/70 transition">
                <div className="flex items-center gap-2.5">
                  <Award className="w-4 h-4 text-emerald-400" />
                  <div>
                    <span className="font-medium text-slate-200 block">Peer Endorsements</span>
                    <span className="text-[11px] text-slate-400">Formal academic proof citations</span>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={preferences.endorsements}
                  onChange={() => handleTogglePreference('endorsements')}
                  className="rounded border-slate-700 text-indigo-600 focus:ring-indigo-500 w-4 h-4 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between p-3 rounded-xl bg-slate-800/40 border border-slate-800 cursor-pointer hover:bg-slate-800/70 transition">
                <div className="flex items-center gap-2.5">
                  <Users className="w-4 h-4 text-violet-400" />
                  <div>
                    <span className="font-medium text-slate-200 block">Study Group Invites</span>
                    <span className="text-[11px] text-slate-400">Invitations to live study tables</span>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={preferences.studyGroups}
                  onChange={() => handleTogglePreference('studyGroups')}
                  className="rounded border-slate-700 text-indigo-600 focus:ring-indigo-500 w-4 h-4 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between p-3 rounded-xl bg-slate-800/40 border border-slate-800 cursor-pointer hover:bg-slate-800/70 transition sm:col-span-2">
                <div className="flex items-center gap-2.5">
                  <BookOpen className="w-4 h-4 text-amber-400" />
                  <div>
                    <span className="font-medium text-slate-200 block">Curriculum Releases</span>
                    <span className="text-[11px] text-slate-400">New lesson modules from enrolled professors</span>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={preferences.courseUpdates}
                  onChange={() => handleTogglePreference('courseUpdates')}
                  className="rounded border-slate-700 text-indigo-600 focus:ring-indigo-500 w-4 h-4 cursor-pointer"
                />
              </label>
            </div>
          </Card>
        )}

        {/* Filter Pills */}
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant={activeFilter === 'ALL' ? 'primary' : 'outline'}
            onClick={() => setActiveFilter('ALL')}
          >
            All Notifications
          </Button>
          <Button
            size="sm"
            variant={activeFilter === 'UNREAD' ? 'primary' : 'outline'}
            onClick={() => setActiveFilter('UNREAD')}
          >
            Unread ({unreadCount})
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

        {/* Notifications List */}
        <div className="space-y-3">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3">
              <LoadingSpinner size="lg" />
              <p className="text-xs text-slate-400 font-mono">Fetching notifications...</p>
            </div>
          ) : filteredNotifications.length > 0 ? (
            filteredNotifications.map((notif) => (
              <Card
                key={notif.id}
                className={`p-4 flex items-start justify-between gap-4 transition-all ${
                  !notif.is_read
                    ? 'border-brand-indigo-500/40 bg-brand-indigo-950/20'
                    : 'border-surface-border/60 hover:border-surface-border'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-surface-elevated shrink-0 mt-0.5">
                    {getIconForType(notif.type)}
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-white text-xs sm:text-sm">
                        {notif.title}
                      </span>
                      {!notif.is_read && (
                        <span className="w-2 h-2 rounded-full bg-brand-indigo-500 shrink-0" />
                      )}
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed">
                      {notif.body}
                    </p>

                    <span className="text-[10px] text-slate-500 font-mono block pt-0.5">
                      {new Date(notif.created_at).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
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
                      onClick={() => handleMarkAsRead(notif.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-surface-elevated transition-colors"
                      title="Mark as read"
                    >
                      <CheckCheck className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </Card>
            ))
          ) : (
            <EmptyState
              title="No notifications"
              description="You're all caught up! Peer endorsements, responses, and follows will appear here."
            />
          )}
        </div>
      </div>
    </AppShell>
  );
}
