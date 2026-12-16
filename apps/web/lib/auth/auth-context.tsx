'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import type { Session, User } from '@supabase/supabase-js';
import type { Profile } from '@platform/types';
import { getSupabaseBrowserClient, isSupabaseBrowserConfigured } from '@/lib/supabase/client';
import { apiClient } from '@/lib/api-client';
import { isDemoModeActive, deactivateDemoMode } from '@/lib/demo/demo-service';
import { DEMO_STUDENT } from '@/lib/demo/demo-fixtures';
import { STORAGE_KEY as I18N_STORAGE_KEY } from '@/lib/i18n';

export interface AuthUserSummary {
  id: string;
  email: string;
  username: string;
  displayName: string;
  role: string;
  headline?: string;
  avatarUrl?: string | null;
  isVerified: boolean;
  isDemo: boolean;
}

interface AuthContextValue {
  user: AuthUserSummary | null;
  session: Session | null;
  profile: Profile | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isConfigured: boolean;
  unreadNotifications: number;
  refreshProfile: () => Promise<void>;
  refreshUnreadCount: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function mapSupabaseUserToSummary(
  supaUser: User,
  profile: Profile | null
): AuthUserSummary {
  const displayName =
    profile?.display_name ||
    (supaUser.user_metadata?.display_name as string) ||
    (supaUser.user_metadata?.full_name as string) ||
    supaUser.email?.split('@')[0] ||
    'Scholar';

  const username =
    profile?.username ||
    (supaUser.user_metadata?.username as string) ||
    supaUser.email?.split('@')[0]?.replace(/[^a-zA-Z0-9_]/g, '_') ||
    'scholar';

  // Authoritative role comes from DB profile or app_metadata (never user_metadata)
  const role =
    profile?.role ||
    (supaUser.app_metadata?.role as string) ||
    'STUDENT';

  return {
    id: supaUser.id,
    email: supaUser.email || '',
    username,
    displayName,
    role,
    headline: profile?.headline || (supaUser.user_metadata?.institution as string) || undefined,
    avatarUrl: profile?.avatar_url || null,
    isVerified:
      profile?.verification_status === 'VERIFIED' ||
      ['EDUCATOR', 'CREATOR', 'RESEARCHER', 'ADMIN'].includes(role),
    isDemo: false,
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [user, setUser] = useState<AuthUserSummary | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [unreadNotifications, setUnreadNotifications] = useState<number>(0);

  const isConfigured = isSupabaseBrowserConfigured();

  const refreshUnreadCount = useCallback(async () => {
    try {
      const res = await apiClient<
        Array<{ is_read?: boolean }> | { data?: Array<{ is_read?: boolean }>; unreadCount?: number }
      >('notifications?limit=30');
      const payload = res as unknown as {
        unreadCount?: number;
        data?: Array<{ is_read?: boolean }> | { unreadCount?: number; data?: Array<{ is_read?: boolean }> };
      };
      if (typeof payload?.unreadCount === 'number') {
        setUnreadNotifications(payload.unreadCount);
      } else if (Array.isArray(res.data)) {
        setUnreadNotifications(res.data.filter((n) => !n.is_read).length);
      } else if (res.data && typeof res.data === 'object') {
        const nested = res.data as { unreadCount?: number; data?: Array<{ is_read?: boolean }> };
        if (typeof nested.unreadCount === 'number') {
          setUnreadNotifications(nested.unreadCount);
        } else if (Array.isArray(nested.data)) {
          setUnreadNotifications(nested.data.filter((n) => !n.is_read).length);
        }
      }
    } catch {
      // Non-critical badge update; leave existing count untouched
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (isDemoModeActive()) {
      setUser({
        id: DEMO_STUDENT.id,
        email: DEMO_STUDENT.email,
        username: DEMO_STUDENT.username,
        displayName: DEMO_STUDENT.name,
        role: DEMO_STUDENT.role,
        headline: DEMO_STUDENT.headline,
        avatarUrl: null,
        isVerified: false,
        isDemo: true,
      });
      await refreshUnreadCount();
      return;
    }

    if (!isSupabaseBrowserConfigured()) {
      setUser(null);
      setProfile(null);
      return;
    }

    try {
      const supabase = getSupabaseBrowserClient();
      const {
        data: { session: currentSession },
      } = await supabase.auth.getSession();

      setSession(currentSession);

      if (!currentSession?.user) {
        setUser(null);
        setProfile(null);
        setUnreadNotifications(0);
        return;
      }

      let fetchedProfile: Profile | null = null;
      try {
        const res = await apiClient<Profile>('profiles/me');
        if (res.success && res.data) {
          fetchedProfile = res.data;
        }
      } catch {
        // Backend API may be offline in web-only dev; fallback gracefully to Supabase user
      }

      setProfile(fetchedProfile);
      setUser(mapSupabaseUserToSummary(currentSession.user, fetchedProfile));
      await refreshUnreadCount();
    } catch {
      setUser(null);
      setProfile(null);
    }
  }, [refreshUnreadCount]);

  useEffect(() => {
    let active = true;

    const init = async () => {
      setIsLoading(true);
      await refreshProfile();
      if (active) setIsLoading(false);
    };

    void init();

    if (!isSupabaseBrowserConfigured()) {
      return () => {
        active = false;
      };
    }

    const supabase = getSupabaseBrowserClient();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, nextSession) => {
      if (!active) return;

      if (event === 'SIGNED_OUT') {
        setSession(null);
        setProfile(null);
        setUnreadNotifications(0);
        if (!isDemoModeActive()) {
          setUser(null);
        }
        return;
      }

      setSession(nextSession);
      if (nextSession?.user) {
        let fetchedProfile: Profile | null = null;
        try {
          const res = await apiClient<Profile>('profiles/me');
          if (res.success && res.data) {
            fetchedProfile = res.data;
          }
        } catch {
          // Ignore backend offline error
        }
        if (active) {
          setProfile(fetchedProfile);
          setUser(mapSupabaseUserToSummary(nextSession.user, fetchedProfile));
          void refreshUnreadCount();
        }
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [refreshProfile, refreshUnreadCount]);

  const signOut = useCallback(async () => {
    try {
      try {
        localStorage.removeItem(I18N_STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }
      if (isDemoModeActive()) {
        deactivateDemoMode();
      }
      if (isSupabaseBrowserConfigured()) {
        const supabase = getSupabaseBrowserClient();
        await supabase.auth.signOut();
      }
    } finally {
      setSession(null);
      setProfile(null);
      setUser(null);
      setUnreadNotifications(0);
      router.push('/auth/login');
      router.refresh();
    }
  }, [router]);

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        isLoading,
        isAuthenticated: Boolean(user),
        isConfigured,
        unreadNotifications,
        refreshProfile,
        refreshUnreadCount,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    return {
      user: null,
      session: null,
      profile: null,
      isLoading: false,
      isAuthenticated: false,
      isConfigured: false,
      unreadNotifications: 0,
      refreshProfile: async () => {},
      refreshUnreadCount: async () => {},
      signOut: async () => {},
    };
  }
  return context;
}
