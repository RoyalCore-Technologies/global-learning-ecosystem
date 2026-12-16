'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar } from '@/components/ui/avatar';
import { AvatarStack } from '@/components/ui/avatar-stack';
import { Dialog } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ReportModal } from '@/components/moderation/report-modal';
import { Skeleton, EmptyState, ErrorState } from '@/components/ui/feedback';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/lib/auth/auth-context';
import { useI18n } from '@/lib/i18n';
import { apiClient, ApiError } from '@/lib/api-client';
import type { Community, CommunityMember, Post, CommunityRole } from '@platform/types';
import {
  Users,
  Lock,
  PlusCircle,
  MessageSquare,
  ShieldCheck,
  UserCheck,
  UserMinus,
  Flag,
  ArrowLeft,
} from 'lucide-react';

export default function CommunityDetailPage() {
  const params = useParams();
  const router = useRouter();
  const toast = useToast();
  const { user } = useAuth();
  const { t, formatDate, translateError } = useI18n();
  const slug = params?.slug as string;

  const [community, setCommunity] = useState<
    (Community & { user_membership?: { role: CommunityRole; joined_at: string } | null }) | null
  >(null);
  const [members, setMembers] = useState<CommunityMember[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'DISCUSSIONS' | 'ROSTER' | 'ABOUT'>('DISCUSSIONS');
  const [isJoiningLeaving, setIsJoiningLeaving] = useState(false);

  const [isNewPostOpen, setIsNewPostOpen] = useState(false);
  const [postTitle, setPostTitle] = useState('');
  const [postContent, setPostContent] = useState('');
  const [isSubmittingPost, setIsSubmittingPost] = useState(false);
  const [postError, setPostError] = useState<string | null>(null);

  const [isReportOpen, setIsReportOpen] = useState(false);
  const [memberToRemove, setMemberToRemove] = useState<CommunityMember | null>(null);
  const [removingMember, setRemovingMember] = useState(false);

  const fetchCommunityData = useCallback(async () => {
    if (!slug) return;
    setIsLoading(true);
    setError(null);

    try {
      const res = await apiClient<
        Community & { user_membership?: { role: CommunityRole; joined_at: string } | null }
      >(`communities/${slug}`);

      if (res.success && res.data) {
        setCommunity(res.data);

        const [postsRes, membersRes] = await Promise.all([
          apiClient<Post[]>(`posts?community_id=${res.data.id}&limit=20`),
          apiClient<CommunityMember[]>(`communities/${res.data.id}/members`),
        ]);

        if (postsRes.success && Array.isArray(postsRes.data)) {
          setPosts(postsRes.data);
        }
        if (membersRes.success && Array.isArray(membersRes.data)) {
          setMembers(membersRes.data);
        }
      }
    } catch (err) {
      const apiErr = err as ApiError;
      setError(
        err instanceof ApiError
          ? translateError(err.code, err.message)
          : apiErr.message || t('communities.errorAccessDesc')
      );
    } finally {
      setIsLoading(false);
    }
  }, [slug, t, translateError]);

  useEffect(() => {
    void fetchCommunityData();
  }, [fetchCommunityData]);

  const handleJoin = async () => {
    if (!user) {
      router.push(`/auth/login?next=/communities/${slug}`);
      return;
    }
    if (!community) return;

    setIsJoiningLeaving(true);
    try {
      const res = await apiClient<CommunityMember>(`communities/${community.id}/join`, {
        method: 'POST',
      });
      if (res.success) {
        toast.success(`Joined ${community.name}`);
        await fetchCommunityData();
      }
    } catch (err) {
      const apiErr = err as ApiError;
      toast.error(apiErr.message || 'Failed to join circle.');
    } finally {
      setIsJoiningLeaving(false);
    }
  };

  const handleLeave = async () => {
    if (!user || !community) return;

    setIsJoiningLeaving(true);
    try {
      const res = await apiClient(`communities/${community.id}/leave`, {
        method: 'POST',
      });
      if (res.success) {
        toast.info(`Left ${community.name}`);
        await fetchCommunityData();
      }
    } catch (err) {
      const apiErr = err as ApiError;
      toast.error(apiErr.message || 'Failed to leave circle.');
    } finally {
      setIsJoiningLeaving(false);
    }
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !community) return;

    setIsSubmittingPost(true);
    setPostError(null);

    try {
      const res = await apiClient<Post>('posts', {
        method: 'POST',
        body: JSON.stringify({
          title: postTitle.trim(),
          content: postContent.trim(),
          community_id: community.id,
          type: 'QUESTION',
        }),
      });

      if (res.success && res.data) {
        const createdPost = res.data;
        setIsNewPostOpen(false);
        setPostTitle('');
        setPostContent('');
        setPosts((prev) => [createdPost, ...prev]);
        toast.success('Discussion inquiry published.');
      }
    } catch (err) {
      const apiErr = err as ApiError;
      setPostError(apiErr.message || 'Failed to publish post to community.');
    } finally {
      setIsSubmittingPost(false);
    }
  };

  const handlePromoteRole = async (targetUserId: string, newRole: CommunityRole) => {
    if (!community) return;
    try {
      const res = await apiClient<CommunityMember>(
        `communities/${community.id}/members/${targetUserId}/role`,
        {
          method: 'PATCH',
          body: JSON.stringify({ role: newRole }),
        }
      );
      if (res.success) {
        setMembers((prev) =>
          prev.map((m) => (m.user_id === targetUserId ? { ...m, role: newRole } : m))
        );
        toast.success(`Member role updated to ${newRole}.`);
      }
    } catch (err) {
      const apiErr = err as ApiError;
      toast.error(apiErr.message || 'Failed to update member role.');
    }
  };

  const confirmRemoveMember = async () => {
    if (!community || !memberToRemove) return;
    setRemovingMember(true);
    try {
      const res = await apiClient(
        `communities/${community.id}/members/${memberToRemove.user_id}`,
        { method: 'DELETE' }
      );
      if (res.success) {
        setMembers((prev) => prev.filter((m) => m.user_id !== memberToRemove.user_id));
        toast.success('Member removed from circle.');
        setMemberToRemove(null);
      }
    } catch (err) {
      const apiErr = err as ApiError;
      toast.error(apiErr.message || 'Failed to remove member.');
    } finally {
      setRemovingMember(false);
    }
  };

  if (isLoading) {
    return (
      <AppShell>
        <div className="max-w-5xl mx-auto space-y-6">
          <Skeleton className="w-full h-36 rounded-2xl" />
          <div className="space-y-4">
            <Skeleton className="w-1/3 h-8" />
            <Skeleton className="w-1/2 h-4" />
          </div>
        </div>
      </AppShell>
    );
  }

  if (error || !community) {
    return (
      <AppShell>
        <div className="max-w-2xl mx-auto py-12">
          <ErrorState
            title={t('communities.errorAccessTitle')}
            message={error || t('communities.errorAccessDesc')}
            onRetry={() => router.push('/communities')}
            retryLabel={t('common.retryRequest')}
          />
        </div>
      </AppShell>
    );
  }

  const isMember = !!community.user_membership;
  const userRole = community.user_membership?.role;
  const isLeadOrCreator =
    userRole === 'LEAD' || community.creator_id === user?.id || user?.role === 'ADMIN';

  return (
    <AppShell>
      <div className="max-w-5xl mx-auto space-y-6 pb-16">
        <Link
          href="/communities"
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" /> {t('communities.backToCircles')}
        </Link>

        <div className="relative rounded-2xl overflow-hidden border border-surface-border bg-surface-card shadow-sm">
          <div className="h-28 bg-gradient-to-r from-cyan-100 via-blue-50 to-indigo-100 dark:from-cyan-950/40 dark:via-surface-subtle dark:to-purple-950/30 border-b border-surface-border" />

          <div className="p-6 pt-0 relative flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-10">
            <div className="flex items-end gap-4">
              <div className="w-20 h-20 rounded-2xl bg-surface-card border-2 border-surface-border flex items-center justify-center shadow-md shrink-0">
                {community.is_private ? (
                  <Lock className="w-9 h-9 text-amber-600 dark:text-amber-400" />
                ) : (
                  <Users className="w-9 h-9 text-brand-cyan-600 dark:text-brand-cyan-400" />
                )}
              </div>
              <div className="space-y-1 pt-10 sm:pt-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 dir="auto" className="text-xl sm:text-2xl font-bold text-foreground tracking-tight">
                    {community.name}
                  </h1>
                  {community.is_private ? (
                    <Badge variant="warning" className="text-[10px]">
                      {t('communities.privateCircle')}
                    </Badge>
                  ) : (
                    <Badge variant="secondary" className="text-[10px]">
                      {t('communities.publicCircle')}
                    </Badge>
                  )}
                  {isMember && (
                    <Badge variant="success" className="text-[10px]">
                      {userRole === 'LEAD'
                        ? t('communities.roleLead')
                        : userRole === 'MODERATOR'
                        ? t('communities.roleModerator')
                        : t('communities.roleJoined')}
                    </Badge>
                  )}
                </div>
                <div className="flex items-center gap-3 text-xs text-muted-foreground flex-wrap">
                  {members.length > 0 && (
                    <AvatarStack
                      avatars={members.map((m) => ({
                        name: m.profile?.display_name || 'Member',
                        src: m.profile?.avatar_url,
                        id: m.id,
                      }))}
                      max={4}
                      size="xs"
                      totalCount={community.member_count}
                    />
                  )}
                  <span>
                    {t('communities.membersCount', { count: community.member_count })}
                  </span>
                  <span>&bull;</span>
                  <span>{t('communities.createdAtLabel', { date: formatDate(community.created_at) })}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 self-start sm:self-end">
              {isMember ? (
                <>
                  <Button
                    size="sm"
                    variant="primary"
                    leftIcon={<PlusCircle className="w-3.5 h-3.5" />}
                    onClick={() => setIsNewPostOpen(true)}
                  >
                    {t('communities.startDiscussion')}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    leftIcon={<UserMinus className="w-3.5 h-3.5" />}
                    isLoading={isJoiningLeaving}
                    onClick={handleLeave}
                  >
                    {t('communities.leaveCircle')}
                  </Button>
                </>
              ) : (
                <Button
                  size="sm"
                  variant="primary"
                  leftIcon={<UserCheck className="w-3.5 h-3.5" />}
                  isLoading={isJoiningLeaving}
                  onClick={handleJoin}
                >
                  {t('communities.joinBtn')}
                </Button>
              )}

              <Button
                size="sm"
                variant="ghost"
                aria-label={t('communities.reportCommunityAria')}
                onClick={() => setIsReportOpen(true)}
              >
                <Flag className="w-3.5 h-3.5 text-muted-foreground hover:text-rose-600" />
              </Button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-b border-surface-border pb-2">
          {(
            [
              { id: 'DISCUSSIONS', label: t('communities.tabDiscussions', { count: posts.length }) },
              { id: 'ROSTER', label: t('communities.tabRoster', { count: members.length }) },
              { id: 'ABOUT', label: t('communities.tabCharter') },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`text-xs px-3 py-1.5 rounded-lg font-medium transition-colors ${
                activeTab === tab.id
                  ? 'bg-primary text-primary-foreground font-semibold'
                  : 'text-foreground-secondary hover:text-foreground hover:bg-surface-subtle'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === 'DISCUSSIONS' && (
          <div className="space-y-4">
            {posts.length === 0 ? (
              <EmptyState
                icon={MessageSquare}
                title={t('communities.noDiscussionsTitle')}
                description={t('communities.noDiscussionsDesc')}
                actionLabel={isMember ? t('communities.postInquiryBtn') : undefined}
                onAction={isMember ? () => setIsNewPostOpen(true) : undefined}
              />
            ) : (
              <div className="space-y-3">
                {posts.map((post) => (
                  <Card key={post.id} className="hover:border-primary/40 transition-colors">
                    <CardHeader className="pb-2 border-b-0">
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <div className="flex items-center gap-2">
                          <Avatar
                            src={post.author?.avatar_url || undefined}
                            name={post.author?.display_name || 'Author'}
                            size="sm"
                          />
                          <span className="font-semibold text-foreground">
                            {post.author?.display_name}
                          </span>
                          <span>&bull;</span>
                          <span>{formatDate(post.created_at)}</span>
                        </div>
                        <Badge variant="secondary" className="text-[10px]">
                          {post.type}
                        </Badge>
                      </div>
                      <Link href={`/posts/${post.slug}`}>
                        <CardTitle dir="auto" className="text-base text-foreground pt-2 hover:text-primary transition-colors">
                          {post.title}
                        </CardTitle>
                      </Link>
                    </CardHeader>
                    <CardContent dir="auto" className="text-xs text-foreground-secondary line-clamp-3 pt-0">
                      {post.summary || post.content}
                    </CardContent>
                    <CardFooter className="pt-3 text-[11px] text-muted-foreground flex items-center justify-between">
                      <div className="flex items-center gap-4">
                        <span>{t('communities.endorsementsCount', { count: post.upvote_count })}</span>
                        <span>{t('communities.repliesCount', { count: post.comment_count })}</span>
                      </div>
                      <Link href={`/posts/${post.slug}`}>
                        <Button size="sm" variant="ghost" className="text-xs text-primary">
                          {t('communities.joinDiscussion')}
                        </Button>
                      </Link>
                    </CardFooter>
                  </Card>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'ROSTER' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {members.map((m) => (
              <div
                key={m.id}
                className="p-3 bg-surface-card border border-surface-border rounded-xl flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar
                    src={m.profile?.avatar_url || undefined}
                    name={m.profile?.display_name || 'Member'}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-foreground truncate">
                      {m.profile?.display_name || 'Member'}
                    </div>
                    <div className="text-[10px] text-muted-foreground truncate">
                      {t('communities.joinedDate', { date: formatDate(m.joined_at) })}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <Badge
                    variant={
                      m.role === 'LEAD'
                        ? 'default'
                        : m.role === 'MODERATOR'
                        ? 'warning'
                        : 'secondary'
                    }
                    className="text-[10px]"
                  >
                    {m.role}
                  </Badge>

                  {isLeadOrCreator &&
                    m.user_id !== community.creator_id &&
                    m.user_id !== user?.id && (
                      <div className="flex items-center gap-1">
                        <select
                          aria-label="Change member role"
                          value={m.role}
                          onChange={(e) =>
                            handlePromoteRole(m.user_id, e.target.value as CommunityRole)
                          }
                          className="text-[10px] bg-surface-elevated border border-surface-border rounded px-1.5 py-0.5 text-foreground focus:outline-none"
                        >
                          <option value="MEMBER">Member</option>
                          <option value="MODERATOR">Mod</option>
                          <option value="LEAD">Lead</option>
                        </select>
                        <button
                          type="button"
                          aria-label={t('communities.removeMemberConfirm')}
                          onClick={() => setMemberToRemove(m)}
                          className="p-1 text-muted-foreground hover:text-rose-600 rounded transition-colors"
                        >
                          <UserMinus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                </div>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'ABOUT' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="md:col-span-2 space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm text-foreground">{t('communities.charterTitle')}</CardTitle>
                </CardHeader>
                <CardContent dir="auto" className="text-xs text-foreground-secondary leading-relaxed whitespace-pre-wrap">
                  {community.description || t('communities.noCharterDesc')}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-sm text-foreground">
                    {t('communities.conductTitle')}
                  </CardTitle>
                </CardHeader>
                <CardContent className="text-xs text-foreground-secondary space-y-2.5">
                  <div className="flex items-start gap-2">
                    <ShieldCheck className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
                    <span>
                      <strong className="text-foreground">Academic Rigor:</strong> Back assertions with citations, formal proofs, benchmarks, or reproducible code.
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <ShieldCheck className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
                    <span>
                      <strong className="text-foreground">Respectful Disagreement:</strong> Critique ideas vigorously while treating contributors with collegial dignity.
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <ShieldCheck className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
                    <span>
                      <strong className="text-foreground">No Engagement Farming:</strong> Low-effort promotion and unsolicited spam result in immediate removal.
                    </span>
                  </div>
                </CardContent>
              </Card>
            </div>

            <div>
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm text-foreground">{t('communities.metadataTitle')}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-xs text-foreground-secondary">
                  <div className="flex justify-between py-1 border-b border-surface-border">
                    <span className="text-muted-foreground">{t('communities.privacyStatus')}</span>
                    <span className="font-medium text-foreground">
                      {community.is_private ? t('communities.privacyPrivate') : t('communities.privacyPublic')}
                    </span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-surface-border">
                    <span className="text-muted-foreground">{t('communities.totalScholars')}</span>
                    <span className="font-medium text-foreground">{community.member_count}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-surface-border">
                    <span className="text-muted-foreground">{t('communities.circleFounder')}</span>
                    <span className="font-medium text-foreground">
                      {community.creator?.display_name || 'Founder'}
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-muted-foreground">{t('communities.createdOn')}</span>
                    <span className="font-medium text-foreground">
                      {formatDate(community.created_at)}
                    </span>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        )}

        <Dialog
          isOpen={isNewPostOpen}
          onClose={() => setIsNewPostOpen(false)}
          title={t('communities.newPostModalTitle', { name: community.name })}
          description={t('communities.newPostModalDesc')}
          maxWidth="md"
        >
          <form onSubmit={handleCreatePost} className="space-y-4 pt-2">
            {postError && (
              <div
                role="alert"
                className="p-3 bg-rose-50 border border-rose-200 text-rose-800 dark:bg-red-950/40 dark:border-red-500/30 dark:text-red-300 text-xs rounded-xl"
              >
                {postError}
              </div>
            )}

            <div>
              <label
                htmlFor="post-title"
                className="block text-xs font-semibold text-foreground-secondary mb-1"
              >
                {t('communities.topicTitleLabel')}
              </label>
              <input
                id="post-title"
                type="text"
                dir="auto"
                required
                minLength={3}
                maxLength={250}
                placeholder={t('communities.topicTitlePlaceholder')}
                value={postTitle}
                onChange={(e) => setPostTitle(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-surface-card border border-surface-border rounded-xl text-foreground focus:outline-none focus:border-primary"
              />
            </div>

            <div>
              <label
                htmlFor="post-content"
                className="block text-xs font-semibold text-foreground-secondary mb-1"
              >
                {t('communities.topicContentLabel')}
              </label>
              <textarea
                id="post-content"
                dir="auto"
                required
                rows={5}
                placeholder={t('communities.topicContentPlaceholder')}
                value={postContent}
                onChange={(e) => setPostContent(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-surface-card border border-surface-border rounded-xl text-foreground focus:outline-none focus:border-primary resize-none font-mono"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-4 border-t border-surface-border">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setIsNewPostOpen(false)}
              >
                {t('common.cancel')}
              </Button>
              <Button type="submit" variant="primary" size="sm" isLoading={isSubmittingPost}>
                {t('communities.publishInquiryBtn')}
              </Button>
            </div>
          </form>
        </Dialog>

        <ReportModal
          isOpen={isReportOpen}
          onClose={() => setIsReportOpen(false)}
          targetType="COMMUNITY"
          targetId={community.id}
          targetLabel={community.name}
        />

        <ConfirmDialog
          isOpen={Boolean(memberToRemove)}
          onClose={() => setMemberToRemove(null)}
          onConfirm={confirmRemoveMember}
          title={t('communities.removeMemberTitle')}
          description={t('communities.removeMemberDesc', {
            name: memberToRemove?.profile?.display_name || '',
            circle: community.name,
          })}
          confirmLabel={t('communities.removeMemberConfirm')}
          isLoading={removingMember}
        />
      </div>
    </AppShell>
  );
}
