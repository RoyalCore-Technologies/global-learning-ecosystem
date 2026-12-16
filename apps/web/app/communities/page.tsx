'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { Card, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog } from '@/components/ui/dialog';
import { Pagination } from '@/components/ui/pagination';
import { Skeleton, EmptyState, ErrorState } from '@/components/ui/feedback';
import { useAuth } from '@/lib/auth/auth-context';
import { useI18n } from '@/lib/i18n/context';
import { apiClient, ApiError } from '@/lib/api-client';
import type { Community, CreatorChannel } from '@platform/types';
import {
  Users,
  PlusCircle,
  Search,
  Lock,
  Globe,
  Radio,
  ArrowRight,
  Sparkles,
} from 'lucide-react';

export default function CommunitiesPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { t, formatNumber } = useI18n();

  const [activeTab, setActiveTab] = useState<'COMMUNITIES' | 'CHANNELS'>('COMMUNITIES');

  const [communities, setCommunities] = useState<Community[]>([]);
  const [isLoadingCommunities, setIsLoadingCommunities] = useState(true);
  const [communitiesError, setCommunitiesError] = useState<string | null>(null);

  const [channels, setChannels] = useState<CreatorChannel[]>([]);
  const [isLoadingChannels, setIsLoadingChannels] = useState(false);
  const [channelsError, setChannelsError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [privacyFilter, setPrivacyFilter] = useState<'ALL' | 'PUBLIC' | 'PRIVATE'>('ALL');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const limit = 8;

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newCommName, setNewCommName] = useState('');
  const [newCommSlug, setNewCommSlug] = useState('');
  const [newCommDesc, setNewCommDesc] = useState('');
  const [newCommIsPrivate, setNewCommIsPrivate] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(handler);
  }, [search]);

  const fetchCommunities = useCallback(async () => {
    setIsLoadingCommunities(true);
    setCommunitiesError(null);

    const params = new URLSearchParams();
    params.set('page', page.toString());
    params.set('limit', limit.toString());

    if (debouncedSearch) {
      params.set('search', debouncedSearch);
    }
    if (privacyFilter === 'PUBLIC') {
      params.set('is_private', 'false');
    } else if (privacyFilter === 'PRIVATE') {
      params.set('is_private', 'true');
    }

    try {
      const res = (await apiClient<Community[]>(`communities?${params.toString()}`)) as Awaited<
        ReturnType<typeof apiClient<Community[]>>
      > & { total?: number };
      if (res.success && Array.isArray(res.data)) {
        setCommunities(res.data);
        setTotal(res.total ?? res.data.length);
      } else {
        setCommunities([]);
        setTotal(0);
      }
    } catch (err) {
      const apiErr = err as ApiError;
      setCommunitiesError(apiErr.message || 'Failed to retrieve academic communities.');
    } finally {
      setIsLoadingCommunities(false);
    }
  }, [page, limit, debouncedSearch, privacyFilter]);

  const fetchChannels = useCallback(async () => {
    setIsLoadingChannels(true);
    setChannelsError(null);

    const params = new URLSearchParams();
    params.set('page', page.toString());
    params.set('limit', limit.toString());
    if (debouncedSearch) {
      params.set('search', debouncedSearch);
    }

    try {
      const res = (await apiClient<CreatorChannel[]>(`channels?${params.toString()}`)) as Awaited<
        ReturnType<typeof apiClient<CreatorChannel[]>>
      > & { total?: number };
      if (res.success && Array.isArray(res.data)) {
        setChannels(res.data);
        setTotal(res.total ?? res.data.length);
      } else {
        setChannels([]);
        setTotal(0);
      }
    } catch (err) {
      const apiErr = err as ApiError;
      setChannelsError(apiErr.message || 'Failed to retrieve creator channels.');
    } finally {
      setIsLoadingChannels(false);
    }
  }, [page, limit, debouncedSearch]);

  useEffect(() => {
    if (activeTab === 'COMMUNITIES') {
      void fetchCommunities();
    } else {
      void fetchChannels();
    }
  }, [activeTab, fetchCommunities, fetchChannels]);

  const handleCreateCommunity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      router.push('/auth/login?next=/communities');
      return;
    }

    setIsSubmitting(true);
    setCreateError(null);

    try {
      const res = await apiClient<Community>('communities', {
        method: 'POST',
        body: JSON.stringify({
          name: newCommName.trim(),
          slug: newCommSlug.trim() || undefined,
          description: newCommDesc.trim() || undefined,
          is_private: newCommIsPrivate,
        }),
      });

      if (res.success && res.data) {
        setIsCreateModalOpen(false);
        setNewCommName('');
        setNewCommSlug('');
        setNewCommDesc('');
        setNewCommIsPrivate(false);
        router.push(`/communities/${res.data.slug}`);
      }
    } catch (err) {
      const apiErr = err as ApiError;
      setCreateError(apiErr.message || 'Failed to create community.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const totalPages = Math.ceil(total / limit);

  return (
    <AppShell>
      <div className="space-y-6 max-w-6xl mx-auto pb-16">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-3 border-b border-surface-border">
          <div>
            <h1 className="text-2xl font-bold text-foreground tracking-tight flex items-center gap-2">
              <Users className="w-6 h-6 text-brand-cyan-600 dark:text-brand-cyan-400" />
              {t('communities.title')}
            </h1>
            <p className="text-xs text-muted-foreground mt-1">
              {t('communities.subtitle')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant={activeTab === 'COMMUNITIES' ? 'primary' : 'outline'}
              onClick={() => {
                setActiveTab('COMMUNITIES');
                setPage(1);
              }}
              leftIcon={<Users className="w-3.5 h-3.5" />}
            >
              Study Circles
            </Button>
            <Button
              size="sm"
              variant={activeTab === 'CHANNELS' ? 'primary' : 'outline'}
              onClick={() => {
                setActiveTab('CHANNELS');
                setPage(1);
              }}
              leftIcon={<Radio className="w-3.5 h-3.5" />}
            >
              Broadcast Channels
            </Button>
              <Button
              size="sm"
              variant="secondary"
              leftIcon={<PlusCircle className="w-3.5 h-3.5 text-primary" />}
              onClick={() => {
                if (!user) {
                  router.push('/auth/login?next=/communities');
                } else {
                  setIsCreateModalOpen(true);
                }
              }}
            >
              {t('communities.createBtn')}
            </Button>
            <Link href="/communities/create">
              <Button size="sm" variant="outline" leftIcon={<Sparkles className="w-3.5 h-3.5 text-primary" />}>
                Full Wizard
              </Button>
            </Link>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-surface-card border border-surface-border p-3 rounded-xl">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-muted-foreground absolute start-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              aria-label={t('communities.searchPlaceholder')}
              placeholder={
                activeTab === 'COMMUNITIES'
                  ? t('communities.searchPlaceholder')
                  : t('communities.searchPlaceholder')
              }
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full ps-9 pe-4 py-2 text-xs bg-surface-elevated border border-surface-border rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary transition-colors"
            />
          </div>

          {activeTab === 'COMMUNITIES' && (
            <div className="flex flex-wrap items-center gap-1.5 self-end sm:self-auto">
              <span className="text-[11px] text-muted-foreground font-medium me-1">Privacy:</span>
              {(
                [
                  { id: 'ALL', label: 'All' },
                  { id: 'PUBLIC', label: 'Public' },
                  ...(user ? [{ id: 'PRIVATE', label: 'My Private Circles' }] : []),
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setPrivacyFilter(opt.id as typeof privacyFilter);
                    setPage(1);
                  }}
                  className={`text-[11px] px-2.5 py-1 rounded-md transition-all ${
                    privacyFilter === opt.id
                      ? 'bg-primary text-primary-foreground font-semibold'
                      : 'text-foreground-secondary hover:text-foreground hover:bg-surface-subtle'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {activeTab === 'COMMUNITIES' && (
          <div>
            {isLoadingCommunities ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {[1, 2, 3, 4].map((i) => (
                  <Card key={i}>
                    <CardHeader className="space-y-2 border-b-0">
                      <div className="flex items-center justify-between">
                        <Skeleton className="w-8 h-8 rounded-lg" />
                        <Skeleton className="w-16 h-4" />
                      </div>
                      <Skeleton className="w-3/4 h-5" />
                      <Skeleton className="w-full h-12" />
                    </CardHeader>
                  </Card>
                ))}
              </div>
            ) : communitiesError ? (
              <ErrorState
                title="Error Loading Circles"
                message={communitiesError}
                onRetry={fetchCommunities}
              />
            ) : communities.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No Academic Circles Found"
                description={
                  debouncedSearch
                    ? `No communities matching "${debouncedSearch}". Try broadening your query.`
                    : 'Be the first to establish a collaborative academic study circle.'
                }
                actionLabel={user ? 'Create Study Circle' : 'Sign in to Create'}
                onAction={() => {
                  if (user) setIsCreateModalOpen(true);
                  else router.push('/auth/login?next=/communities');
                }}
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {communities.map((c) => (
                  <Card
                    key={c.id}
                    className="hover:border-primary/40 transition-all flex flex-col justify-between"
                  >
                    <CardHeader className="pb-3 border-b-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="p-2.5 rounded-xl bg-cyan-50 border border-cyan-200 text-brand-cyan-600 dark:bg-cyan-950/40 dark:border-cyan-500/30 dark:text-brand-cyan-400">
                          {c.is_private ? (
                            <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                          ) : (
                            <Globe className="w-4 h-4" />
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          {c.is_private ? (
                            <Badge variant="warning" className="text-[10px]">
                              {t('communities.privateBadge')}
                            </Badge>
                          ) : (
                            <Badge variant="secondary" className="text-[10px]">
                              Public
                            </Badge>
                          )}
                          <span className="text-xs text-muted-foreground font-medium">
                            {formatNumber(c.member_count ?? 0)} {c.member_count === 1 ? 'member' : 'members'}
                          </span>
                        </div>
                      </div>
                      <CardTitle dir="auto" className="text-base text-foreground pt-2 leading-snug">
                        {c.name}
                      </CardTitle>
                      <CardDescription dir="auto" className="text-xs leading-relaxed line-clamp-2">
                        {c.description || 'Dedicated academic inquiry group.'}
                      </CardDescription>
                    </CardHeader>

                    <CardFooter className="pt-3 flex items-center justify-between">
                      <div className="text-[11px] text-muted-foreground">
                        {c.creator ? `By ${c.creator.display_name}` : 'Community Lead'}
                      </div>
                      <Link href={`/communities/${c.slug}`}>
                        <Button
                          size="sm"
                          variant="ghost"
                          rightIcon={<ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />}
                        >
                          Explore Circle
                        </Button>
                      </Link>
                    </CardFooter>
                  </Card>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'CHANNELS' && (
          <div>
            {isLoadingChannels ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {[1, 2, 3, 4].map((i) => (
                  <Card key={i}>
                    <CardHeader className="space-y-2 border-b-0">
                      <Skeleton className="w-8 h-8 rounded-lg" />
                      <Skeleton className="w-1/2 h-5" />
                      <Skeleton className="w-full h-10" />
                    </CardHeader>
                  </Card>
                ))}
              </div>
            ) : channelsError ? (
              <ErrorState
                title="Error Loading Channels"
                message={channelsError}
                onRetry={fetchChannels}
              />
            ) : channels.length === 0 ? (
              <EmptyState
                icon={Radio}
                title="No Creator Channels Found"
                description="Verified educators and creators publish technical masterclasses on broadcast channels."
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {channels.map((ch) => (
                  <Card
                    key={ch.id}
                    className="hover:border-primary/40 transition-all flex flex-col justify-between"
                  >
                    <CardHeader className="pb-3 border-b-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="p-2.5 rounded-xl bg-violet-50 border border-violet-200 text-brand-violet-600 dark:bg-purple-950/40 dark:border-purple-500/30 dark:text-purple-400">
                          <Radio className="w-4 h-4" />
                        </div>
                        <div className="flex items-center gap-1.5">
                          {ch.is_verified && (
                            <Badge variant="success" className="text-[10px]">
                              Verified Channel
                            </Badge>
                          )}
                          <span className="text-xs text-muted-foreground font-medium">
                            {ch.subscriber_count}{' '}
                            {ch.subscriber_count === 1 ? 'subscriber' : 'subscribers'}
                          </span>
                        </div>
                      </div>
                      <CardTitle className="text-base text-foreground pt-2 leading-snug">
                        {ch.name}
                      </CardTitle>
                      <CardDescription className="text-xs leading-relaxed line-clamp-2">
                        {ch.description || 'Official technical broadcast channel.'}
                      </CardDescription>
                    </CardHeader>

                    <CardFooter className="pt-3 flex items-center justify-between">
                      <div className="text-[11px] text-muted-foreground">
                        {ch.owner ? `Owner: ${ch.owner.display_name}` : 'Broadcaster'}
                      </div>
                      <Link href={`/creator?channel=${ch.slug}`}>
                        <Button
                          size="sm"
                          variant="ghost"
                          rightIcon={<ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />}
                        >
                          View Channel
                        </Button>
                      </Link>
                    </CardFooter>
                  </Card>
                ))}
              </div>
            )}
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-surface-border text-xs text-muted-foreground">
            <div>
              Showing page <span className="text-foreground font-semibold">{page}</span> of{' '}
              <span className="text-foreground font-semibold">{totalPages}</span> ({total} total)
            </div>
            <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} />
          </div>
        )}

        <Dialog
          isOpen={isCreateModalOpen}
          onClose={() => setIsCreateModalOpen(false)}
          title="Create Academic Study Circle"
          description="Establish an inquiry group dedicated to rigorous software engineering and computing sciences."
          maxWidth="md"
        >
          <form onSubmit={handleCreateCommunity} className="space-y-4 pt-2">
            {createError && (
              <div
                role="alert"
                className="p-3 bg-rose-50 border border-rose-200 text-rose-800 dark:bg-red-950/40 dark:border-red-500/30 dark:text-red-300 text-xs rounded-xl"
              >
                {createError}
              </div>
            )}

            <div>
              <label
                htmlFor="comm-name"
                className="block text-xs font-semibold text-foreground-secondary mb-1"
              >
                Circle Name *
              </label>
              <input
                id="comm-name"
                type="text"
                required
                minLength={3}
                maxLength={80}
                placeholder="e.g. Distributed Consensus Systems"
                value={newCommName}
                onChange={(e) => setNewCommName(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-surface-card border border-surface-border rounded-xl text-foreground focus:outline-none focus:border-primary"
              />
            </div>

            <div>
              <label
                htmlFor="comm-slug"
                className="block text-xs font-semibold text-foreground-secondary mb-1"
              >
                Slug (Optional)
              </label>
              <input
                id="comm-slug"
                type="text"
                placeholder="distributed-consensus-systems"
                value={newCommSlug}
                onChange={(e) =>
                  setNewCommSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))
                }
                className="w-full px-3 py-2 text-xs bg-surface-card border border-surface-border rounded-xl text-foreground font-mono focus:outline-none focus:border-primary"
              />
            </div>

            <div>
              <label
                htmlFor="comm-desc"
                className="block text-xs font-semibold text-foreground-secondary mb-1"
              >
                Description
              </label>
              <textarea
                id="comm-desc"
                rows={3}
                maxLength={2000}
                placeholder="Core focus areas, paper discussions, and community standards..."
                value={newCommDesc}
                onChange={(e) => setNewCommDesc(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-surface-card border border-surface-border rounded-xl text-foreground focus:outline-none focus:border-primary resize-none"
              />
            </div>

            <div className="flex items-center gap-2 pt-1">
              <input
                id="comm-private"
                type="checkbox"
                checked={newCommIsPrivate}
                onChange={(e) => setNewCommIsPrivate(e.target.checked)}
                className="rounded border-surface-border text-primary focus:ring-primary"
              />
              <label
                htmlFor="comm-private"
                className="text-xs text-foreground-secondary cursor-pointer"
              >
                Make this a private circle (invitation/approval required to view discussions)
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-4 border-t border-surface-border">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setIsCreateModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" isLoading={isSubmitting}>
                Create Circle
              </Button>
            </div>
          </form>
        </Dialog>
      </div>
    </AppShell>
  );
}
