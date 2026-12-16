'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { Card, CardHeader, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar } from '@/components/ui/avatar';
import { EmptyState, ErrorState, LoadingSpinner } from '@/components/ui/feedback';
import { useToast } from '@/components/ui/toast';
import { useI18n } from '@/lib/i18n';
import { apiClient, ApiError } from '@/lib/api-client';
import type { Bookmark } from '@platform/types';
import {
  Bookmark as BookmarkIcon,
  Trash2,
  CheckCircle2,
  MessageSquare,
} from 'lucide-react';

export default function BookmarksPage() {
  const router = useRouter();
  const toast = useToast();
  const { t, translateError } = useI18n();
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchBookmarks = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiClient<{ data?: Bookmark[] } | Bookmark[]>('bookmarks?limit=50');
      if (res.data) {
        const bms = !Array.isArray(res.data) && 'data' in res.data ? res.data.data : res.data;
        if (Array.isArray(bms)) {
          setBookmarks(bms);
          return;
        }
      }
      setBookmarks([]);
    } catch (err) {
      setBookmarks([]);
      setErrorMsg(
        err instanceof ApiError
          ? translateError(err.code, err.message)
          : err instanceof Error
          ? err.message
          : t('bookmarks.loadError')
      );
    } finally {
      setLoading(false);
    }
  }, [t, translateError]);

  useEffect(() => {
    void fetchBookmarks();
  }, [fetchBookmarks]);

  const handleRemoveBookmark = async (postId: string) => {
    try {
      await apiClient(`posts/${postId}/bookmarks`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setBookmarks((prev) => prev.filter((b) => b.post_id !== postId));
      toast.success(t('bookmarks.removeSuccess'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('bookmarks.removeError'));
    }
  };

  return (
    <AppShell>
      <div className="max-w-4xl mx-auto space-y-6 pb-16">
        <div className="pb-3 border-b border-surface-border">
          <h1 className="text-2xl font-bold text-foreground tracking-tight flex items-center gap-2">
            <BookmarkIcon className="w-6 h-6 text-primary" /> {t('bookmarks.title')}
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            {t('bookmarks.subtitle')}
          </p>
        </div>

        <div className="space-y-4">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3">
              <LoadingSpinner size="lg" />
              <p className="text-xs text-muted-foreground font-mono">
                {t('bookmarks.loadingList')}
              </p>
            </div>
          ) : errorMsg ? (
            <ErrorState
              title={t('bookmarks.errorTitle')}
              message={errorMsg}
              onRetry={fetchBookmarks}
              retryLabel={t('common.retryRequest')}
            />
          ) : bookmarks.length > 0 ? (
            bookmarks.map((bm) => {
              const post = bm.post;
              if (!post) return null;

              return (
                <Card key={bm.id} className="hover:border-primary/40 transition-all">
                  <CardHeader className="pb-2 border-b-0">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      {post.author ? (
                        <Link
                          href={`/profile/${post.author.username}`}
                          className="flex items-center gap-2 group"
                        >
                          <Avatar
                            src={post.author.avatar_url}
                            name={post.author.display_name}
                            size="sm"
                          />
                          <span className="font-semibold text-foreground text-xs group-hover:text-primary transition-colors">
                            {post.author.display_name}
                          </span>
                          <Badge
                            roleType={post.author.role}
                            isVerified={post.author.verification_status === 'VERIFIED'}
                            className="text-[9px] px-1.5 py-0"
                          />
                        </Link>
                      ) : (
                        <span className="text-xs text-muted-foreground">{t('bookmarks.anonymousScholar')}</span>
                      )}

                      <div className="flex items-center gap-2">
                        <Badge variant="tier" className="text-[10px]">
                          {bm.collection_name || t('bookmarks.defaultCollection')}
                        </Badge>
                        <Badge variant="secondary" className="text-[10px] font-mono">
                          {post.type}
                        </Badge>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-2 pt-0">
                    <Link href={`/posts/${post.slug}`}>
                      <h2 dir="auto" className="text-base font-bold text-foreground hover:text-primary transition-colors">
                        {post.title}
                      </h2>
                    </Link>

                    {post.summary && (
                      <p dir="auto" className="text-xs text-foreground-secondary leading-relaxed line-clamp-2">
                        {post.summary}
                      </p>
                    )}

                    {bm.notes && (
                      <p dir="auto" className="text-[11px] text-amber-900 dark:text-amber-200 italic bg-amber-50 dark:bg-amber-950/30 p-2 rounded-lg border border-amber-200 dark:border-amber-500/20">
                        {t('bookmarks.notePrefix')} {bm.notes}
                      </p>
                    )}
                  </CardContent>

                  <CardFooter className="flex items-center justify-between text-xs text-muted-foreground pt-3">
                    <div className="flex items-center gap-4">
                      <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {t('bookmarks.endorsementsCount', { count: post.upvote_count || 0 })}
                      </span>
                      <span className="flex items-center gap-1">
                        <MessageSquare className="w-3.5 h-3.5" />
                        {t('bookmarks.discussionsCount', { count: post.comment_count || 0 })}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleRemoveBookmark(post.id)}
                        className="p-1.5 rounded-lg text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                        title={t('bookmarks.removeTitle')}
                        aria-label={t('bookmarks.removeAria')}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>

                      <Link href={`/posts/${post.slug}`}>
                        <Button size="sm" variant="ghost" className="text-xs">
                          {t('bookmarks.readNow')} <span aria-hidden="true" className="inline-block rtl:rotate-180">&rarr;</span>
                        </Button>
                      </Link>
                    </div>
                  </CardFooter>
                </Card>
              );
            })
          ) : (
            <EmptyState
              title={t('bookmarks.emptyTitle')}
              description={t('bookmarks.emptyDesc')}
              actionLabel={t('bookmarks.discoverBtn')}
              onAction={() => router.push('/explore')}
            />
          )}
        </div>
      </div>
    </AppShell>
  );
}
