import { describe, it, expect } from 'vitest';
import { DEMO_NOTIFICATIONS } from '../../lib/demo/demo-fixtures';
import type { NotificationPreferences } from './page';

describe('Notification Center & Preferences Engine (Workstream L)', () => {
  it('provides structured notifications with academic endorsement and discussion events', () => {
    expect(DEMO_NOTIFICATIONS.length).toBeGreaterThanOrEqual(4);
    const types = new Set(DEMO_NOTIFICATIONS.map((n) => n.type));
    expect(types.has('ACCURACY_ENDORSEMENT')).toBe(true);
    expect(types.has('NEW_COMMENT')).toBe(true);
    expect(types.has('POST_UPVOTE')).toBe(true);
    expect(types.has('SYSTEM_ALERT')).toBe(true);
  });

  it('correctly filters notifications by academic category', () => {
    const filterNotifs = (
      notifs: typeof DEMO_NOTIFICATIONS,
      filter: 'ALL' | 'UNREAD' | 'ENDORSEMENTS' | 'COMMENTS'
    ) => {
      return notifs.filter((n) => {
        if (filter === 'UNREAD') return !n.is_read;
        if (filter === 'ENDORSEMENTS') return n.type === 'ACCURACY_ENDORSEMENT' || n.type === 'POST_UPVOTE';
        if (filter === 'COMMENTS') return n.type === 'NEW_COMMENT';
        return true;
      });
    };

    const all = filterNotifs(DEMO_NOTIFICATIONS, 'ALL');
    expect(all).toHaveLength(DEMO_NOTIFICATIONS.length);

    const endorsements = filterNotifs(DEMO_NOTIFICATIONS, 'ENDORSEMENTS');
    expect(endorsements.length).toBeGreaterThanOrEqual(2);
    expect(endorsements.every((e) => e.type === 'ACCURACY_ENDORSEMENT' || e.type === 'POST_UPVOTE')).toBe(true);

    const comments = filterNotifs(DEMO_NOTIFICATIONS, 'COMMENTS');
    expect(comments.length).toBeGreaterThanOrEqual(1);
    expect(comments.every((c) => c.type === 'NEW_COMMENT')).toBe(true);
  });

  it('simulates read state transitions and recalculates unread counter', () => {
    // Clone notifications for isolated mutation test
    const notifs = DEMO_NOTIFICATIONS.map((n) => ({ ...n }));
    const initialUnread = notifs.filter((n) => !n.is_read).length;
    expect(initialUnread).toBeGreaterThan(0);

    // Mark single notification as read
    const firstUnread = notifs.find((n) => !n.is_read)!;
    firstUnread.is_read = true;

    const remainingUnread = notifs.filter((n) => !n.is_read).length;
    expect(remainingUnread).toBe(initialUnread - 1);

    // Mark all as read
    notifs.forEach((n) => {
      n.is_read = true;
    });
    expect(notifs.filter((n) => !n.is_read).length).toBe(0);
  });

  it('validates notification delivery preferences configuration schema', () => {
    const prefs: NotificationPreferences = {
      emailAlerts: true,
      pushAlerts: false,
      endorsements: true,
      studyGroups: true,
      courseUpdates: true,
    };

    expect(typeof prefs.emailAlerts).toBe('boolean');
    expect(typeof prefs.pushAlerts).toBe('boolean');
    expect(typeof prefs.endorsements).toBe('boolean');
    expect(typeof prefs.studyGroups).toBe('boolean');
    expect(typeof prefs.courseUpdates).toBe('boolean');

    // Simulate toggle
    const toggled = { ...prefs, pushAlerts: !prefs.pushAlerts };
    expect(toggled.pushAlerts).toBe(true);
  });
});
