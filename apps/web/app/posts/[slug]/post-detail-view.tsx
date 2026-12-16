'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { Card, CardHeader, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar } from '@/components/ui/avatar';
import { CodeBlock } from '@/components/ui/code-block';
import { EmptyState, ErrorState, LoadingSpinner } from '@/components/ui/feedback';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/lib/auth/auth-context';
import { useI18n } from '@/lib/i18n';
import { apiClient, ApiError } from '@/lib/api-client';
import type { Post, Comment } from '@platform/types';
import {
  ArrowLeft,
  CheckCircle2,
  Sparkles,
  Bookmark,
  Share2,
  MessageSquare,
  Pin,
  Check,
  Trash2,
  CornerDownRight,
  Send,
  Eye,
  Calendar,
} from 'lucide-react';

interface PostDetailViewProps {
  slug: string;
}

export function PostDetailView({ slug }: PostDetailViewProps) {
  const router = useRouter();
  const toast = useToast();
  const { user } = useAuth();
  const { t, formatDate, translateError } = useI18n();
  const currentUserId = user?.id ?? null;
  const currentUserRole = user?.role ?? 'STUDENT';

  const [post, setPost] = useState<Post | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [error, setError] = useState<{ message: string; isNotFound: boolean } | null>(null);

  const [hasUpvoted, setHasUpvoted] = useState(false);
  const [hasEndorsed, setHasEndorsed] = useState(false);
  const [hasBookmarked, setHasBookmarked] = useState(false);
  const [upvoteCount, setUpvoteCount] = useState(0);

  const [newCommentText, setNewCommentText] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');

  const fetchPost = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient<Post>(`posts/${slug}`);
      if (res.data) {
        setPost(res.data);
        setUpvoteCount(res.data.upvote_count || 0);
        if (res.data.user_interactions) {
          setHasUpvoted(res.data.user_interactions.has_upvoted);
          setHasEndorsed(res.data.user_interactions.has_endorsed);
          setHasBookmarked(res.data.user_interactions.has_bookmarked);
        }
      } else {
        setError({ message: 'Knowledge post not found.', isNotFound: true });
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
  }, [slug, t, translateError]);

  useEffect(() => {
    void fetchPost();
  }, [fetchPost]);

  const fetchComments = useCallback(async (postId: string) => {
    setCommentsLoading(true);
    try {
      const res = await apiClient<Comment[]>(`posts/${postId}/comments`);
      if (res.data && Array.isArray(res.data)) {
        setComments(res.data);
      }
    } catch {
      setComments([]);
    } finally {
      setCommentsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (post?.id) {
      void fetchComments(post.id);
    }
  }, [post?.id, fetchComments]);

  const handleToggleInteraction = async (type: 'UPVOTE_INSIGHTFUL' | 'ENDORSE_ACCURACY') => {
    if (!post || !currentUserId) {
      toast.warning('Please sign in to endorse or vote on knowledge posts.');
      return;
    }

    if (type === 'ENDORSE_ACCURACY') {
      const isEligible =
        currentUserRole === 'EDUCATOR' ||
        currentUserRole === 'RESEARCHER' ||
        currentUserRole === 'ADMIN';

      if (!isEligible) {
        toast.info(
          'Academic accuracy endorsements require verified Educator or Researcher credentials.'
        );
        return;
      }
    }

    try {
      const res = await apiClient<{ isInteracted: boolean; type: string; currentCount: number }>(
        `posts/${post.id}/interactions`,
        {
          method: 'POST',
          body: JSON.stringify({ type }),
        }
      );

      if (res.data) {
        if (type === 'ENDORSE_ACCURACY') {
          setHasEndorsed(res.data.isInteracted);
        } else {
          setHasUpvoted(res.data.isInteracted);
        }
        setUpvoteCount((prev) => (res.data!.isInteracted ? prev + 1 : Math.max(0, prev - 1)));
      }
    } catch (err: unknown) {
      toast.error((err instanceof Error ? err.message : null) || 'Failed to toggle interaction.');
    }
  };

  const handleToggleBookmark = async () => {
    if (!post || !currentUserId) {
      toast.warning('Please sign in to save posts to your reading list.');
      return;
    }

    try {
      const res = await apiClient<{ isBookmarked: boolean }>(`posts/${post.id}/bookmarks`, {
        method: 'POST',
        body: JSON.stringify({}),
      });

      if (res.data) {
        setHasBookmarked(res.data.isBookmarked);
        toast.success(
          res.data.isBookmarked ? 'Post saved to reading list.' : 'Post removed from reading list.'
        );
      }
    } catch (err: unknown) {
      toast.error((err instanceof Error ? err.message : null) || 'Failed to save bookmark.');
    }
  };

  const handleShare = async () => {
    if (typeof window !== 'undefined') {
      try {
        await navigator.clipboard.writeText(window.location.href);
        toast.success(t('postDetail.copySuccess'));
      } catch {
        toast.error(t('postDetail.copyError'));
      }
    }
  };

  const handleAddComment = async (parentId?: string) => {
    if (!post || !currentUserId) {
      toast.warning('Please sign in to participate in academic discussions.');
      return;
    }

    const content = parentId ? replyText.trim() : newCommentText.trim();
    if (!content) return;

    setSubmittingComment(true);
    try {
      const res = await apiClient<Comment>(`posts/${post.id}/comments`, {
        method: 'POST',
        body: JSON.stringify({
          content,
          parent_comment_id: parentId || undefined,
        }),
      });

      if (res.data) {
        if (parentId) {
          setReplyingToId(null);
          setReplyText('');
        } else {
          setNewCommentText('');
        }
        await fetchComments(post.id);
      }
    } catch (err: unknown) {
      toast.error((err instanceof Error ? err.message : null) || 'Failed to submit comment.');
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleTogglePin = async (commentId: string) => {
    try {
      await apiClient(`comments/${commentId}/pin`, { method: 'POST' });
      if (post) await fetchComments(post.id);
    } catch (err: unknown) {
      toast.error((err instanceof Error ? err.message : null) || 'Failed to pin comment.');
    }
  };

  const handleToggleSolution = async (commentId: string) => {
    try {
      await apiClient(`comments/${commentId}/solution`, { method: 'POST' });
      if (post) await fetchComments(post.id);
    } catch (err: unknown) {
      toast.error((err instanceof Error ? err.message : null) || 'Failed to mark solution.');
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
      await apiClient(`comments/${commentId}`, { method: 'DELETE' });
      if (post) await fetchComments(post.id);
      toast.success('Comment deleted.');
    } catch (err: unknown) {
      toast.error((err instanceof Error ? err.message : null) || 'Failed to delete comment.');
    }
  };

  const isPostAuthor = currentUserId === post?.author_id;

  if (loading) {
    return (
      <AppShell>
        <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
          <LoadingSpinner size="lg" />
          <p className="text-xs text-muted-foreground font-mono">{t('postDetail.loadingPost')}</p>
        </div>
      </AppShell>
    );
  }

  if (error || !post) {
    return (
      <AppShell>
        <div className="max-w-xl mx-auto py-16 px-4">
          {error && !error.isNotFound ? (
            <ErrorState
              title={t('postDetail.errorTitle')}
              message={error.message}
              onRetry={fetchPost}
              retryLabel={t('common.retryRequest')}
            />
          ) : (
            <EmptyState
              title={t('postDetail.notFoundTitle')}
              description={t('postDetail.notFoundDesc')}
              actionLabel={t('postDetail.returnToFeed')}
              onAction={() => router.push('/explore')}
            />
          )}
        </div>
      </AppShell>
    );
  }

  const hasCodeFence = post.content.includes('```');
  const codeBlockRaw = hasCodeFence ? post.content.split('```')[1] || '' : '';
  const codeLang = codeBlockRaw.split('\n')[0]?.trim() || 'typescript';
  const codeBody = codeBlockRaw.replace(/^[a-zA-Z0-9_-]*\n/, '');

  return (
    <AppShell>
      <div className="max-w-4xl mx-auto space-y-6 pb-20">
        <div className="flex items-center justify-between">
          <Link
            href="/explore"
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
            <span>{t('postDetail.backToFeed')}</span>
          </Link>

          <Badge variant="default" className="text-[10px] uppercase">
            {post.type}
          </Badge>
        </div>

        <Card variant="elevated" className="overflow-hidden">
          <CardHeader className="space-y-4 pb-4">
            <h1 dir="auto" className="text-2xl sm:text-3xl font-extrabold text-foreground tracking-tight leading-snug">
              {post.title}
            </h1>

            {post.author && (
              <div className="flex items-center justify-between flex-wrap gap-3 pt-1">
                <Link
                  href={`/profile/${post.author.username}`}
                  className="flex items-center gap-3 group"
                >
                  <Avatar
                    src={post.author.avatar_url}
                    name={post.author.display_name}
                    size="md"
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-foreground text-sm group-hover:text-primary transition-colors">
                        {post.author.display_name}
                      </span>
                      <Badge
                        roleType={post.author.role}
                        isVerified={post.author.verification_status === 'VERIFIED'}
                        className="text-[9px] px-1.5 py-0"
                      />
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      @{post.author.username}{' '}
                      {post.author.headline ? `· ${post.author.headline}` : ''}
                    </p>
                  </div>
                </Link>

                <div className="flex items-center gap-4 text-xs text-muted-foreground">
                  <div className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>
                      {formatDate(post.created_at)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5" />
                    <span>{t('postDetail.readsCount', { count: post.view_count || 0 })}</span>
                  </div>
                </div>
              </div>
            )}
          </CardHeader>

          <CardContent className="space-y-6 pt-6">
            {post.summary && (
              <div dir="auto" className="p-4 rounded-xl bg-surface-subtle border border-surface-border text-xs sm:text-sm text-foreground-secondary leading-relaxed italic border-s-4 border-s-primary">
                {post.summary}
              </div>
            )}

            <div dir="auto" className="text-sm sm:text-base max-w-none leading-relaxed whitespace-pre-wrap font-sans text-foreground">
              {post.content}
            </div>

            {hasCodeFence && codeBody.trim() && (
              <CodeBlock code={codeBody} language={codeLang} />
            )}

            {post.tags && post.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-4 border-t border-surface-border">
                {post.tags.map((tag) => (
                  <span
                    key={tag}
                    className="text-[10px] font-mono px-2.5 py-1 rounded bg-surface-subtle text-foreground-secondary border border-surface-border"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </CardContent>

          <CardFooter className="flex items-center justify-between flex-wrap gap-4 pt-4 bg-surface-elevated">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => handleToggleInteraction('ENDORSE_ACCURACY')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all border ${
                  hasEndorsed
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/80 dark:text-emerald-300 dark:border-emerald-500/50'
                    : 'bg-surface-card text-foreground-secondary border-surface-border hover:border-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300'
                }`}
                title={t('postDetail.endorsementTooltip')}
              >
                <CheckCircle2
                  className={`w-4 h-4 ${
                    hasEndorsed
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-muted-foreground'
                  }`}
                />
                <span>{t('postDetail.peerAccuracyEndorsement')}</span>
              </button>

              <button
                type="button"
                onClick={() => handleToggleInteraction('UPVOTE_INSIGHTFUL')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all border ${
                  hasUpvoted
                    ? 'bg-blue-50 text-brand-700 border-blue-300 dark:bg-indigo-950/80 dark:text-indigo-300 dark:border-indigo-500/50'
                    : 'bg-surface-card text-foreground-secondary border-surface-border hover:border-primary hover:text-primary'
                }`}
                title={t('postDetail.insightfulCount', { count: upvoteCount })}
              >
                <Sparkles
                  className={`w-4 h-4 ${hasUpvoted ? 'text-primary' : 'text-muted-foreground'}`}
                />
                <span>{t('postDetail.insightfulCount', { count: upvoteCount })}</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleBookmark}
                className={`p-2 rounded-xl border text-xs transition-colors ${
                  hasBookmarked
                    ? 'bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-500/40'
                    : 'bg-surface-card text-muted-foreground border-surface-border hover:text-foreground'
                }`}
                title={t('postDetail.bookmarkAria')}
                aria-label={t('postDetail.bookmarkAria')}
              >
                <Bookmark className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={handleShare}
                className="p-2 rounded-xl bg-surface-card text-muted-foreground border border-surface-border hover:text-foreground transition-colors"
                title={t('postDetail.shareAria')}
                aria-label={t('postDetail.shareAria')}
              >
                <Share2 className="w-4 h-4" />
              </button>
            </div>
          </CardFooter>
        </Card>

        <div id="discussion" className="space-y-4 pt-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-primary" />
              {t('postDetail.discussionsHeading', { count: comments.length })}
            </h2>
          </div>

          <Card className="p-4 space-y-3">
            <textarea
              aria-label={t('postDetail.commentAria')}
              dir="auto"
              value={newCommentText}
              onChange={(e) => setNewCommentText(e.target.value)}
              placeholder={t('postDetail.commentPlaceholder')}
              rows={3}
              maxLength={5000}
              className="w-full rounded-xl bg-surface-card border border-surface-border p-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary transition-colors"
            />
            <div className="flex justify-end">
              <Button
                size="sm"
                variant="primary"
                leftIcon={<Send className="w-3.5 h-3.5 rtl:rotate-180" />}
                onClick={() => handleAddComment()}
                isLoading={submittingComment && !replyingToId}
                disabled={!newCommentText.trim()}
              >
                {t('postDetail.postCommentBtn')}
              </Button>
            </div>
          </Card>

          <div className="space-y-3">
            {commentsLoading ? (
              <div className="py-8 flex justify-center">
                <LoadingSpinner size="md" />
              </div>
            ) : comments.length > 0 ? (
              comments.map((rootComment) => (
                <CommentItemCard
                  key={rootComment.id}
                  comment={rootComment}
                  isPostAuthor={isPostAuthor}
                  currentUserId={currentUserId}
                  replyingToId={replyingToId}
                  replyText={replyText}
                  setReplyingToId={setReplyingToId}
                  setReplyText={setReplyText}
                  onAddReply={(parentId) => handleAddComment(parentId)}
                  onTogglePin={(id) => handleTogglePin(id)}
                  onToggleSolution={(id) => handleToggleSolution(id)}
                  onDeleteComment={(id) => handleDeleteComment(id)}
                  submitting={submittingComment}
                />
              ))
            ) : (
              <EmptyState
                title={t('postDetail.noCommentsTitle')}
                description={t('postDetail.noCommentsDesc')}
              />
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}

interface CommentItemCardProps {
  comment: Comment;
  isPostAuthor: boolean;
  currentUserId: string | null;
  replyingToId: string | null;
  replyText: string;
  setReplyingToId: (id: string | null) => void;
  setReplyText: (text: string) => void;
  onAddReply: (parentId: string) => void;
  onTogglePin: (id: string) => void;
  onToggleSolution: (id: string) => void;
  onDeleteComment: (id: string) => void;
  submitting: boolean;
}

function CommentItemCard({
  comment,
  isPostAuthor,
  currentUserId,
  replyingToId,
  replyText,
  setReplyingToId,
  setReplyText,
  onAddReply,
  onTogglePin,
  onToggleSolution,
  onDeleteComment,
  submitting,
}: CommentItemCardProps) {
  const { t, formatDate } = useI18n();
  const isAuthor = currentUserId === comment.author_id;
  const isReplying = replyingToId === comment.id;

  return (
    <Card
      className={`p-4 space-y-3 transition-colors ${
        comment.is_solution
          ? 'border-emerald-300 bg-emerald-50/40 dark:border-emerald-500/50 dark:bg-emerald-950/20'
          : comment.is_pinned
          ? 'border-blue-300 bg-blue-50/40 dark:border-indigo-500/40 dark:bg-indigo-950/20'
          : ''
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {comment.author && (
            <Link
              href={`/profile/${comment.author.username}`}
              className="flex items-center gap-2 group"
            >
              <Avatar
                src={comment.author.avatar_url}
                name={comment.author.display_name}
                size="sm"
              />
              <span className="font-semibold text-foreground text-xs group-hover:text-primary transition-colors">
                {comment.author.display_name}
              </span>
              <Badge
                roleType={comment.author.role}
                isVerified={comment.author.verification_status === 'VERIFIED'}
                className="text-[9px] px-1.5 py-0"
              />
            </Link>
          )}

          <span className="text-[10px] text-muted-foreground font-mono">
            {formatDate(comment.created_at)}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {comment.is_solution && (
            <Badge variant="success" className="text-[10px]">
              <Check className="w-3 h-3" /> {t('postDetail.acceptedSolution')}
            </Badge>
          )}

          {comment.is_pinned && (
            <Badge variant="default" className="text-[10px]">
              <Pin className="w-3 h-3" /> {t('postDetail.pinned')}
            </Badge>
          )}
        </div>
      </div>

      <p dir="auto" className="text-xs text-foreground-secondary leading-relaxed whitespace-pre-wrap ps-1">
        {comment.content}
      </p>

      <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-2 border-t border-surface-border">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              if (isReplying) {
                setReplyingToId(null);
                setReplyText('');
              } else {
                setReplyingToId(comment.id);
                setReplyText('');
              }
            }}
            className="flex items-center gap-1 hover:text-foreground transition-colors"
          >
            <CornerDownRight className="w-3.5 h-3.5 rtl:-scale-x-100" />
            <span>{isReplying ? t('common.cancel') : t('postDetail.reply')}</span>
          </button>

          {isPostAuthor && (
            <>
              <button
                type="button"
                onClick={() => onTogglePin(comment.id)}
                className={`flex items-center gap-1 transition-colors ${
                  comment.is_pinned ? 'text-primary font-semibold' : 'hover:text-foreground'
                }`}
              >
                <Pin className="w-3 h-3" />
                <span>{comment.is_pinned ? t('postDetail.unpin') : t('postDetail.pin')}</span>
              </button>

              <button
                type="button"
                onClick={() => onToggleSolution(comment.id)}
                className={`flex items-center gap-1 transition-colors ${
                  comment.is_solution
                    ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                    : 'hover:text-foreground'
                }`}
              >
                <Check className="w-3 h-3" />
                <span>{comment.is_solution ? t('postDetail.unmarkSolution') : t('postDetail.acceptSolution')}</span>
              </button>
            </>
          )}
        </div>

        {(isAuthor || isPostAuthor) && (
          <button
            type="button"
            onClick={() => onDeleteComment(comment.id)}
            className="text-muted-foreground hover:text-rose-600 transition-colors p-1"
            title={t('postDetail.deleteCommentAria')}
            aria-label={t('postDetail.deleteCommentAria')}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {isReplying && (
        <div className="pt-2 ps-4 border-s-2 border-primary/50 space-y-2">
          <textarea
            aria-label={t('postDetail.replyPlaceholder', { name: comment.author?.display_name || '' })}
            dir="auto"
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            placeholder={t('postDetail.replyPlaceholder', { name: comment.author?.display_name || '' })}
            rows={2}
            className="w-full rounded-xl bg-surface-card border border-surface-border p-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
          />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="outline" onClick={() => setReplyingToId(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={() => onAddReply(comment.id)}
              isLoading={submitting}
              disabled={!replyText.trim()}
            >
              {t('postDetail.postReplyBtn')}
            </Button>
          </div>
        </div>
      )}

      {comment.replies && comment.replies.length > 0 && (
        <div className="ps-4 sm:ps-6 pt-2 border-s border-surface-border space-y-2.5">
          {comment.replies.map((reply) => (
            <div
              key={reply.id}
              className="p-3 rounded-xl bg-surface-elevated border border-surface-border space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                {reply.author && (
                  <Link
                    href={`/profile/${reply.author.username}`}
                    className="flex items-center gap-2 group"
                  >
                    <Avatar
                      src={reply.author.avatar_url}
                      name={reply.author.display_name}
                      size="xs"
                    />
                    <span className="font-semibold text-foreground text-xs group-hover:text-primary transition-colors">
                      {reply.author.display_name}
                    </span>
                    <Badge
                      roleType={reply.author.role}
                      isVerified={reply.author.verification_status === 'VERIFIED'}
                      className="text-[8px] px-1 py-0"
                    />
                  </Link>
                )}
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-muted-foreground font-mono">
                    {formatDate(reply.created_at)}
                  </span>
                  {(currentUserId === reply.author_id || isPostAuthor) && (
                    <button
                      type="button"
                      onClick={() => onDeleteComment(reply.id)}
                      className="text-muted-foreground hover:text-rose-600 p-0.5"
                      aria-label={t('postDetail.deleteReplyAria')}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
              <p dir="auto" className="text-xs text-foreground-secondary leading-relaxed ps-1">
                {reply.content}
              </p>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
