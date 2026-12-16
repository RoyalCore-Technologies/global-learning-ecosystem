'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar } from '@/components/ui/avatar';
import { Tabs } from '@/components/ui/tabs';
import { EmptyState, ErrorState, LoadingSpinner } from '@/components/ui/feedback';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/lib/auth/auth-context';
import { useI18n, formatMonetaryAmount } from '@/lib/i18n';
import { apiClient, ApiError } from '@/lib/api-client';
import type { Profile, Post, Course, CreatorChannel, FounderProfile } from '@platform/types';
import { FounderMasterView } from '@/components/profile/founder-master-view';
import {
  UserPlus,
  UserCheck,
  Edit3,
  Share2,
  BookOpen,
  Github,
  Linkedin,
  Globe,
  Calendar,
  CheckCircle2,
  MessageSquare,
  Radio,
} from 'lucide-react';

interface ProfileViewProps {
  username: string;
}

export function ProfileView({ username }: ProfileViewProps) {
  const router = useRouter();
  const toast = useToast();
  const { user } = useAuth();
  const { t, language, formatDate, translateError } = useI18n();
  const currentUserId = user?.id ?? null;

  const [profile, setProfile] = useState<(Profile & { is_following?: boolean; is_founder?: boolean }) | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [followers, setFollowers] = useState<Profile[]>([]);
  const [following, setFollowing] = useState<Profile[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [channels, setChannels] = useState<CreatorChannel[]>([]);
  const [loading, setLoading] = useState(true);
  const [postsLoading, setPostsLoading] = useState(false);
  const [networkLoading, setNetworkLoading] = useState(false);
  const [creatorContentLoading, setCreatorContentLoading] = useState(false);
  const [error, setError] = useState<{ message: string; isNotFound: boolean } | null>(null);
  const [activeTab, setActiveTab] = useState<
    'posts' | 'courses' | 'about' | 'followers' | 'following' | 'founder'
  >('posts');
  const [isFollowLoading, setIsFollowLoading] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);

  const fetchProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient<Profile & { is_following?: boolean }>(`profiles/${username}`);
      if (res.data) {
        setProfile(res.data);
      } else {
        setError({ message: 'Scholar profile not found.', isNotFound: true });
      }
    } catch (err: unknown) {
      const isNotFound = err instanceof ApiError && err.statusCode === 404;
      setError({
        message:
          err instanceof ApiError
            ? translateError(err.code, err.message)
            : (err instanceof Error ? err.message : null) || t('errors.serverError'),
        isNotFound,
      });
    } finally {
      setLoading(false);
    }
  }, [username, t, translateError]);

  useEffect(() => {
    void fetchProfile();
  }, [fetchProfile]);

  useEffect(() => {
    if (!profile?.id) return;
    if (activeTab === 'posts') {
      setPostsLoading(true);
      apiClient<{ data?: Post[] } | Post[]>(`posts?author_id=${profile.id}&limit=20`)
        .then((res) => {
          if (res.data && !Array.isArray(res.data) && Array.isArray(res.data.data)) {
            setPosts(res.data.data);
          } else if (Array.isArray(res.data)) {
            setPosts(res.data);
          }
        })
        .catch(() => setPosts([]))
        .finally(() => setPostsLoading(false));
    } else if (activeTab === 'followers') {
      setNetworkLoading(true);
      apiClient<{ data?: Profile[] } | Profile[]>(`profiles/${profile.id}/followers`)
        .then((res) => {
          if (res.data && !Array.isArray(res.data) && Array.isArray(res.data.data)) {
            setFollowers(res.data.data);
          } else if (Array.isArray(res.data)) {
            setFollowers(res.data);
          }
        })
        .catch(() => setFollowers([]))
        .finally(() => setNetworkLoading(false));
    } else if (activeTab === 'following') {
      setNetworkLoading(true);
      apiClient<{ data?: Profile[] } | Profile[]>(`profiles/${profile.id}/following`)
        .then((res) => {
          if (res.data && !Array.isArray(res.data) && Array.isArray(res.data.data)) {
            setFollowing(res.data.data);
          } else if (Array.isArray(res.data)) {
            setFollowing(res.data);
          }
        })
        .catch(() => setFollowing([]))
        .finally(() => setNetworkLoading(false));
    } else if (activeTab === 'courses') {
      setCreatorContentLoading(true);
      Promise.all([
        apiClient<{ data?: Course[] } | Course[]>(`courses?instructor_id=${profile.id}&limit=20`),
        apiClient<{ data?: CreatorChannel[] } | CreatorChannel[]>(`channels?owner_id=${profile.id}&limit=10`),
      ])
        .then(([coursesRes, channelsRes]) => {
          if (coursesRes.data && Array.isArray(coursesRes.data)) {
            setCourses(coursesRes.data);
          } else if (coursesRes.data && !Array.isArray(coursesRes.data) && Array.isArray(coursesRes.data.data)) {
            setCourses(coursesRes.data.data);
          } else {
            setCourses([]);
          }

          if (channelsRes.data && !Array.isArray(channelsRes.data) && Array.isArray(channelsRes.data.data)) {
            setChannels(channelsRes.data.data);
          } else if (channelsRes.data && Array.isArray(channelsRes.data)) {
            setChannels(channelsRes.data);
          } else {
            setChannels([]);
          }
        })
        .catch(() => {
          setCourses([]);
          setChannels([]);
        })
        .finally(() => setCreatorContentLoading(false));
    }
  }, [profile?.id, activeTab]);

  const handleToggleFollow = async () => {
    if (!profile || isFollowLoading) return;
    if (!currentUserId) {
      toast.warning('Please sign in to follow scholars.');
      return;
    }

    setIsFollowLoading(true);
    const prevFollowing = !!profile.is_following;
    const prevCount = profile.follower_count || 0;

    setProfile({
      ...profile,
      is_following: !prevFollowing,
      follower_count: prevFollowing ? Math.max(0, prevCount - 1) : prevCount + 1,
    });

    try {
      const res = await apiClient<{ isFollowing: boolean; followerCount: number }>(
        `profiles/${profile.id}/follow`,
        { method: 'POST' }
      );

      if (res.data) {
        setProfile((prev) =>
          prev
            ? {
                ...prev,
                is_following: res.data!.isFollowing,
                follower_count: res.data!.followerCount,
              }
            : null
        );
      }
    } catch (err) {
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              is_following: prevFollowing,
              follower_count: prevCount,
            }
          : null
      );
      toast.error(
        err instanceof ApiError
          ? translateError(err.code, err.message)
          : err instanceof Error
          ? err.message
          : t('errors.tryAgain')
      );
    } finally {
      setIsFollowLoading(false);
    }
  };

  const handleShare = async () => {
    if (typeof window !== 'undefined') {
      try {
        await navigator.clipboard.writeText(window.location.href);
        setCopiedShare(true);
        toast.success('Profile link copied to clipboard.');
        setTimeout(() => setCopiedShare(false), 2000);
      } catch {
        toast.error('Unable to copy link.');
      }
    }
  };

  const isOwnProfile = currentUserId === profile?.id;

  if (loading) {
    return (
      <AppShell>
        <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
          <LoadingSpinner size="lg" />
          <p className="text-xs text-muted-foreground font-mono">
            {t('profileDetail.loadingProfile')}
          </p>
        </div>
      </AppShell>
    );
  }

  if (error || !profile) {
    return (
      <AppShell>
        <div className="max-w-xl mx-auto py-16 px-4">
          {error && !error.isNotFound ? (
            <ErrorState
              title={t('profileDetail.errorTitle')}
              message={error.message}
              onRetry={fetchProfile}
              retryLabel={t('common.retryRequest')}
            />
          ) : (
            <EmptyState
              title={t('profileDetail.notFoundTitle')}
              description={t('profileDetail.notFoundDesc')}
              actionLabel={t('profileDetail.backToFeed')}
              onAction={() => router.push('/explore')}
            />
          )}
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="max-w-5xl mx-auto space-y-6 pb-16">
        <Card variant="elevated" className="overflow-hidden">
          <div className="h-32 sm:h-44 bg-gradient-to-r from-blue-100 via-indigo-50 to-cyan-50 dark:from-indigo-950 dark:via-slate-900 dark:to-violet-950 border-b border-surface-border relative" />

          <div className="px-6 pb-6 pt-0 relative">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between -mt-14 sm:-mt-16 gap-4 mb-4">
              <div className="relative">
                <Avatar
                  src={profile.avatar_url}
                  name={profile.display_name}
                  size="xl"
                  className="w-24 h-24 sm:w-28 sm:h-28 ring-4 ring-surface-card shadow-lg text-2xl"
                />
              </div>

              <div className="flex items-center gap-2 self-start sm:self-auto">
                <Button
                  size="sm"
                  variant="outline"
                  leftIcon={<Share2 className="w-3.5 h-3.5" />}
                  onClick={handleShare}
                >
                  {copiedShare ? t('profileDetail.copiedLink') : t('profileDetail.shareProfile')}
                </Button>

                {isOwnProfile ? (
                  <Link href="/profile/edit">
                    <Button size="sm" variant="primary" leftIcon={<Edit3 className="w-3.5 h-3.5" />}>
                      {t('profileDetail.editProfile')}
                    </Button>
                  </Link>
                ) : (
                  <Button
                    size="sm"
                    variant={profile.is_following ? 'secondary' : 'primary'}
                    leftIcon={
                      profile.is_following ? (
                        <UserCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <UserPlus className="w-3.5 h-3.5" />
                      )
                    }
                    onClick={handleToggleFollow}
                    isLoading={isFollowLoading}
                  >
                    {profile.is_following ? t('profileDetail.followingBtn') : t('profileDetail.followBtn')}
                  </Button>
                )}
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 dir="auto" className="text-xl sm:text-2xl font-bold text-foreground tracking-tight">
                    {profile.display_name}
                  </h1>
                  <Badge
                    roleType={profile.role}
                    isVerified={profile.verification_status === 'VERIFIED'}
                  />
                </div>
                <p className="text-xs sm:text-sm font-mono text-muted-foreground mt-0.5" dir="ltr">
                  @{profile.username}
                </p>
              </div>

              {profile.headline && (
                <p dir="auto" className="text-sm text-foreground-secondary font-medium leading-relaxed max-w-2xl">
                  {profile.headline}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-6 py-2.5 border-y border-surface-border text-xs">
                <button
                  type="button"
                  onClick={() => setActiveTab('posts')}
                  className="flex items-center gap-1.5 hover:text-primary transition-colors"
                >
                  <span className="font-bold text-foreground text-sm">
                    {profile.posts_count ?? 0}
                  </span>
                  <span className="text-muted-foreground">{t('profileDetail.publishedInsightsStat')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('followers')}
                  className="flex items-center gap-1.5 hover:text-primary transition-colors"
                >
                  <span className="font-bold text-foreground text-sm">
                    {profile.follower_count ?? 0}
                  </span>
                  <span className="text-muted-foreground">{t('profileDetail.followersStat')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('following')}
                  className="flex items-center gap-1.5 hover:text-primary transition-colors"
                >
                  <span className="font-bold text-foreground text-sm">
                    {profile.following_count ?? 0}
                  </span>
                  <span className="text-muted-foreground">{t('profileDetail.followingStat')}</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground pt-1">
                {profile.github_url && (
                  <a
                    href={profile.github_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1.5 hover:text-foreground transition-colors"
                  >
                    <Github className="w-3.5 h-3.5" />
                    <span>GitHub</span>
                  </a>
                )}
                {profile.linkedin_url && (
                  <a
                    href={profile.linkedin_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1.5 hover:text-primary transition-colors"
                  >
                    <Linkedin className="w-3.5 h-3.5" />
                    <span>LinkedIn</span>
                  </a>
                )}
                {profile.website_url && (
                  <a
                    href={profile.website_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1.5 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>Website</span>
                  </a>
                )}
                <div className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" />
                  <span>
                    {t('profileDetail.scholarSince', {
                      date: formatDate(profile.created_at, {
                        month: 'short',
                        year: 'numeric',
                      }),
                    })}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </Card>

        <div className="space-y-4">
          <Tabs
            tabs={[
              ...(profile.is_founder ? [{ id: 'founder', label: t('profileDetail.tabFounder') }] : []),
              { id: 'posts', label: t('profileDetail.tabPosts'), count: profile.posts_count },
              { id: 'courses', label: t('profileDetail.tabCourses') },
              { id: 'about', label: t('profileDetail.tabAbout') },
              { id: 'followers', label: t('profileDetail.tabFollowers'), count: profile.follower_count },
              { id: 'following', label: t('profileDetail.tabFollowing'), count: profile.following_count },
            ]}
            activeTab={activeTab}
            onChange={(tabId) => setActiveTab(tabId as typeof activeTab)}
          />

          {activeTab === 'founder' && profile.is_founder && (
            <FounderMasterView founder={profile as FounderProfile} />
          )}

          {activeTab === 'posts' && (
            <div className="space-y-3">
              {postsLoading ? (
                <div className="py-12 flex justify-center">
                  <LoadingSpinner size="md" />
                </div>
              ) : posts.length > 0 ? (
                posts.map((post) => (
                  <Card key={post.id} variant="default" className="hover:border-primary/40 transition-all">
                    <CardHeader className="pb-2 border-b-0">
                      <div className="flex items-center justify-between">
                        <Badge variant="default" className="text-[10px] uppercase">
                          {post.type}
                        </Badge>
                        <span className="text-[10px] text-muted-foreground">
                          {formatDate(post.created_at)}
                        </span>
                      </div>
                      <Link href={`/posts/${post.slug}`}>
                        <CardTitle dir="auto" className="text-base font-bold text-foreground hover:text-primary transition-colors mt-1">
                          {post.title}
                        </CardTitle>
                      </Link>
                    </CardHeader>
                    {post.summary && (
                      <CardContent className="pb-2 pt-0">
                        <p dir="auto" className="text-xs text-foreground-secondary leading-relaxed line-clamp-2">
                          {post.summary}
                        </p>
                      </CardContent>
                    )}
                    <CardFooter className="flex items-center justify-between text-xs text-muted-foreground pt-3">
                      <div className="flex items-center gap-4">
                        <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {t('profileDetail.endorsementsCount', { count: post.upvote_count })}
                        </span>
                        <span className="flex items-center gap-1">
                          <MessageSquare className="w-3.5 h-3.5" />
                          {t('profileDetail.discussionsCount', { count: post.comment_count })}
                        </span>
                      </div>
                      <Link href={`/posts/${post.slug}`}>
                        <Button size="sm" variant="ghost" className="text-xs">
                          {t('profileDetail.readArticle')} <span aria-hidden="true" className="inline-block rtl:rotate-180">&rarr;</span>
                        </Button>
                      </Link>
                    </CardFooter>
                  </Card>
                ))
              ) : (
                <EmptyState
                  title={t('profileDetail.noPostsTitle')}
                  description={t('profileDetail.noPostsDesc')}
                />
              )}
            </div>
          )}

          {activeTab === 'courses' && (
            <div className="space-y-6">
              {creatorContentLoading ? (
                <div className="py-12 flex justify-center">
                  <LoadingSpinner size="md" />
                </div>
              ) : (
                <>
                  {channels.length > 0 && (
                    <div className="space-y-3">
                      <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                        <Radio className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        {t('profileDetail.channelsHeading', { count: channels.length })}
                      </h2>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {channels.map((ch) => (
                          <Card key={ch.id} className="p-4 flex flex-col justify-between">
                            <div className="space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <h3 dir="auto" className="font-bold text-foreground text-base">{ch.name}</h3>
                                <Badge variant="secondary" className="text-[10px]">
                                  {t('profileDetail.subscribersCount', { count: ch.subscriber_count })}
                                </Badge>
                              </div>
                              {ch.description && (
                                <p dir="auto" className="text-xs text-foreground-secondary line-clamp-2 leading-relaxed">
                                  {ch.description}
                                </p>
                              )}
                            </div>
                            <div className="mt-4 pt-3 border-t border-surface-border flex items-center justify-between">
                              <span className="text-[11px] font-mono text-muted-foreground" dir="ltr">/{ch.slug}</span>
                              <Link href={`/creator?channel=${ch.slug}`}>
                                <Button size="sm" variant="ghost" className="text-xs">
                                  {t('profileDetail.openStudio')} <span aria-hidden="true" className="inline-block rtl:rotate-180">&rarr;</span>
                                </Button>
                              </Link>
                            </div>
                          </Card>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-3">
                    <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-primary" />
                      {t('profileDetail.curriculaHeading', { count: courses.length })}
                    </h2>
                    {courses.length > 0 ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {courses.map((course) => (
                          <Card key={course.id} className="p-4 flex flex-col justify-between hover:border-primary/40 transition-all">
                            <div className="space-y-2">
                              <div className="flex items-center justify-between">
                                <Badge variant="secondary" className="text-[10px]">
                                  {course.level}
                                </Badge>
                                <span className="text-[11px] font-mono font-semibold text-emerald-700 dark:text-emerald-400" dir="ltr">
                                  {course.tier === 'FREE'
                                    ? t('profileDetail.freeLabel')
                                    : formatMonetaryAmount(course.price_cents || 0, 'USD', language)}
                                </span>
                              </div>
                              <Link href={`/courses/${course.id}`}>
                                <h3 dir="auto" className="font-bold text-foreground text-base hover:text-primary transition-colors">
                                  {course.title}
                                </h3>
                              </Link>
                              {course.summary && (
                                <p dir="auto" className="text-xs text-foreground-secondary line-clamp-2 leading-relaxed">
                                  {course.summary}
                                </p>
                              )}
                            </div>
                            <div className="mt-4 pt-3 border-t border-surface-border flex items-center justify-between text-xs text-muted-foreground">
                              <span>{t('profileDetail.enrolledCount', { count: course.enrolled_count ?? 0 })}</span>
                              <Link href={`/courses/${course.id}`}>
                                <Button size="sm" variant="ghost" className="text-xs">
                                  {t('profileDetail.viewSyllabus')} <span aria-hidden="true" className="inline-block rtl:rotate-180">&rarr;</span>
                                </Button>
                              </Link>
                            </div>
                          </Card>
                        ))}
                      </div>
                    ) : channels.length === 0 ? (
                      <EmptyState
                        title={t('profileDetail.noContentTitle')}
                        description={t('profileDetail.noContentDesc')}
                      />
                    ) : null}
                  </div>
                </>
              )}
            </div>
          )}

          {activeTab === 'about' && (
            <Card className="space-y-6 p-6">
              <div>
                <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                  {t('profileDetail.biographyHeading')}
                </h2>
                <p dir="auto" className="text-xs sm:text-sm text-foreground-secondary leading-relaxed whitespace-pre-wrap">
                  {profile.bio || t('profileDetail.noBio')}
                </p>
              </div>

              {profile.skills && profile.skills.length > 0 && (
                <div>
                  <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                    {t('profileDetail.skillsHeading')}
                  </h2>
                  <div className="flex flex-wrap gap-2">
                    {profile.skills.map((skill) => (
                      <span
                        key={skill}
                        className="px-2.5 py-1 rounded-lg bg-surface-subtle text-xs font-mono text-foreground-secondary border border-surface-border"
                      >
                        #{skill}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </Card>
          )}

          {activeTab === 'followers' && (
            <div className="space-y-3">
              {networkLoading ? (
                <div className="py-12 flex justify-center">
                  <LoadingSpinner size="md" />
                </div>
              ) : followers.length > 0 ? (
                followers.map((f) => (
                  <Card key={f.id} className="p-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar src={f.avatar_url} name={f.display_name} size="md" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Link
                            href={`/profile/${f.username}`}
                            className="font-semibold text-foreground text-sm hover:text-primary transition-colors truncate"
                          >
                            {f.display_name}
                          </Link>
                          <Badge roleType={f.role} className="text-[9px] px-1.5 py-0" />
                        </div>
                        <p className="text-[11px] text-muted-foreground truncate">@{f.username}</p>
                      </div>
                    </div>
                    <Link href={`/profile/${f.username}`}>
                      <Button size="sm" variant="outline">
                        {t('profileDetail.viewScholar')}
                      </Button>
                    </Link>
                  </Card>
                ))
              ) : (
                <EmptyState
                  title={t('profileDetail.noFollowersTitle')}
                  description={t('profileDetail.noFollowersDesc')}
                />
              )}
            </div>
          )}

          {activeTab === 'following' && (
            <div className="space-y-3">
              {networkLoading ? (
                <div className="py-12 flex justify-center">
                  <LoadingSpinner size="md" />
                </div>
              ) : following.length > 0 ? (
                following.map((f) => (
                  <Card key={f.id} className="p-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar src={f.avatar_url} name={f.display_name} size="md" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Link
                            href={`/profile/${f.username}`}
                            className="font-semibold text-foreground text-sm hover:text-primary transition-colors truncate"
                          >
                            {f.display_name}
                          </Link>
                          <Badge roleType={f.role} className="text-[9px] px-1.5 py-0" />
                        </div>
                        <p className="text-[11px] text-muted-foreground truncate">@{f.username}</p>
                      </div>
                    </div>
                    <Link href={`/profile/${f.username}`}>
                      <Button size="sm" variant="outline">
                        {t('profileDetail.viewScholar')}
                      </Button>
                    </Link>
                  </Card>
                ))
              ) : (
                <EmptyState
                  title={t('profileDetail.noFollowingTitle')}
                  description={t('profileDetail.noFollowingDesc')}
                />
              )}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
