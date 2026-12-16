'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/layout/app-shell';
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar } from '@/components/ui/avatar';
import { EmptyState, ErrorState, LoadingSpinner } from '@/components/ui/feedback';
import { CodeBlock } from '@/components/ui/code-block';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/lib/auth/auth-context';
import { useI18n } from '@/lib/i18n/context';
import { apiClient, ApiError } from '@/lib/api-client';
import type { Post, Community } from '@platform/types';
import {
  Compass,
  CheckCircle2,
  MessageSquare,
  Bookmark,
  Sparkles,
  Search,
  BookOpen,
  Code2,
  HelpCircle,
  FolderGit2,
  PlusCircle,
  Send,
  X,
  TrendingUp,
  ShieldCheck,
  Users,
} from 'lucide-react';

export default function ExploreFeedPage() {
  const { user } = useAuth();
  const { t, translateError } = useI18n();
  const toast = useToast();

  const [activeCategory, setActiveCategory] = useState('all');
  const [activeType, setActiveType] = useState<string>('ALL');
  const [activeSort, setActiveSort] = useState<'recent' | 'endorsed' | 'following'>('recent');
  const [searchQuery, setSearchQuery] = useState('');
  const [posts, setPosts] = useState<Post[]>([]);
  const [communities, setCommunities] = useState<Community[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedError, setFeedError] = useState<string | null>(null);

  const currentUserId = user?.id ?? null;
  const currentUserRole = user?.role ?? 'STUDENT';

  // New Post Composer State
  const [isComposing, setIsComposing] = useState(false);
  const [composeTitle, setComposeTitle] = useState('');
  const [composeContent, setComposeContent] = useState('');
  const [composeType, setComposeType] = useState<'ARTICLE' | 'TUTORIAL' | 'QUESTION' | 'SNIPPET' | 'PROJECT_SHOWCASE'>('ARTICLE');
  const [composeCategory, setComposeCategory] = useState('systems');
  const [isSubmittingPost, setIsSubmittingPost] = useState(false);

  const categories = [
    { id: 'all', label: 'All Knowledge' },
    { id: 'systems', label: 'Distributed Systems' },
    { id: 'ai', label: 'AI & Machine Learning' },
    { id: 'cs', label: 'Computer Science' },
    { id: 'math', label: 'Mathematics & Logic' },
    { id: 'research', label: 'Peer Review Preprints' },
  ];

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('compose') === '1') {
        setIsComposing(true);
      }
    }
  }, []);

  const fetchFeed = useCallback(async () => {
    setLoading(true);
    setFeedError(null);
    try {
      const typeParam = activeType !== 'ALL' ? `&type=${activeType}` : '';
      const tagParam = activeCategory !== 'all' ? `&tag=${activeCategory}` : '';
      const searchParam = searchQuery.trim()
        ? `&search=${encodeURIComponent(searchQuery.trim())}`
        : '';

      const res = await apiClient<{ data?: Post[] } | Post[]>(
        `posts?feed=${activeSort}${typeParam}${tagParam}${searchParam}&limit=25`
      );

      if (res.data && !Array.isArray(res.data) && Array.isArray(res.data.data)) {
        setPosts(res.data.data);
      } else if (Array.isArray(res.data)) {
        setPosts(res.data);
      } else {
        setPosts([]);
      }
    } catch (err) {
      setPosts([]);
      setFeedError(
        err instanceof Error ? err.message : 'Unable to load the Knowledge Feed right now.'
      );
    } finally {
      setLoading(false);
    }
  }, [activeSort, activeType, activeCategory, searchQuery]);

  useEffect(() => {
    void fetchFeed();
  }, [fetchFeed]);

  useEffect(() => {
    apiClient<Community[]>('communities?limit=4')
      .then((res) => {
        if (res.success && Array.isArray(res.data)) {
          setCommunities(res.data.slice(0, 4));
        }
      })
      .catch(() => {});
  }, []);

  const handleToggleInteraction = async (
    postId: string,
    type: 'UPVOTE_INSIGHTFUL' | 'ENDORSE_ACCURACY'
  ) => {
    if (!currentUserId) {
      toast.warning('Please sign in to endorse or upvote knowledge posts.');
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
      const res = await apiClient<{ isInteracted: boolean }>(`posts/${postId}/interactions`, {
        method: 'POST',
        body: JSON.stringify({ type }),
      });

      if (res.data) {
        setPosts((prev) =>
          prev.map((p) => {
            if (p.id !== postId) return p;
            const diff = res.data!.isInteracted ? 1 : -1;
            return {
              ...p,
              upvote_count: Math.max(0, (p.upvote_count || 0) + diff),
              user_interactions: {
                has_upvoted:
                  type === 'UPVOTE_INSIGHTFUL'
                    ? res.data!.isInteracted
                    : !!p.user_interactions?.has_upvoted,
                has_endorsed:
                  type === 'ENDORSE_ACCURACY'
                    ? res.data!.isInteracted
                    : !!p.user_interactions?.has_endorsed,
                has_bookmarked: !!p.user_interactions?.has_bookmarked,
              },
            };
          })
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to record interaction.');
    }
  };

  const handleToggleBookmark = async (postId: string) => {
    if (!currentUserId) {
      toast.warning('Please sign in to bookmark posts.');
      return;
    }

    try {
      const res = await apiClient<{ isBookmarked: boolean }>(`posts/${postId}/bookmarks`, {
        method: 'POST',
        body: JSON.stringify({}),
      });

      if (res.data) {
        setPosts((prev) =>
          prev.map((p) => {
            if (p.id !== postId) return p;
            return {
              ...p,
              user_interactions: {
                has_upvoted: !!p.user_interactions?.has_upvoted,
                has_endorsed: !!p.user_interactions?.has_endorsed,
                has_bookmarked: res.data!.isBookmarked,
              },
            };
          })
        );
        toast.success(res.data.isBookmarked ? 'Saved to reading list.' : 'Removed from reading list.');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to bookmark post.');
    }
  };

  const handlePublishPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!composeTitle.trim() || !composeContent.trim()) return;

    if (!currentUserId) {
      toast.warning('Please sign in to publish a knowledge insight.');
      return;
    }

    setIsSubmittingPost(true);
    try {
      const slug =
        composeTitle
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)+/g, '')
          .slice(0, 80) + `-${Date.now().toString(36)}`;

      const res = await apiClient<Post>('posts', {
        method: 'POST',
        body: JSON.stringify({
          title: composeTitle.trim(),
          slug,
          content: composeContent.trim(),
          type: composeType,
          tags: composeCategory ? [composeCategory] : undefined,
        }),
      });

      if (res.data) {
        setPosts((prev) => [res.data!, ...prev]);
        setComposeTitle('');
        setComposeContent('');
        setIsComposing(false);
        toast.success('Insight published to the Knowledge Feed!');
      }
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? translateError(err.code, err.message)
          : translateError(undefined, err instanceof Error ? err.message : undefined)
      );
    } finally {
      setIsSubmittingPost(false);
    }
  };

  const getPostTypeIcon = (type: string) => {
    switch (type) {
      case 'TUTORIAL':
        return <Code2 className="w-3.5 h-3.5 text-primary" />;
      case 'ARTICLE':
        return <BookOpen className="w-3.5 h-3.5 text-brand-cyan-600 dark:text-brand-cyan-400" />;
      case 'QUESTION':
        return <HelpCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />;
      default:
        return <FolderGit2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />;
    }
  };

  const rightAside = (
    <div className="space-y-6">
      <Card variant="elevated" className="p-5 space-y-3">
        <div className="flex items-center gap-2 text-primary font-semibold text-xs tracking-wide uppercase">
          <ShieldCheck className="w-4 h-4" />
          Academic Grounding Standard
        </div>
        <p className="text-xs text-foreground-secondary leading-relaxed">
          Learnova replaces engagement algorithms with{' '}
          <strong className="text-foreground">peer accuracy verification</strong>. Educators and
          researchers validate insights before they reach student curricula.
        </p>
        <div className="pt-2 border-t border-surface-border flex items-center justify-between text-[11px] text-muted-foreground">
          <span>Active Role:</span>
          <Badge
            roleType={currentUserRole as React.ComponentProps<typeof Badge>['roleType']}
            isVerified={currentUserRole !== 'STUDENT' && currentUserRole !== 'BEGINNER'}
          />
        </div>
      </Card>

      <Card variant="elevated" className="p-5 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-brand-cyan-600 dark:text-brand-cyan-400" />
            Filter by Research Topic
          </span>
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="text-[10px] font-semibold text-primary hover:underline"
            >
              Clear
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5 pt-1">
          {[
            { tag: 'distributed-systems', label: 'Distributed Systems' },
            { tag: 'formal-methods', label: 'Formal Verification' },
            { tag: 'optics', label: 'Computational Optics' },
            { tag: 'quantum', label: 'Quantum Mechanics' },
            { tag: 'compilers', label: 'Rust Compilers' },
            { tag: 'neural', label: 'Neural Architectures' },
          ].map((item) => (
            <button
              key={item.tag}
              type="button"
              onClick={() => setSearchQuery(item.tag)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-mono border transition-colors ${
                searchQuery === item.tag
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-surface-subtle hover:bg-surface-border/60 border-surface-border text-foreground-secondary hover:text-foreground'
              }`}
            >
              #{item.label}
            </button>
          ))}
        </div>
      </Card>

      <Card variant="elevated" className="p-5 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-primary" /> Academic Guilds
          </span>
          <Link href="/communities" className="text-[10px] font-semibold text-primary hover:underline">
            View All
          </Link>
        </div>
        <div className="space-y-2 pt-1">
          {communities.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Explore subject circles in the Communities directory.
            </p>
          ) : (
            communities.map((comm) => (
              <Link
                key={comm.id}
                href={`/communities/${comm.slug || comm.id}`}
                className="flex items-center justify-between p-2 rounded-xl hover:bg-surface-subtle transition-colors group"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-foreground truncate group-hover:text-primary transition-colors">
                    {comm.name}
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    {comm.member_count ?? 0} members
                  </p>
                </div>
                <span className="text-[10px] font-mono text-primary shrink-0">&rarr;</span>
              </Link>
            ))
          )}
        </div>
      </Card>
    </div>
  );

  return (
    <AppShell rightAside={rightAside}>
      <div className="space-y-6 max-w-4xl mx-auto pb-16">
        {/* Knowledge Feed Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-surface-border">
          <div>
            <h1 className="text-2xl font-bold text-foreground tracking-tight flex items-center gap-2">
              <Compass className="w-6 h-6 text-primary" /> {t('explore.title')}
            </h1>
            <p className="text-xs text-muted-foreground mt-1">
              {t('explore.subtitle')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(['ALL', 'TUTORIAL', 'ARTICLE', 'QUESTION'] as const).map((typeKey) => (
              <Button
                key={typeKey}
                size="sm"
                variant={activeType === typeKey ? 'primary' : 'outline'}
                onClick={() => setActiveType(typeKey)}
              >
                {typeKey === 'ALL'
                  ? 'All Types'
                  : typeKey === 'TUTORIAL'
                  ? 'Tutorials'
                  : typeKey === 'ARTICLE'
                  ? 'Articles'
                  : 'Questions'}
              </Button>
            ))}
          </div>
        </div>

        {/* Inline Post Composer */}
        {isComposing ? (
          <Card variant="elevated" className="border-primary/40 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-surface-border pb-3">
              <span className="text-sm font-semibold text-foreground flex items-center gap-2">
                <PlusCircle className="w-4 h-4 text-primary" /> Publish Knowledge Insight
              </span>
              <button
                type="button"
                onClick={() => setIsComposing(false)}
                aria-label="Close composer"
                className="text-muted-foreground hover:text-foreground p-1 rounded-lg hover:bg-surface-subtle transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handlePublishPost} className="space-y-4">
              <div>
                <label
                  htmlFor="compose-title"
                  className="block text-xs font-semibold text-foreground-secondary mb-1.5"
                >
                  Insight Title or Thesis
                </label>
                <input
                  id="compose-title"
                  type="text"
                  required
                  placeholder="e.g. Formal Proof of Safety in Raft Consensus under Network Partitions"
                  value={composeTitle}
                  onChange={(e) => setComposeTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-surface-card border border-surface-border text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="compose-type"
                    className="block text-xs font-semibold text-foreground-secondary mb-1.5"
                  >
                    Publication Type
                  </label>
                  <select
                    id="compose-type"
                    value={composeType}
                    onChange={(e) => setComposeType(e.target.value as typeof composeType)}
                    className="w-full px-3 py-2 rounded-xl bg-surface-card border border-surface-border text-xs text-foreground focus:outline-none focus:border-primary"
                  >
                    <option value="ARTICLE">Research Article</option>
                    <option value="TUTORIAL">Educational Tutorial</option>
                    <option value="QUESTION">Academic Inquiry / Question</option>
                    <option value="SNIPPET">Code Snippet</option>
                    <option value="PROJECT_SHOWCASE">Project Showcase</option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="compose-field"
                    className="block text-xs font-semibold text-foreground-secondary mb-1.5"
                  >
                    Academic Field
                  </label>
                  <select
                    id="compose-field"
                    value={composeCategory}
                    onChange={(e) => setComposeCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-surface-card border border-surface-border text-xs text-foreground focus:outline-none focus:border-primary"
                  >
                    <option value="systems">Distributed Systems</option>
                    <option value="ai">AI &amp; Machine Learning</option>
                    <option value="cs">Computer Science</option>
                    <option value="math">Mathematics &amp; Logic</option>
                    <option value="security">Information Security</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="compose-content"
                  className="block text-xs font-semibold text-foreground-secondary mb-1.5"
                >
                  Insight Content (Supports Markdown &amp; Code)
                </label>
                <textarea
                  id="compose-content"
                  required
                  rows={4}
                  placeholder="Explain the mathematical formulation, proof invariant, or architectural solution..."
                  value={composeContent}
                  onChange={(e) => setComposeContent(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-surface-card border border-surface-border text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all font-mono"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsComposing(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  variant="primary"
                  isLoading={isSubmittingPost}
                  rightIcon={<Send className="w-3.5 h-3.5" />}
                >
                  Publish to Peer Network
                </Button>
              </div>
            </form>
          </Card>
        ) : (
          <button
            type="button"
            onClick={() => setIsComposing(true)}
            className="w-full p-4 rounded-2xl border border-surface-border bg-surface-card hover:bg-surface-elevated hover:border-primary/40 transition-all flex items-center justify-between gap-4 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Avatar src={user?.avatarUrl} name={user?.displayName || 'Scholar'} size="sm" />
              <span className="text-xs text-muted-foreground truncate">
                Share a research insight, mathematical derivation, or peer inquiry...
              </span>
            </div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-subtle border border-surface-border text-xs font-semibold text-foreground shrink-0">
              <PlusCircle className="w-3.5 h-3.5 text-primary" />
              {t('explore.newInsightBtn')}
            </span>
          </button>
        )}

        {/* Feed Sorting & Discipline Navigation */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-1 p-1 bg-surface-subtle rounded-xl border border-surface-border text-xs">
              {(
                [
                  { id: 'recent', label: 'Chronological' },
                  { id: 'endorsed', label: 'Most Endorsed' },
                  { id: 'following', label: 'Following Scholars' },
                ] as const
              ).map((sortOpt) => (
                <button
                  key={sortOpt.id}
                  type="button"
                  onClick={() => setActiveSort(sortOpt.id)}
                  className={`px-3 py-1.5 rounded-lg font-medium transition-all ${
                    activeSort === sortOpt.id
                      ? 'bg-surface-card text-foreground font-semibold shadow-sm border border-surface-border'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {sortOpt.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-auto sm:min-w-[230px]">
              <Search className="w-3.5 h-3.5 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                aria-label={t('explore.searchPlaceholder')}
                placeholder={t('explore.searchPlaceholder')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-9 ps-8 pe-3 rounded-xl bg-surface-card border border-surface-border text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setActiveCategory(c.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-all ${
                  activeCategory === c.id
                    ? 'bg-primary text-primary-foreground font-semibold shadow-sm'
                    : 'bg-surface-card text-foreground-secondary hover:text-foreground hover:bg-surface-subtle border border-surface-border'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        {/* Feed Posts List */}
        <div className="space-y-4">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3">
              <LoadingSpinner size="lg" />
              <p className="text-xs text-muted-foreground font-mono">
                Fetching latest peer knowledge...
              </p>
            </div>
          ) : feedError ? (
            <ErrorState
              title="Unable to Load Knowledge Feed"
              message={feedError}
              onRetry={fetchFeed}
            />
          ) : posts.length > 0 ? (
            posts.map((post) => (
              <Card key={post.id} className="hover:border-primary/40 transition-all">
                <CardHeader className="pb-3 border-b-0">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    {post.author ? (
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
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold text-foreground text-sm group-hover:text-primary transition-colors">
                              {post.author.display_name}
                            </span>
                            {post.author.role && (
                              <Badge
                                roleType={
                                  post.author.role as React.ComponentProps<typeof Badge>['roleType']
                                }
                                isVerified={post.author.verification_status === 'VERIFIED'}
                              />
                            )}
                          </div>
                          <p className="text-[11px] text-muted-foreground">
                            {post.author.headline || `@${post.author.username}`}
                          </p>
                        </div>
                      </Link>
                    ) : (
                      <div className="flex items-center gap-2">
                        <Avatar name="Anonymous Scholar" size="sm" />
                        <span className="text-xs text-muted-foreground">Anonymous Scholar</span>
                      </div>
                    )}

                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-surface-subtle text-foreground-secondary border border-surface-border flex items-center gap-1">
                      {getPostTypeIcon(post.type)} {post.type}
                    </span>
                  </div>

                  <Link href={`/posts/${post.slug}`} className="block group pt-2">
                    <CardTitle dir="auto" className="text-lg font-bold text-foreground group-hover:text-primary transition-colors leading-snug">
                      {post.title}
                    </CardTitle>
                  </Link>
                </CardHeader>

                <CardContent className="space-y-3 pt-0">
                  <p dir="auto" className="text-xs sm:text-sm text-foreground-secondary leading-relaxed line-clamp-3">
                    {post.content}
                  </p>

                  {post.content.includes('```') && (
                    <CodeBlock
                      code={post.content.split('```')[1]?.replace(/^[a-z]+\n/, '') || ''}
                      language={post.content.split('```')[1]?.split('\n')[0] || 'typescript'}
                    />
                  )}

                  {post.tags && post.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {post.tags.map((tag) => (
                        <span
                          key={tag}
                          className="text-[10px] font-mono px-2 py-0.5 rounded bg-surface-subtle text-muted-foreground border border-surface-border"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                </CardContent>

                <CardFooter className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground pt-3">
                  <div className="flex items-center gap-2 sm:gap-3">
                    <button
                      type="button"
                      onClick={() => handleToggleInteraction(post.id, 'ENDORSE_ACCURACY')}
                      aria-label="Endorse accuracy of this post"
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border transition-all ${
                        post.user_interactions?.has_endorsed
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/50 dark:bg-emerald-950/40 dark:text-emerald-300 font-semibold'
                          : 'border-surface-border text-foreground-secondary hover:text-emerald-700 dark:hover:text-emerald-300 hover:bg-surface-subtle'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span className="hidden sm:inline text-[11px]">
                        {post.user_interactions?.has_endorsed ? 'Endorsed' : 'Endorse'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleInteraction(post.id, 'UPVOTE_INSIGHTFUL')}
                      aria-label="Mark insight as valuable"
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border transition-all ${
                        post.user_interactions?.has_upvoted
                          ? 'border-blue-300 bg-blue-50 text-brand-700 dark:border-indigo-500/50 dark:bg-indigo-950/40 dark:text-indigo-300 font-semibold'
                          : 'border-surface-border text-foreground-secondary hover:text-primary hover:bg-surface-subtle'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5 text-primary" />
                      <span className="font-mono text-xs">{post.upvote_count || 0}</span>
                      <span className="hidden sm:inline text-[11px]">Insightful</span>
                    </button>

                    <Link
                      href={`/posts/${post.slug}#discussion`}
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg hover:bg-surface-subtle text-muted-foreground hover:text-foreground transition-colors"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span className="font-mono text-xs">{post.comment_count || 0}</span>
                      <span className="hidden sm:inline text-[11px]">Discussions</span>
                    </Link>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleToggleBookmark(post.id)}
                      aria-label="Save to bookmarks"
                      className={`p-1.5 rounded-lg border transition-all ${
                        post.user_interactions?.has_bookmarked
                          ? 'border-brand-cyan-500/50 bg-cyan-50 text-brand-cyan-700 dark:bg-cyan-950/40 dark:text-brand-cyan-300'
                          : 'border-surface-border text-muted-foreground hover:text-foreground hover:bg-surface-subtle'
                      }`}
                    >
                      <Bookmark
                        className={`w-4 h-4 ${
                          post.user_interactions?.has_bookmarked
                            ? 'fill-brand-cyan-600 text-brand-cyan-600 dark:fill-brand-cyan-400 dark:text-brand-cyan-400'
                            : ''
                        }`}
                      />
                    </button>

                    <Link href={`/posts/${post.slug}`}>
                      <Button size="sm" variant="ghost" className="text-xs h-7 px-2">
                        Read &rarr;
                      </Button>
                    </Link>
                  </div>
                </CardFooter>
              </Card>
            ))
          ) : (
            <EmptyState
              icon={Compass}
              title="No knowledge posts found"
              description="No publications match your selected discipline or filter criteria. Be the first scholar to publish an insight."
              actionLabel="Publish First Insight"
              onAction={() => setIsComposing(true)}
            />
          )}
        </div>
      </div>
    </AppShell>
  );
}
