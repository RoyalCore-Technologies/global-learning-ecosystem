'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/layout/app-shell';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge, MasteryBadge } from '@/components/ui/badge';
import { Avatar } from '@/components/ui/avatar';
import { Skeleton, ErrorState } from '@/components/ui/feedback';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { CircularProgress } from '@/components/ui/circular-progress';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/lib/auth/auth-context';
import { apiClient, streamAiClient, ApiError } from '@/lib/api-client';
import { useI18n } from '@/lib/i18n';
import type {
  CourseEnrollment,
  AdaptiveRecommendationsDto,
  Community,
  Post,
} from '@platform/types';
import {
  Sparkles,
  BookOpen,
  ArrowRight,
  Award,
  Compass,
  CheckCircle2,
  Send,
  MessageSquare,
  GraduationCap,
  AlertCircle,
  Target,
  Users,
} from 'lucide-react';

export default function DashboardPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const toast = useToast();

  const userName = user?.displayName || 'Scholar';
  const userRole = user?.role || 'STUDENT';

  const [aiPrompt, setAiPrompt] = useState('');
  const [isAskingAi, setIsAskingAi] = useState(false);
  const [aiResponse, setAiResponse] = useState<string | null>(null);
  const [aiIsFallback, setAiIsFallback] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // Real data states
  const [enrollments, setEnrollments] = useState<CourseEnrollment[]>([]);
  const [isLoadingEnrollments, setIsLoadingEnrollments] = useState<boolean>(true);
  const [enrollmentError, setEnrollmentError] = useState<string | null>(null);
  const [adaptiveData, setAdaptiveData] = useState<AdaptiveRecommendationsDto | null>(null);
  const [communities, setCommunities] = useState<Array<Community & { user_membership?: unknown }>>([]);
  const [joinedIds, setJoinedIds] = useState<Record<string, boolean>>({});
  const [joiningCommunityId, setJoiningCommunityId] = useState<string | null>(null);
  const [spotlightPost, setSpotlightPost] = useState<Post | null>(null);

  const loadDashboardData = useCallback(async () => {
    setIsLoadingEnrollments(true);
    setEnrollmentError(null);

    try {
      const [enrollRes, adaptiveRes, commRes, postsRes] = await Promise.allSettled([
        apiClient<CourseEnrollment[]>('me/enrollments?limit=5'),
        apiClient<AdaptiveRecommendationsDto>('ai/adaptive/recommendations'),
        apiClient<Array<Community & { user_membership?: unknown }>>('communities?limit=3'),
        apiClient<Post[]>('posts?limit=1'),
      ]);

      if (enrollRes.status === 'fulfilled' && enrollRes.value.success && Array.isArray(enrollRes.value.data)) {
        setEnrollments(enrollRes.value.data);
      } else if (enrollRes.status === 'rejected') {
        setEnrollments([]);
        setEnrollmentError(
          enrollRes.reason instanceof Error
            ? enrollRes.reason.message
            : 'Failed to fetch course enrollments.'
        );
      } else {
        setEnrollments([]);
      }

      if (adaptiveRes.status === 'fulfilled' && adaptiveRes.value.success && adaptiveRes.value.data) {
        setAdaptiveData(adaptiveRes.value.data);
      }

      if (commRes.status === 'fulfilled' && commRes.value.success && Array.isArray(commRes.value.data)) {
        setCommunities(commRes.value.data.slice(0, 3));
      }

      if (postsRes.status === 'fulfilled' && postsRes.value.success && Array.isArray(postsRes.value.data)) {
        setSpotlightPost(postsRes.value.data[0] || null);
      }
    } finally {
      setIsLoadingEnrollments(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboardData();
  }, [loadDashboardData]);

  const handleJoinCommunity = async (community: Community) => {
    if (joiningCommunityId) return;
    setJoiningCommunityId(community.id);
    try {
      await apiClient(`communities/${community.id}/join`, { method: 'POST' });
      setJoinedIds((prev) => ({ ...prev, [community.id]: true }));
      toast.success(`Joined ${community.name}`);
      await loadDashboardData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to join community.');
    } finally {
      setJoiningCommunityId(null);
    }
  };

  const handleAskAi = async (e: React.FormEvent) => {
    e.preventDefault();
    const query = aiPrompt.trim();
    if (!query || isAskingAi) return;

    setIsAskingAi(true);
    setAiError(null);
    setAiResponse('');
    setAiIsFallback(false);

    try {
      await streamAiClient(
        'ai/query/stream',
        {
          query,
          mode: 'EXPLANATION',
          context: {
            learner_level: 'INTERMEDIATE',
            course_id: enrollments[0]?.course_id,
          },
        },
        (chunk) => {
          if (chunk.event === 'delta' && chunk.delta) {
            setAiResponse((prev) => (prev || '') + chunk.delta);
          } else if (chunk.event === 'complete' && chunk.response) {
            setAiResponse(chunk.response.text);
            setAiIsFallback(!!chunk.response.is_fallback);
          } else if (chunk.event === 'error') {
            throw new ApiError(500, 'STREAM_ERROR', chunk.error || 'AI service unavailable.');
          }
        }
      );
    } catch (err) {
      setAiResponse(null);
      const apiErr = err as ApiError;
      setAiError(
        apiErr?.statusCode === 401
          ? 'Sign in to query the server-side AI Learning Core.'
          : apiErr?.message || 'AI Learning Core is currently unavailable.'
      );
    } finally {
      setIsAskingAi(false);
    }
  };

  const primaryEnrollment = enrollments[0];
  const primaryCourse = primaryEnrollment?.course;
  const primaryCourseHref = primaryCourse
    ? `/courses/${primaryCourse.slug || primaryCourse.id}`
    : '/courses';

  const completedCount = enrollments.filter((e) => e.completed_at || e.progress_percentage >= 100).length;
  const averageProgress =
    enrollments.length > 0
      ? Math.round(enrollments.reduce((acc, e) => acc + (e.progress_percentage || 0), 0) / enrollments.length)
      : 0;

  const rightAside = (
    <div className="space-y-6">
      {/* Learning Summary Metrics (Derived from live enrollments & adaptive API) */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm">Learning Summary</CardTitle>
            {adaptiveData && (
              <Badge variant="ai" className="text-[10px]">
                {adaptiveData.overall_mastery_percentage}% Mastery
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-3 pt-4">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">Average Course Completion</span>
            <span className="text-foreground font-semibold">{averageProgress}%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-surface-subtle overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-brand-600 to-brand-cyan-600 rounded-full transition-all"
              style={{ width: `${averageProgress}%` }}
            />
          </div>
          <div className="grid grid-cols-3 gap-2 pt-2 text-center text-[10px]">
            <div className="p-2 rounded-lg bg-surface-subtle border border-surface-border">
              <p className="font-bold text-foreground text-sm">{enrollments.length}</p>
              <p className="text-muted-foreground">Enrolled</p>
            </div>
            <div className="p-2 rounded-lg bg-surface-subtle border border-surface-border">
              <p className="font-bold text-emerald-600 dark:text-emerald-400 text-sm">
                {completedCount}
              </p>
              <p className="text-muted-foreground">Completed</p>
            </div>
            <div className="p-2 rounded-lg bg-surface-subtle border border-surface-border">
              <p className="font-bold text-primary text-sm">
                {adaptiveData ? adaptiveData.due_reviews.length : 0}
              </p>
              <p className="text-muted-foreground">Reviews Due</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Active Communities */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-sm">Academic Communities</CardTitle>
              <CardDescription className="text-xs">Peer-led study circles</CardDescription>
            </div>
            <Link href="/communities" className="text-xs font-semibold text-primary hover:underline">
              All
            </Link>
          </div>
        </CardHeader>
        <CardContent className="space-y-2.5 pt-4">
          {communities.length === 0 ? (
            <div className="text-center py-4 space-y-2">
              <Users className="w-5 h-5 text-muted-foreground mx-auto" />
              <p className="text-xs text-muted-foreground">
                Discover peer-led communities on the directory page.
              </p>
              <Link href="/communities" className="inline-block">
                <Button size="sm" variant="outline">
                  Browse Communities
                </Button>
              </Link>
            </div>
          ) : (
            communities.map((c) => {
              const isMember = Boolean(c.user_membership || joinedIds[c.id]);
              return (
                <div
                  key={c.id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-surface-elevated border border-surface-border hover:border-primary/40 transition-colors"
                >
                  <Link href={`/communities/${c.slug || c.id}`} className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-foreground truncate hover:text-primary">
                      {c.name}
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      {c.member_count ?? 0} members
                    </p>
                  </Link>
                  {isMember ? (
                    <Link href={`/communities/${c.slug || c.id}`}>
                      <Badge variant="success" className="text-[10px]">
                        Joined
                      </Badge>
                    </Link>
                  ) : (
                    <Button
                      size="sm"
                      variant="secondary"
                      className="h-7 text-xs px-2.5 shrink-0"
                      isLoading={joiningCommunityId === c.id}
                      onClick={() => handleJoinCommunity(c)}
                    >
                      Join
                    </Button>
                  )}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );

  return (
    <AppShell rightAside={rightAside}>
      <div className="space-y-8">
        <Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Dashboard' }]} />

        {/* Welcome & Learner Status Banner */}
        <div className="relative overflow-hidden rounded-3xl p-6 sm:p-8 bg-gradient-to-r from-blue-50 via-surface-card to-surface-card dark:from-indigo-950/70 dark:via-surface-card dark:to-surface-card border border-blue-200 dark:border-indigo-500/30 shadow-sm">
          <div className="relative z-10 max-w-2xl space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                roleType={userRole as React.ComponentProps<typeof Badge>['roleType']}
                isVerified={userRole !== 'STUDENT' && userRole !== 'BEGINNER'}
              />
              {primaryCourse && (
                <Badge variant="secondary">Track: {primaryCourse.title}</Badge>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-foreground tracking-tight">
              {t('dashboard.welcomeBack', { name: userName })}
            </h1>

            <p className="text-sm text-foreground-secondary leading-relaxed">
              Knowledge over popularity. Your learning workspace brings together verified courses,
              Socratic AI scaffolding, and peer-reviewed academic discussions.
            </p>

            <div className="pt-2 flex flex-wrap gap-3">
              <Link href={primaryCourseHref}>
                <Button size="md" rightIcon={<ArrowRight className="w-4 h-4 rtl:rotate-180" />}>
                  {primaryCourse ? t('dashboard.continueLearning') : t('dashboard.exploreNewTopics')}
                </Button>
              </Link>
              <Link href="/explore">
                <Button size="md" variant="outline" leftIcon={<Compass className="w-4 h-4" />}>
                  {t('dashboard.overview')}
                </Button>
              </Link>
            </div>
          </div>
        </div>

        {/* AI Learning Core Interactive Prompt */}
        <Card className="border-violet-200 dark:border-violet-500/30">
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-violet-50 border border-violet-200 text-brand-violet-600 dark:bg-violet-950/80 dark:border-violet-500/30 dark:text-violet-300">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <CardTitle className="text-base">AI Learning Core</CardTitle>
                  <CardDescription className="text-xs">
                    Synthesize complex concepts, derive invariants, or explore Socratic prompts
                  </CardDescription>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Link href="/ai-assistant">
                  <Button size="sm" variant="secondary" className="text-xs">
                    Open Full Studio
                  </Button>
                </Link>
                <Badge variant="ai">Cognitive Scaffolding</Badge>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleAskAi} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                aria-label={t('dashboard.aiTutorPrompt')}
                placeholder={t('dashboard.aiTutorPrompt')}
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                className="flex-1 h-11 px-4 rounded-xl bg-surface-elevated border border-surface-border text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
              />
              <Button
                type="submit"
                variant="ai"
                size="md"
                isLoading={isAskingAi}
                disabled={!aiPrompt.trim()}
                rightIcon={<Send className="w-3.5 h-3.5" />}
                className="h-11 shrink-0"
              >
                {isAskingAi ? t('dashboard.asking') : t('dashboard.askTutorBtn')}
              </Button>
            </form>

            {aiError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 dark:bg-rose-950/30 dark:border-rose-500/40 dark:text-rose-300 flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                <span>{aiError}</span>
              </div>
            )}

            {aiResponse && (
              <div className="p-4 rounded-xl bg-violet-50/70 border border-violet-200 dark:bg-violet-950/30 dark:border-violet-500/30 text-xs text-foreground whitespace-pre-line leading-relaxed">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2 pb-1.5 border-b border-violet-200 dark:border-violet-500/20">
                  <div className="flex items-center gap-1.5 text-brand-violet-700 dark:text-brand-violet-300 font-bold">
                    <Sparkles className="w-3.5 h-3.5" /> Learnova AI Cognitive Tutor
                  </div>
                  <div className="flex items-center gap-1.5">
                    {aiIsFallback && (
                      <Badge variant="warning" className="text-[10px]">
                        Offline Academic Fallback
                      </Badge>
                    )}
                    <Badge variant="secondary" className="text-[10px]">
                      AI-Generated Guidance
                    </Badge>
                  </div>
                </div>
                {aiResponse}
              </div>
            )}

            {adaptiveData && (
              <div className="pt-3 border-t border-surface-border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2.5 text-foreground-secondary flex-wrap">
                  <Target className="w-4 h-4 text-brand-cyan-600 dark:text-brand-cyan-400 shrink-0" />
                  <span>
                    SM-2 Mastery: <strong className="text-foreground">{adaptiveData.overall_mastery_percentage}%</strong> across{' '}
                    <strong className="text-foreground">{adaptiveData.total_concepts_tracked}</strong> tracked concepts (
                    {adaptiveData.due_reviews.length} reviews due)
                  </span>
                  <MasteryBadge
                    masteryPercentage={adaptiveData.overall_mastery_percentage}
                    className="text-[10px]"
                  />
                </div>
                <Link
                  href="/ai-assistant"
                  className="text-brand-cyan-700 dark:text-brand-cyan-400 hover:underline font-semibold"
                >
                  View Adaptive Schedule &rarr;
                </Link>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Current Active Learning Curriculum Track */}
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-foreground tracking-tight flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-primary" /> Current Course &amp; Milestone
            </h2>
            <Link href="/courses" className="text-xs font-semibold text-primary hover:underline">
              Browse Course Catalog &rarr;
            </Link>
          </div>

          {isLoadingEnrollments ? (
            <Card className="p-6 space-y-3">
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-7 w-2/3" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-3 w-1/2" />
            </Card>
          ) : enrollmentError ? (
            <ErrorState
              title="Unable to Load Courses"
              message={enrollmentError}
              onRetry={loadDashboardData}
              className="p-6"
            />
          ) : primaryCourse ? (
            <Card className="hover:border-primary/40 transition-colors">
              <div className="p-6 grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
                <div className="md:col-span-2 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      variant={primaryCourse.tier === 'FREE' ? 'secondary' : 'tier'}
                      className="text-[10px]"
                    >
                      {primaryCourse.tier}
                    </Badge>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-surface-subtle text-foreground-secondary border border-surface-border">
                      {primaryCourse.level}
                    </span>
                    {primaryEnrollment.completed_at && (
                      <Badge variant="success" className="text-[10px]">
                        Track Completed
                      </Badge>
                    )}
                  </div>

                  <h3 className="text-base font-bold text-foreground">{primaryCourse.title}</h3>

                  <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2">
                    {primaryCourse.summary || primaryCourse.description}
                  </p>

                  <div className="flex items-center gap-4 pt-3">
                    <CircularProgress
                      value={primaryEnrollment.progress_percentage}
                      size="md"
                      showLabel
                      colorScheme="emerald"
                      label={`Course progress: ${primaryEnrollment.progress_percentage}%`}
                    />
                    <div className="space-y-0.5 min-w-0">
                      <span className="text-xs font-semibold text-foreground block">
                        Curriculum Progress
                      </span>
                      <span className="text-[11px] text-muted-foreground block">
                        {primaryEnrollment.completed_at
                          ? 'All syllabus modules completed'
                          : `${primaryEnrollment.progress_percentage}% syllabus completed`}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row md:flex-col gap-2 justify-center">
                  <Link href={primaryCourseHref}>
                    <Button size="md" className="w-full">
                      {t('dashboard.continueLearning')}
                    </Button>
                  </Link>
                  <Link href="/courses">
                    <Button size="md" variant="outline" className="w-full">
                      {t('courses.catalogTitle')}
                    </Button>
                  </Link>
                </div>
              </div>
            </Card>
          ) : (
            <Card className="border-dashed p-8 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-surface-subtle text-primary mx-auto flex items-center justify-center border border-surface-border">
                <GraduationCap className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-foreground">{t('dashboard.noEnrollmentsYet')}</h3>
              <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                Explore structured tracks verified by university educators and industry researchers to begin tracking milestones.
              </p>
              <div className="pt-2">
                <Link href="/courses">
                  <Button size="sm">{t('dashboard.exploreCatalog')}</Button>
                </Link>
              </div>
            </Card>
          )}
        </div>

        {/* Live Knowledge Feed Spotlight */}
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-foreground tracking-tight flex items-center gap-2">
              <Award className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              Peer-Endorsed Knowledge Spotlight
            </h2>
            <Link href="/explore" className="text-xs font-semibold text-primary hover:underline">
              Browse Knowledge Feed &rarr;
            </Link>
          </div>

          {spotlightPost ? (
            <Card>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <Avatar
                      src={spotlightPost.author?.avatar_url}
                      name={spotlightPost.author?.display_name || 'Scholar'}
                      size="sm"
                    />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-foreground">
                          {spotlightPost.author?.display_name || 'Learnova Contributor'}
                        </span>
                        {spotlightPost.author?.role && (
                          <Badge
                            roleType={
                              spotlightPost.author.role as React.ComponentProps<typeof Badge>['roleType']
                            }
                            className="text-[9px] px-1.5 py-0"
                          />
                        )}
                      </div>
                      <span className="text-[10px] text-muted-foreground">
                        {spotlightPost.author?.headline || spotlightPost.type}
                      </span>
                    </div>
                  </div>
                  <Badge variant="success">
                    {spotlightPost.upvote_count ?? 0} Endorsements
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-2">
                <Link href={`/posts/${spotlightPost.slug || spotlightPost.id}`}>
                  <h3 className="text-base font-bold text-foreground hover:text-primary transition-colors">
                    {spotlightPost.title}
                  </h3>
                </Link>
                <p className="text-xs text-foreground-secondary leading-relaxed line-clamp-2">
                  {spotlightPost.content}
                </p>
                {Array.isArray(spotlightPost.tags) && spotlightPost.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-2">
                    {spotlightPost.tags.slice(0, 4).map((tag) => (
                      <span
                        key={tag}
                        className="text-[10px] font-mono px-2 py-0.5 rounded bg-surface-subtle text-foreground-secondary border border-surface-border"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
              </CardContent>
              <CardFooter className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
                <div className="flex items-center gap-4">
                  <span className="flex items-center gap-1.5 font-medium">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    {spotlightPost.upvote_count ?? 0} Endorsements
                  </span>
                  <span className="flex items-center gap-1.5">
                    <MessageSquare className="w-4 h-4" />
                    {spotlightPost.comment_count ?? 0} Comments
                  </span>
                </div>
                <Link href={`/posts/${spotlightPost.slug || spotlightPost.id}`}>
                  <Button size="sm" variant="ghost" className="text-xs text-primary">
                    Read Full Insight &rarr;
                  </Button>
                </Link>
              </CardFooter>
            </Card>
          ) : (
            <Card className="p-6 text-center space-y-2 border-dashed">
              <p className="text-sm font-semibold text-foreground">No featured insights yet</p>
              <p className="text-xs text-muted-foreground">
                Explore peer-reviewed notes and technical tutorials in the Knowledge Feed.
              </p>
              <div className="pt-2">
                <Link href="/explore">
                  <Button size="sm" variant="outline">
                    Open Knowledge Feed
                  </Button>
                </Link>
              </div>
            </Card>
          )}
        </div>
      </div>
    </AppShell>
  );
}
