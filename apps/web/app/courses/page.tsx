'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/layout/app-shell';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar } from '@/components/ui/avatar';
import { Skeleton, EmptyState, ErrorState } from '@/components/ui/feedback';
import { Pagination } from '@/components/ui/pagination';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { apiClient, ApiError } from '@/lib/api-client';
import { useI18n, formatMonetaryAmount } from '@/lib/i18n';
import { SUPPORTED_LANGUAGES, type Course } from '@platform/types';
import {
  GraduationCap,
  BookOpen,
  Users,
  Star,
  Search,
  Filter,
  ArrowRight,
  CheckCircle2,
  Globe,
} from 'lucide-react';

export default function CoursesPage() {
  const { t, language } = useI18n();
  const [courses, setCourses] = useState<Course[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters & Pagination State
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedLevel, setSelectedLevel] = useState<string>('ALL');
  const [selectedTier, setSelectedTier] = useState<string>('ALL');
  const [selectedContentLanguage, setSelectedContentLanguage] = useState<string>('ALL');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [myEnrollmentCount, setMyEnrollmentCount] = useState<number | null>(null);

  const limit = 9;

  // Debounce search input
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1); // Reset to page 1 on new search
    }, 350);
    return () => clearTimeout(handler);
  }, [search]);

  // Fetch course catalog
  const fetchCourses = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    const params = new URLSearchParams();
    params.set('page', page.toString());
    params.set('limit', limit.toString());

    if (debouncedSearch) {
      params.set('search', debouncedSearch);
    }
    if (selectedLevel !== 'ALL') {
      params.set('level', selectedLevel);
    }
    if (selectedTier !== 'ALL') {
      params.set('tier', selectedTier);
    }
    if (selectedContentLanguage !== 'ALL') {
      params.set('language', selectedContentLanguage);
    }

    try {
      const res = await apiClient<Course[]>(`courses?${params.toString()}`) as Awaited<ReturnType<typeof apiClient<Course[]>>> & { total?: number };
      if (res.success && Array.isArray(res.data)) {
        setCourses(res.data);
        setTotal(res.total ?? res.data.length);
      } else {
        setCourses([]);
        setTotal(0);
      }
    } catch (err) {
      const apiErr = err as ApiError;
      setError(apiErr.message || 'Failed to retrieve course catalog.');
    } finally {
      setIsLoading(false);
    }
  }, [page, limit, debouncedSearch, selectedLevel, selectedTier, selectedContentLanguage]);

  // Check user active enrollments count
  useEffect(() => {
    async function checkMyEnrollments() {
      try {
        const res = await apiClient<unknown[]>('me/enrollments?limit=1', { skipAuth: false }) as Awaited<ReturnType<typeof apiClient<unknown[]>>> & { total?: number };
        if (res.success) {
          setMyEnrollmentCount(res.total ?? (res.data?.length || 0));
        }
      } catch {
        // User not logged in or endpoint unauthenticated
        setMyEnrollmentCount(null);
      }
    }
    checkMyEnrollments();
  }, []);

  useEffect(() => {
    fetchCourses();
  }, [fetchCourses]);

  const totalPages = Math.max(1, Math.ceil(total / limit));

  const handleResetFilters = () => {
    setSearch('');
    setDebouncedSearch('');
    setSelectedLevel('ALL');
    setSelectedTier('ALL');
    setSelectedContentLanguage('ALL');
    setPage(1);
  };

  return (
    <AppShell>
      <div className="space-y-6 max-w-6xl mx-auto pb-12">
        {/* Navigation Breadcrumbs */}
        <Breadcrumbs
          items={[
            { label: t('nav.dashboard'), href: '/dashboard' },
            { label: t('nav.courses') },
          ]}
        />

        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-surface-border/80">
          <div>
            <h1 className="text-2xl font-bold text-foreground tracking-tight flex items-center gap-2">
              <GraduationCap className="w-6 h-6 text-primary" /> {t('courses.catalogTitle')}
            </h1>
            <p className="text-xs text-muted-foreground mt-1">
              {t('courses.catalogSubtitle')}
            </p>
          </div>

          <div className="flex items-center gap-3">
            {myEnrollmentCount !== null && (
              <Link href="/dashboard">
                <Button size="sm" variant="secondary" leftIcon={<CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />}>
                  {t('courses.myEnrolledTracks', { count: myEnrollmentCount })}
                </Button>
              </Link>
            )}
          </div>
        </div>

        {/* Search & Filter Toolbar */}
        <div className="p-4 rounded-2xl bg-surface-card border border-surface-border shadow-sm space-y-3">
          <div className="flex flex-col md:flex-row gap-3">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-muted-foreground absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <input
                type="text"
                placeholder={t('topNav.searchPlaceholder')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full h-10 ps-10 pe-16 rounded-xl bg-surface-subtle border border-surface-border text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute end-3 top-1/2 -translate-y-1/2 text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  {t('common.cancel')}
                </button>
              )}
            </div>

            {/* Level Filter */}
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground hidden sm:inline-flex items-center gap-1">
                <Filter className="w-3.5 h-3.5" /> {t('courses.level')}:
              </span>
              <select
                aria-label={t('courses.level')}
                value={selectedLevel}
                onChange={(e) => {
                  setSelectedLevel(e.target.value);
                  setPage(1);
                }}
                className="h-10 px-3 rounded-xl bg-surface-subtle border border-surface-border text-xs text-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              >
                <option value="ALL">{t('courses.allLevels')}</option>
                <option value="BEGINNER">{t('courses.beginner')}</option>
                <option value="INTERMEDIATE">{t('courses.intermediate')}</option>
                <option value="ADVANCED">{t('courses.advanced')}</option>
              </select>
            </div>

            {/* Tier Filter */}
            <div className="flex items-center gap-2">
              <select
                aria-label={t('courses.filterByTier')}
                value={selectedTier}
                onChange={(e) => {
                  setSelectedTier(e.target.value);
                  setPage(1);
                }}
                className="h-10 px-3 rounded-xl bg-surface-subtle border border-surface-border text-xs text-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              >
                <option value="ALL">{t('courses.allTiers')}</option>
                <option value="FREE">{t('courses.freeTrack')}</option>
                <option value="PREMIUM">{t('courses.premiumTrack')}</option>
              </select>
            </div>

            {/* Content Language Filter */}
            <div className="flex items-center gap-2">
              <select
                aria-label={t('courses.filterByLanguage')}
                value={selectedContentLanguage}
                onChange={(e) => {
                  setSelectedContentLanguage(e.target.value);
                  setPage(1);
                }}
                className="h-10 px-3 rounded-xl bg-surface-subtle border border-surface-border text-xs text-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              >
                <option value="ALL">{t('courses.allLanguages')}</option>
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.nativeLabel} ({lang.code.toUpperCase()})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Independent Language Notice Callout */}
        <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-800 dark:bg-indigo-950/30 dark:border-indigo-500/20 dark:text-indigo-300 flex items-center gap-2">
          <Globe className="w-4 h-4 shrink-0 text-blue-600 dark:text-indigo-400" />
          <span>{t('courses.independentLanguageNotice')}</span>
        </div>

        {/* Content Area */}
        {isLoading ? (
          /* Loading Skeletons */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 6 }).map((_, idx) => (
              <Card key={idx} className="border-surface-border p-5 space-y-4">
                <div className="flex justify-between items-center">
                  <Skeleton className="h-5 w-16" />
                  <Skeleton className="h-4 w-20" />
                </div>
                <Skeleton className="h-6 w-4/5" />
                <Skeleton className="h-12 w-full" />
                <div className="flex items-center gap-2 pt-2">
                  <Skeleton className="w-8 h-8 rounded-full" />
                  <div className="space-y-1 flex-1">
                    <Skeleton className="h-3 w-24" />
                    <Skeleton className="h-2.5 w-32" />
                  </div>
                </div>
                <Skeleton className="h-9 w-full mt-4" />
              </Card>
            ))}
          </div>
        ) : error ? (
          /* Error State */
          <ErrorState
            title={t('courses.loadErrorTitle')}
            message={error}
            onRetry={fetchCourses}
            retryLabel={t('common.retryRequest')}
          />
        ) : courses.length === 0 ? (
          /* Empty State */
          <EmptyState
            icon={BookOpen}
            title={t('courses.emptyTitle')}
            description={
              debouncedSearch || selectedLevel !== 'ALL' || selectedTier !== 'ALL'
                ? t('courses.emptyFilteredDesc')
                : t('courses.emptyDefaultDesc')
            }
            actionLabel={debouncedSearch || selectedLevel !== 'ALL' || selectedTier !== 'ALL' ? t('courses.resetFilters') : undefined}
            onAction={debouncedSearch || selectedLevel !== 'ALL' || selectedTier !== 'ALL' ? handleResetFilters : undefined}
          />
        ) : (
          /* Course Grid */
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {courses.map((course) => {
                const instructorName =
                  course.instructor?.display_name ||
                  course.instructor?.username ||
                  t('courses.verifiedEducator');
                const instructorInst =
                  course.instructor?.institution ||
                  course.instructor?.headline ||
                  t('common.appName');
                const coursePath = `/courses/${course.slug || course.id}`;
                const levelLabel =
                  course.level === 'BEGINNER'
                    ? t('courses.beginner')
                    : course.level === 'INTERMEDIATE'
                    ? t('courses.intermediate')
                    : course.level === 'ADVANCED'
                    ? t('courses.advanced')
                    : course.level;

                return (
                  <Card
                    key={course.id}
                    className="border-surface-border hover:border-primary/50 transition-all flex flex-col justify-between group hover:shadow-lg"
                  >
                    <CardHeader className="pb-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <Badge variant={course.tier === 'FREE' ? 'secondary' : 'tier'}>
                            {course.tier === 'FREE' ? t('courses.freeLabel') : t('courses.premiumTrack')}
                          </Badge>
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-surface-subtle text-foreground-secondary border border-surface-border/60">
                            {levelLabel}
                          </span>
                        </div>
                        <span
                          className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 dark:bg-surface-elevated dark:text-indigo-300 dark:border-indigo-500/20 uppercase"
                          title={`${t('courses.contentLanguage')}: ${course.language || 'en'}`}
                        >
                          {course.language || 'en'}
                        </span>
                      </div>
                      <CardTitle dir="auto" className="text-base text-foreground pt-2 leading-snug group-hover:text-primary transition-colors">
                        {course.title}
                      </CardTitle>
                      <CardDescription dir="auto" className="text-xs text-muted-foreground line-clamp-3">
                        {course.summary || course.description}
                      </CardDescription>
                    </CardHeader>

                    <CardContent className="space-y-3 pt-0">
                      {/* Instructor Information */}
                      <div className="flex items-center gap-2.5 pt-3 border-t border-surface-border/60">
                        <Avatar
                          name={instructorName}
                          src={course.instructor?.avatar_url || undefined}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-foreground truncate">
                            {instructorName}
                          </p>
                          <p className="text-[10px] text-muted-foreground truncate">
                            {instructorInst}
                          </p>
                        </div>
                      </div>

                      {/* Course Metadata Stats */}
                      <div className="grid grid-cols-3 gap-1 pt-2 text-[10px] text-muted-foreground border-t border-surface-border/40">
                        <span className="flex items-center gap-1 truncate" title={t('courses.enrolledCount', { count: course.enrolled_count })}>
                          <Users className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                          <span>{t('courses.enrolledCount', { count: course.enrolled_count })}</span>
                        </span>
                        <span className="flex items-center gap-1 justify-center truncate">
                          {course.rating > 0 ? (
                            <>
                              <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500 shrink-0" />
                              <span className="font-semibold text-foreground">{course.rating.toFixed(1)}</span>
                            </>
                          ) : (
                            <span className="text-muted-foreground">{t('courses.newTrack')}</span>
                          )}
                        </span>
                        <span className="flex items-center gap-1 justify-end font-mono text-foreground" dir="ltr">
                          {course.tier === 'FREE' || !course.price_cents ? (
                            <span className="text-emerald-700 dark:text-emerald-400 font-bold">{t('courses.freeLabel')}</span>
                          ) : (
                            formatMonetaryAmount(course.price_cents, 'USD', language)
                          )}
                        </span>
                      </div>
                    </CardContent>

                    <CardFooter className="pt-3 border-t border-surface-border/60">
                      <Link href={coursePath} className="w-full">
                        <Button size="sm" className="w-full" rightIcon={<ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />}>
                          {t('courses.viewSyllabus')}
                        </Button>
                      </Link>
                    </CardFooter>
                  </Card>
                );
              })}
            </div>

            {/* Pagination Controls */}
            {totalPages > 1 && (
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-6 border-t border-surface-border/60 text-xs text-muted-foreground">
                <span>
                  Showing {(page - 1) * limit + 1} to {Math.min(page * limit, total)} of {total} courses
                </span>
                <Pagination
                  currentPage={page}
                  totalPages={totalPages}
                  onPageChange={setPage}
                />
              </div>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
