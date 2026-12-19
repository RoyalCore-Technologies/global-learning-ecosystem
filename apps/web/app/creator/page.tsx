'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useToast } from '@/components/ui/toast';
import { Skeleton, EmptyState, ErrorState } from '@/components/ui/feedback';
import { apiClient, ApiError } from '@/lib/api-client';
import {
  getCreatorEarnings,
  formatMonetaryAmount,
  getCreatorPayoutRequests,
  createCreatorPayoutDraft,
  submitCreatorPayoutDraft,
  cancelCreatorPayoutRequest,
  type CreatorPayoutRequestRecord,
} from '@/lib/monetization';
import { useI18n } from '@/lib/i18n';
import {
  getSupabaseBrowserClient,
  isSupabaseBrowserConfigured,
} from '@/lib/supabase/client';
import type {
  Course,
  CourseModule,
  Lesson,
  CourseLevel,
  ContentTier,
  CreatorChannel,
  CreatorEarningsSummary,
  CreatorEligibilityEvaluation,
} from '@platform/types';
import { UserRole } from '@platform/types';
import {
  Video,
  PlusCircle,
  Users,
  DollarSign,
  FileText,
  ShieldCheck,
  Edit3,
  Trash2,
  Upload,
  BookOpen,
  Plus,
  Code2,
  ExternalLink,
  Radio,
  Lock,
  Clock,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';

function CreatorStudioContent() {
  const { language, t, formatDate } = useI18n();
  const searchParams = useSearchParams();
  const toast = useToast();
  const [currentUser, setCurrentUser] = useState<{ id: string; role: string; name: string } | null>(null);
  const [courses, setCourses] = useState<Course[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Tab Filter
  const [activeTab, setActiveTab] = useState<'ALL' | 'PUBLISHED' | 'DRAFT'>('ALL');

  // Creator Monetization State (M6.4)
  const [creatorEarnings, setCreatorEarnings] = useState<CreatorEarningsSummary | null>(null);
  const [isLoadingEarnings, setIsLoadingEarnings] = useState(false);
  const [earningsError, setEarningsError] = useState<string | null>(null);

  // Server-Authoritative Creator Eligibility State (P2.1)
  const [eligibility, setEligibility] = useState<CreatorEligibilityEvaluation | null>(null);
  const [isLoadingEligibility, setIsLoadingEligibility] = useState(false);
  const [isApplyModalOpen, setIsApplyModalOpen] = useState(false);
  const [applyRequestedRole, setApplyRequestedRole] = useState<'CREATOR' | 'EDUCATOR' | 'RESEARCHER'>('CREATOR');
  const [applyAffiliation, setApplyAffiliation] = useState('');
  const [applyPortfolioUrl, setApplyPortfolioUrl] = useState('');
  const [isSubmittingApply, setIsSubmittingApply] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);

  // Draft Payout Requests State (P2.4 — payouts remain sandbox/disabled until PSP onboarding)
  const [payoutRequests, setPayoutRequests] = useState<CreatorPayoutRequestRecord[]>([]);
  const [isLoadingPayouts, setIsLoadingPayouts] = useState(false);
  const [draftAmountMinor, setDraftAmountMinor] = useState('1000');
  const [draftCurrency, setDraftCurrency] = useState('USD');
  const [payoutActionError, setPayoutActionError] = useState<string | null>(null);
  const [payoutActionSuccess, setPayoutActionSuccess] = useState<string | null>(null);
  const [isMutatingPayout, setIsMutatingPayout] = useState(false);

  // New Course Modal State
  const [isNewCourseModalOpen, setIsNewCourseModalOpen] = useState(false);

  // Creator Channel State
  const [myChannel, setMyChannel] = useState<CreatorChannel | null>(null);
  const [isChannelModalOpen, setIsChannelModalOpen] = useState(false);
  const [channelName, setChannelName] = useState('');
  const [channelSlug, setChannelSlug] = useState('');
  const [channelDesc, setChannelDesc] = useState('');
  const [isSubmittingChannel, setIsSubmittingChannel] = useState(false);
  const [channelError, setChannelError] = useState<string | null>(null);
  const [courseTitle, setCourseTitle] = useState('');
  const [courseSlug, setCourseSlug] = useState('');
  const [courseSummary, setCourseSummary] = useState('');
  const [courseDescription, setCourseDescription] = useState('');
  const [courseLevel, setCourseLevel] = useState<CourseLevel>('BEGINNER');
  const [courseTier, setCourseTier] = useState<ContentTier>('FREE');
  const [coursePriceCents, setCoursePriceCents] = useState<number>(0);
  const [isPublishedInitial, setIsPublishedInitial] = useState(false);
  const [isSubmittingCourse, setIsSubmittingCourse] = useState(false);
  const [courseModalError, setCourseModalError] = useState<string | null>(null);

  // Syllabus Drawer / Editor State
  const [isSyllabusModalOpen, setIsSyllabusModalOpen] = useState(false);
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [isLoadingSyllabus, setIsLoadingSyllabus] = useState(false);
  const [syllabusError, setSyllabusError] = useState<string | null>(null);

  // Course Metadata Edit & Confirm Delete State
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editSummary, setEditSummary] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editLevel, setEditLevel] = useState<CourseLevel>('BEGINNER');
  const [editTier, setEditTier] = useState<ContentTier>('FREE');
  const [editPriceCents, setEditPriceCents] = useState<number>(0);
  const [isUpdatingCourse, setIsUpdatingCourse] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{
    type: 'course' | 'module' | 'lesson';
    id: string;
    title: string;
    description: string;
  } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // New Module Form State
  const [newModuleTitle, setNewModuleTitle] = useState('');
  const [isSubmittingModule, setIsSubmittingModule] = useState(false);

  // New Lesson Form State
  const [activeModuleForLesson, setActiveModuleForLesson] = useState<string | null>(null);
  const [newLessonTitle, setNewLessonTitle] = useState('');
  const [newLessonDuration, setNewLessonDuration] = useState<number>(30);
  const [newLessonIsPreview, setNewLessonIsPreview] = useState(false);
  const [newLessonContent, setNewLessonContent] = useState('');
  const [newLessonVideoUrl, setNewLessonVideoUrl] = useState('');
  const [newLessonCodeLang, setNewLessonCodeLang] = useState('rust');
  const [newLessonCodeStarter, setNewLessonCodeStarter] = useState('');
  const [newLessonCodeAssertions, setNewLessonCodeAssertions] = useState('');
  const [newLessonResourceUrl, setNewLessonResourceUrl] = useState('');
  const [isSubmittingLesson, setIsSubmittingLesson] = useState(false);

  // Load User Session
  useEffect(() => {
    async function loadUser() {
      if (!isSupabaseBrowserConfigured()) {
        return;
      }
      try {
        const supabase = getSupabaseBrowserClient();
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (session?.user) {
          const role = (session.user.app_metadata?.role as string) || 'STUDENT';
          const name =
            (session.user.user_metadata?.display_name as string) ||
            (session.user.user_metadata?.full_name as string) ||
            session.user.email?.split('@')[0] ||
            'Creator';
          setCurrentUser({ id: session.user.id, role, name });
        }
      } catch {
        // Guest user
      }
    }
    loadUser();
  }, []);

  // Fetch Courses for this Instructor
  const fetchInstructorCourses = useCallback(async (instructorId?: string) => {
    const id = instructorId || currentUser?.id;
    if (!id) return;

    setIsLoading(true);
    setError(null);

    try {
      const res = await apiClient<Course[]>(`courses?instructor_id=${id}&limit=50`);
      if (res.success && Array.isArray(res.data)) {
        setCourses(res.data);
      } else {
        setCourses([]);
      }
    } catch (err) {
      const apiErr = err as ApiError;
      setError(apiErr.message || 'Failed to load creator publications.');
    } finally {
      setIsLoading(false);
    }
  }, [currentUser]);

  // Fetch Creator Earnings: GET /api/v1/monetization/creator/earnings
  const fetchEarnings = useCallback(async () => {
    setIsLoadingEarnings(true);
    setIsLoadingPayouts(true);
    setEarningsError(null);
    try {
      const [res, draftsRes] = await Promise.allSettled([
        getCreatorEarnings(),
        getCreatorPayoutRequests(),
      ]);
      if (res.status === 'fulfilled' && res.value.success && res.value.data) {
        setCreatorEarnings(res.value.data);
      }
      if (draftsRes.status === 'fulfilled' && draftsRes.value.success && Array.isArray(draftsRes.value.data)) {
        setPayoutRequests(draftsRes.value.data);
      }
    } catch (err) {
      const apiErr = err as ApiError;
      if (apiErr.statusCode === 403) {
        setEarningsError('Financial metrics require verified creator or instructor credentials.');
      } else {
        setEarningsError(apiErr.message || 'Unable to retrieve financial metrics at this time.');
      }
    } finally {
      setIsLoadingEarnings(false);
      setIsLoadingPayouts(false);
    }
  }, []);

  // Fetch Server-Authoritative Creator Eligibility: GET /api/v1/creator/eligibility
  const fetchEligibility = useCallback(async () => {
    setIsLoadingEligibility(true);
    try {
      const res = await apiClient<CreatorEligibilityEvaluation>('creator/eligibility');
      if (res.success && res.data) {
        setEligibility(res.data);
        return res.data;
      }
    } catch {
      // Unauthenticated or API unavailable — leave fail-closed null state
    } finally {
      setIsLoadingEligibility(false);
    }
    return null;
  }, []);

  const handleApplyForVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmittingApply(true);
    setApplyError(null);
    try {
      const res = await apiClient<CreatorEligibilityEvaluation>('creator/eligibility/apply', {
        method: 'POST',
        body: JSON.stringify({
          requested_role: applyRequestedRole,
          affiliation: applyAffiliation.trim() || undefined,
          portfolio_url: applyPortfolioUrl.trim() || undefined,
        }),
      });
      if (res.success && res.data) {
        setEligibility(res.data);
        setIsApplyModalOpen(false);
        toast.success('Creator verification request submitted for administrative review.');
      }
    } catch (err) {
      const apiErr = err as ApiError;
      setApplyError(apiErr.message || 'Unable to submit creator verification request.');
    } finally {
      setIsSubmittingApply(false);
    }
  };

  // Fetch Creator's Channel
  const fetchMyChannel = useCallback(async () => {
    if (!currentUser?.id) return;
    try {
      const res = await apiClient<CreatorChannel[]>('channels?limit=50');
      if (res.success && Array.isArray(res.data)) {
        const found = res.data.find((ch) => ch.owner_id === currentUser.id);
        if (found) {
          setMyChannel(found);
          setChannelName(found.name);
          setChannelSlug(found.slug);
          setChannelDesc(found.description || '');
        }
      }
    } catch {
      // Channel lookup failed
    }
  }, [currentUser?.id]);

  useEffect(() => {
    if (currentUser?.id) {
      fetchInstructorCourses(currentUser.id);
      fetchMyChannel();

      void (async () => {
        const evalResult = await fetchEligibility();
        if (evalResult?.can_access_monetization_earnings) {
          fetchEarnings();
        }
      })();
    } else {
      setIsLoading(false);
    }
  }, [currentUser, fetchInstructorCourses, fetchMyChannel, fetchEligibility, fetchEarnings]);

  // Honor ?channel= query param for deep linking to Broadcast Channel management
  useEffect(() => {
    const channelParam = searchParams.get('channel');
    if (!channelParam || !currentUser) return;
    if (!myChannel || myChannel.slug === channelParam) {
      setIsChannelModalOpen(true);
    } else {
      setChannelError(
        `Channel "${channelParam}" is not owned by your creator studio; showing your active channel "${myChannel.slug}".`
      );
    }
  }, [searchParams, currentUser, myChannel]);

  // Create or Update Channel
  const handleSaveChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;

    setIsSubmittingChannel(true);
    setChannelError(null);

    try {
      if (myChannel) {
        // Update existing channel
        const res = await apiClient<CreatorChannel>(`channels/${myChannel.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            name: channelName.trim(),
            description: channelDesc.trim() || undefined,
          }),
        });
        if (res.success && res.data) {
          setMyChannel(res.data);
          setIsChannelModalOpen(false);
        }
      } else {
        // Create new channel
        const res = await apiClient<CreatorChannel>('channels', {
          method: 'POST',
          body: JSON.stringify({
            name: channelName.trim(),
            slug: channelSlug.trim() || undefined,
            description: channelDesc.trim() || undefined,
          }),
        });
        if (res.success && res.data) {
          setMyChannel(res.data);
          setIsChannelModalOpen(false);
        }
      }
    } catch (err) {
      const apiErr = err as ApiError;
      setChannelError(apiErr.message || 'Failed to save creator channel.');
    } finally {
      setIsSubmittingChannel(false);
    }
  };

  // Load Full Syllabus for Course Editor
  const openSyllabusEditor = async (courseId: string) => {
    setIsSyllabusModalOpen(true);
    setIsLoadingSyllabus(true);
    setSyllabusError(null);

    try {
      const res = await apiClient<Course>(`courses/${courseId}`);
      if (res.success && res.data) {
        setSelectedCourse(res.data);
      }
    } catch (err) {
      const apiErr = err as ApiError;
      setSyllabusError(apiErr.message || 'Failed to load course syllabus.');
    } finally {
      setIsLoadingSyllabus(false);
    }
  };

  // Create New Course: POST /api/v1/courses
  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;

    setIsSubmittingCourse(true);
    setCourseModalError(null);

    try {
      const res = await apiClient<Course>('courses', {
        method: 'POST',
        body: JSON.stringify({
          title: courseTitle.trim(),
          slug: courseSlug.trim() || undefined,
          summary: courseSummary.trim() || undefined,
          description: courseDescription.trim(),
          level: courseLevel,
          tier: courseTier,
          price_cents: courseTier === 'PREMIUM' ? coursePriceCents : 0,
          is_published: isPublishedInitial,
        }),
      });

      if (res.success && res.data) {
        setIsNewCourseModalOpen(false);
        setCourseTitle('');
        setCourseSlug('');
        setCourseSummary('');
        setCourseDescription('');
        setCoursePriceCents(0);
        await fetchInstructorCourses(currentUser.id);
      }
    } catch (err) {
      const apiErr = err as ApiError;
      setCourseModalError(apiErr.message || 'Failed to create course track.');
    } finally {
      setIsSubmittingCourse(false);
    }
  };

  // Toggle Publish Status: PATCH /api/v1/courses/:id
  const handleTogglePublish = async (course: Course) => {
    try {
      const res = await apiClient<Course>(`courses/${course.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          is_published: !course.is_published,
        }),
      });

      if (res.success) {
        setCourses((prev) =>
          prev.map((c) => (c.id === course.id ? { ...c, is_published: !c.is_published } : c))
        );
        if (selectedCourse?.id === course.id) {
          setSelectedCourse((prev) => (prev ? { ...prev, is_published: !prev.is_published } : null));
        }
        toast.success(!course.is_published ? 'Course published to catalog.' : 'Course moved to draft.');
      }
    } catch (err) {
      const apiErr = err as ApiError;
      toast.error(`Failed to update publication status: ${apiErr.message}`);
    }
  };

  // Open Course Metadata Edit Dialog
  const openEditCourse = (course: Course) => {
    setEditingCourse(course);
    setEditTitle(course.title);
    setEditSummary(course.summary || '');
    setEditDescription(course.description || '');
    setEditLevel(course.level);
    setEditTier(course.tier);
    setEditPriceCents(course.price_cents || 0);
  };

  // Save Updated Course Metadata: PATCH /api/v1/courses/:id
  const handleUpdateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCourse || !editTitle.trim()) return;
    setIsUpdatingCourse(true);
    try {
      const res = await apiClient<Course>(`courses/${editingCourse.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: editTitle.trim(),
          summary: editSummary.trim() || undefined,
          description: editDescription.trim(),
          level: editLevel,
          tier: editTier,
          price_cents: editTier === 'PREMIUM' ? editPriceCents : 0,
        }),
      });
      if (res.success && res.data) {
        setCourses((prev) => prev.map((c) => (c.id === editingCourse.id ? { ...c, ...res.data } : c)));
        setEditingCourse(null);
        toast.success('Course details updated.');
      }
    } catch (err) {
      const apiErr = err as ApiError;
      toast.error(`Failed to update course: ${apiErr.message}`);
    } finally {
      setIsUpdatingCourse(false);
    }
  };

  // Add Module to Course: POST /api/v1/courses/:id/modules
  const handleAddModule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourse || !newModuleTitle.trim()) return;

    setIsSubmittingModule(true);
    try {
      const res = await apiClient<CourseModule>(`courses/${selectedCourse.id}/modules`, {
        method: 'POST',
        body: JSON.stringify({
          title: newModuleTitle.trim(),
        }),
      });

      if (res.success && res.data) {
        setNewModuleTitle('');
        toast.success('Syllabus module added.');
        // Refresh syllabus
        const updatedCourse = await apiClient<Course>(`courses/${selectedCourse.id}`);
        if (updatedCourse.success && updatedCourse.data) {
          setSelectedCourse(updatedCourse.data);
        }
      }
    } catch (err) {
      const apiErr = err as ApiError;
      toast.error(`Failed to add module: ${apiErr.message}`);
    } finally {
      setIsSubmittingModule(false);
    }
  };

  // Add Lesson to Module: POST /api/v1/modules/:id/lessons
  const handleAddLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourse || !activeModuleForLesson || !newLessonTitle.trim()) return;

    setIsSubmittingLesson(true);
    try {
      const res = await apiClient<Lesson>(`modules/${activeModuleForLesson}/lessons`, {
        method: 'POST',
        body: JSON.stringify({
          title: newLessonTitle.trim(),
          duration_minutes: newLessonDuration,
          is_preview: newLessonIsPreview,
          content: newLessonContent.trim(),
          video_url: newLessonVideoUrl.trim() || undefined,
          code_lab: newLessonCodeStarter.trim()
            ? {
                language: newLessonCodeLang,
                starter_code: newLessonCodeStarter.trim(),
                filename: `solution.${newLessonCodeLang === 'rust' ? 'rs' : newLessonCodeLang === 'python' ? 'py' : 'ts'}`,
                test_assertions: newLessonCodeAssertions.trim() || undefined,
              }
            : undefined,
          resources: newLessonResourceUrl.trim()
            ? [
                {
                  title: `${newLessonTitle.trim()} Slides & Materials`,
                  url: newLessonResourceUrl.trim(),
                  type: 'SLIDES' as const,
                },
              ]
            : undefined,
        }),
      });

      if (res.success && res.data) {
        setActiveModuleForLesson(null);
        setNewLessonTitle('');
        setNewLessonContent('');
        setNewLessonVideoUrl('');
        setNewLessonCodeStarter('');
        setNewLessonCodeAssertions('');
        setNewLessonResourceUrl('');
        toast.success('Lesson added to module.');
        // Refresh syllabus
        const updatedCourse = await apiClient<Course>(`courses/${selectedCourse.id}`);
        if (updatedCourse.success && updatedCourse.data) {
          setSelectedCourse(updatedCourse.data);
        }
      }
    } catch (err) {
      const apiErr = err as ApiError;
      toast.error(`Failed to add lesson: ${apiErr.message}`);
    } finally {
      setIsSubmittingLesson(false);
    }
  };

  // Request Confirmation for Course / Module / Lesson Deletion
  const handleDeleteCourse = (courseId: string) => {
    setPendingDelete({
      type: 'course',
      id: courseId,
      title: 'Delete Course Track?',
      description: 'Are you sure you want to delete this course and its entire syllabus? This action cannot be undone.',
    });
  };

  const handleDeleteModule = (moduleId: string) => {
    if (!selectedCourse) return;
    setPendingDelete({
      type: 'module',
      id: moduleId,
      title: 'Delete Syllabus Module?',
      description: 'Delete this module and all of its associated lessons? This action cannot be undone.',
    });
  };

  const handleDeleteLesson = (lessonId: string) => {
    if (!selectedCourse) return;
    setPendingDelete({
      type: 'lesson',
      id: lessonId,
      title: 'Delete Lesson?',
      description: 'Remove this lecture from the syllabus? This action cannot be undone.',
    });
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setIsDeleting(true);
    try {
      if (pendingDelete.type === 'course') {
        await apiClient(`courses/${pendingDelete.id}`, { method: 'DELETE' });
        setCourses((prev) => prev.filter((c) => c.id !== pendingDelete.id));
        if (selectedCourse?.id === pendingDelete.id) {
          setIsSyllabusModalOpen(false);
          setSelectedCourse(null);
        }
        toast.success('Course deleted.');
      } else if (pendingDelete.type === 'module' && selectedCourse) {
        await apiClient(`modules/${pendingDelete.id}`, { method: 'DELETE' });
        const updated = await apiClient<Course>(`courses/${selectedCourse.id}`);
        if (updated.success && updated.data) {
          setSelectedCourse(updated.data);
        }
        if (currentUser?.id) {
          fetchInstructorCourses(currentUser.id);
        }
        toast.success('Module deleted.');
      } else if (pendingDelete.type === 'lesson' && selectedCourse) {
        await apiClient(`lessons/${pendingDelete.id}`, { method: 'DELETE' });
        const updated = await apiClient<Course>(`courses/${selectedCourse.id}`);
        if (updated.success && updated.data) {
          setSelectedCourse(updated.data);
        }
        if (currentUser?.id) {
          fetchInstructorCourses(currentUser.id);
        }
        toast.success('Lesson deleted.');
      }
      setPendingDelete(null);
    } catch (err) {
      const apiErr = err as ApiError;
      toast.error(`Failed to delete ${pendingDelete.type}: ${apiErr.message}`);
    } finally {
      setIsDeleting(false);
    }
  };

  // Filter Courses based on Tab
  const filteredCourses = courses.filter((c) => {
    if (activeTab === 'PUBLISHED') return c.is_published;
    if (activeTab === 'DRAFT') return !c.is_published;
    return true;
  });

  // Calculate Real Instructor Stats
  const totalStudents = courses.reduce((sum, c) => sum + (c.enrolled_count || 0), 0);
  const publishedCount = courses.filter((c) => c.is_published).length;
  const ratedCourses = courses.filter((c) => c.rating > 0);
  const avgRating =
    ratedCourses.length > 0
      ? (ratedCourses.reduce((sum, c) => sum + Number(c.rating), 0) / ratedCourses.length).toFixed(1)
      : '—';

  const effectiveRole = eligibility?.role || currentUser?.role;
  const isInstructorRole =
    effectiveRole &&
    ([UserRole.EDUCATOR, UserRole.CREATOR, UserRole.RESEARCHER, UserRole.ADMIN] as string[]).includes(
      effectiveRole
    );
  const canPublishPaidCourses = eligibility?.can_publish_paid_courses ?? false;
  const canApplyForVerification =
    eligibility != null &&
    eligibility.age_bracket === 'ADULT' &&
    !eligibility.restriction_codes.includes('AGE_ASSURANCE_INSUFFICIENT') &&
    !eligibility.restriction_codes.includes('ACCOUNT_BANNED') &&
    !eligibility.restriction_codes.includes('ACCOUNT_TOMBSTONED') &&
    (eligibility.verification_status === 'NONE' || eligibility.verification_status === 'REJECTED');

  return (
    <AppShell>
      <div className="space-y-8 max-w-6xl mx-auto pb-16">
        {/* Creator Studio Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-surface-border/60">
          <div>
            <h1 className="text-2xl font-bold text-foreground tracking-tight flex items-center gap-2">
              <Video className="w-6 h-6 text-amber-400" /> {t('creator.studioTitle')}
            </h1>
            <p className="text-xs text-muted-foreground mt-1">
              {t('creator.studioSubtitle')}
            </p>
          </div>
          <div className="flex items-center gap-3">
            {isInstructorRole && (
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<Radio className="w-3.5 h-3.5" />}
                onClick={() => setIsChannelModalOpen(true)}
              >
                {myChannel ? 'Manage Channel' : 'Establish Channel'}
              </Button>
            )}
            <Button
              size="sm"
              variant="primary"
              leftIcon={<PlusCircle className="w-3.5 h-3.5" />}
              onClick={() => setIsNewCourseModalOpen(true)}
            >
              {t('creator.createCourseBtn')}
            </Button>
          </div>
        </div>

        {/* Server-Authoritative Creator Eligibility & Safeguarding Card */}
        {currentUser && (
          <Card variant="elevated" className="p-5 border-surface-border space-y-3" data-testid="creator-eligibility-card">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                {eligibility?.overall_status === 'ELIGIBLE' ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                ) : eligibility?.overall_status === 'PENDING_VERIFICATION' ? (
                  <Clock className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                ) : eligibility?.overall_status === 'RESTRICTED_AGE' || eligibility?.overall_status === 'ACCOUNT_RESTRICTED' ? (
                  <AlertTriangle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
                ) : (
                  <ShieldCheck className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                )}
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-bold text-foreground">Creator Eligibility &amp; Academic Verification</h2>
                    {eligibility && (
                      <>
                        <Badge
                          variant={
                            eligibility.verification_status === 'VERIFIED'
                              ? 'success'
                              : eligibility.verification_status === 'PENDING'
                              ? 'warning'
                              : eligibility.verification_status === 'REJECTED'
                              ? 'danger'
                              : 'outline'
                          }
                          className="text-[10px]"
                        >
                          Verification: {eligibility.verification_status}
                        </Badge>
                        <Badge variant="secondary" className="text-[10px]">
                          Age Group: {eligibility.age_bracket}
                        </Badge>
                        <Badge
                          variant={eligibility.can_receive_payouts ? 'success' : 'outline'}
                          className="text-[10px]"
                        >
                          {eligibility.can_receive_payouts ? 'Payouts Enabled' : 'Payouts Locked'}
                        </Badge>
                      </>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {isLoadingEligibility
                      ? 'Evaluating creator verification, age assurance, and payout eligibility...'
                      : eligibility?.summary_message ||
                        'Course authoring and monetization are verified server-side. Free educational tracks remain separated from adult commercial monetization.'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {canApplyForVerification && (
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => {
                      setApplyError(null);
                      setIsApplyModalOpen(true);
                    }}
                  >
                    Apply for Academic Verification
                  </Button>
                )}
                {eligibility?.overall_status === 'RESTRICTED_AGE' && (
                  <Link href="/profile/safety">
                    <Button size="sm" variant="outline">
                      Safety &amp; Age Settings
                    </Button>
                  </Link>
                )}
              </div>
            </div>

            {eligibility && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-surface-border/60 text-[11px]">
                <div className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-surface-subtle">
                  <span className="text-muted-foreground">Free Educational Tracks</span>
                  <span className={eligibility.can_author_educational_content ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-rose-500 font-semibold'}>
                    {eligibility.can_author_educational_content ? 'Allowed' : 'Restricted'}
                  </span>
                </div>
                <div className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-surface-subtle">
                  <span className="text-muted-foreground">Paid Course Monetization</span>
                  <span className={eligibility.can_publish_paid_courses ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-amber-600 dark:text-amber-400 font-semibold'}>
                    {eligibility.can_publish_paid_courses ? 'Eligible' : 'Locked'}
                  </span>
                </div>
                <div className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-surface-subtle">
                  <span className="text-muted-foreground">Live Payout Disbursements</span>
                  <span className="text-muted-foreground font-semibold flex items-center gap-1">
                    <Lock className="w-3 h-3" />
                    {eligibility.can_receive_payouts ? 'Active' : 'Not Onboarded'}
                  </span>
                </div>
              </div>
            )}
          </Card>
        )}

        {/* Real Creator Analytics Metrics Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card variant="elevated" className="p-5 space-y-2 border-surface-border">
            <span className="text-xs text-muted-foreground flex items-center gap-1.5">
              <Users className="w-4 h-4 text-primary" /> {t('creator.activeStudents')}
            </span>
            <p className="text-2xl font-bold text-foreground">{totalStudents.toLocaleString()}</p>
            <p className="text-[11px] text-muted-foreground">Across all published tracks</p>
          </Card>

          <Card variant="elevated" className="p-5 space-y-2 border-surface-border">
            <span className="text-xs text-muted-foreground flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400" /> Average Track Rating
            </span>
            <p className="text-2xl font-bold text-emerald-400 font-mono">
              {avgRating !== '—' ? `${avgRating} ★` : '—'}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {ratedCourses.length} rated tracks
            </p>
          </Card>

          <Card variant="elevated" className="p-5 space-y-2 border-surface-border">
            <span className="text-xs text-muted-foreground flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-cyan-600 dark:text-cyan-400" /> {t('creator.publishedCourses')}
            </span>
            <p className="text-2xl font-bold text-foreground">{courses.length}</p>
            <p className="text-[11px] text-muted-foreground">{publishedCount} Published • {courses.length - publishedCount} Drafts</p>
          </Card>

          <Card variant="elevated" className="p-5 space-y-2 border-surface-border">
            <span className="text-xs text-muted-foreground flex items-center gap-1.5">
              <DollarSign className="w-4 h-4 text-emerald-400" /> {t('creator.tabsEarnings')} (85%)
            </span>
            <p className="text-2xl font-bold text-emerald-400 font-mono">
              {formatMonetaryAmount(creatorEarnings?.total_net_cents || 0, 'USD', language)}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {t('creator.totalRevenue')}: {formatMonetaryAmount(creatorEarnings?.total_gross_cents || 0, 'USD', language)}
            </p>
          </Card>
        </div>

        {/* Creator Financials & Payouts Breakdown (M6.4) */}
        {(isInstructorRole || eligibility?.can_access_monetization_earnings) && (
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-surface-border/60">
              <div>
                <h2 className="text-lg font-bold text-foreground tracking-tight flex items-center gap-2">
                  <DollarSign className="w-5 h-5 text-emerald-400" /> Monetization &amp; Revenue Analytics
                </h2>
                <p className="text-xs text-muted-foreground">
                  Authoritative financial accounting under PLATFORM_REVENUE_SPLIT (85% Creator / 15% Platform).
                </p>
              </div>
              {eligibility?.can_access_monetization_earnings && (
                <Button
                  size="sm"
                  variant="ghost"
                  isLoading={isLoadingEarnings}
                  onClick={fetchEarnings}
                >
                  Refresh Earnings
                </Button>
              )}
            </div>

            {eligibility && !eligibility.can_access_monetization_earnings ? (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 dark:bg-amber-950/30 dark:border-amber-500/30 dark:text-amber-200 text-xs flex items-start gap-2.5">
                <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Monetization &amp; Earnings Locked</p>
                  <p className="mt-0.5 opacity-90">{eligibility.summary_message}</p>
                </div>
              </div>
            ) : (
              <>
                {earningsError && (
                  <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 dark:bg-amber-950/30 dark:border-amber-500/30 dark:text-amber-200 text-xs">
                    {earningsError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <Card variant="default" className="p-4 space-y-1.5 border-surface-border/70">
                    <span className="text-[11px] text-muted-foreground">{t('creator.totalRevenue')}</span>
                    <p className="text-xl font-bold text-foreground font-mono">
                      {formatMonetaryAmount(creatorEarnings?.total_gross_cents || 0, creatorEarnings?.currency || 'USD', language)}
                    </p>
                    <p className="text-[10px] text-muted-foreground">100% Student transactions</p>
                  </Card>

                  <Card variant="default" className="p-4 space-y-1.5 border-surface-border/70">
                    <span className="text-[11px] text-muted-foreground">Platform Infrastructure (15%)</span>
                    <p className="text-xl font-bold text-foreground-secondary font-mono">
                      {formatMonetaryAmount(creatorEarnings?.total_platform_fee_cents || 0, creatorEarnings?.currency || 'USD', language)}
                    </p>
                    <p className="text-[10px] text-muted-foreground">Hosting, AI compute &amp; streaming</p>
                  </Card>

                  <Card variant="default" className="p-4 space-y-1.5 border-surface-border/70">
                    <span className="text-[11px] text-muted-foreground">Available Ledger Balance</span>
                    <p className={`text-xl font-bold font-mono ${(creatorEarnings?.available_balance_cents || 0) < 0 ? 'text-rose-500' : 'text-emerald-400'}`}>
                      {formatMonetaryAmount(creatorEarnings?.available_balance_cents || 0, creatorEarnings?.currency || 'USD', language)}
                    </p>
                    <p className="text-[10px] text-amber-600 dark:text-amber-300">
                      {eligibility?.can_receive_payouts && creatorEarnings?.can_receive_payouts
                        ? 'Eligible for scheduled payout'
                        : 'Ledger availability does not authorize payouts until provider onboarding completes'}
                    </p>
                  </Card>

                  <Card variant="default" className="p-4 space-y-1.5 border-surface-border/70">
                    <span className="text-[11px] text-muted-foreground">Pending Settlement (T+N) &amp; Holds</span>
                    <p className="text-xl font-bold text-foreground font-mono">
                      {formatMonetaryAmount(
                        (creatorEarnings?.pending_settlement_cents || 0) + (creatorEarnings?.held_balance_cents || 0),
                        creatorEarnings?.currency || 'USD',
                        language
                      )}
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      Reversed: {formatMonetaryAmount(creatorEarnings?.reversed_amount_cents || 0, creatorEarnings?.currency || 'USD', language)} &bull; Paid:{' '}
                      {formatMonetaryAmount(creatorEarnings?.lifetime_paid_cents || 0, creatorEarnings?.currency || 'USD', language)}
                    </p>
                  </Card>
                </div>

                {creatorEarnings?.balances_by_currency && creatorEarnings.balances_by_currency.length > 0 && (
                  <Card variant="default" className="p-4 border-surface-border/70 space-y-2">
                    <h3 className="text-xs font-semibold text-foreground uppercase tracking-wider">
                      Per-Currency Ledger Breakdown (No Cross-Currency Mixing)
                    </h3>
                    <div className="overflow-x-auto">
                      <table className="w-full text-start text-xs">
                        <thead>
                          <tr className="border-b border-surface-border text-muted-foreground">
                            <th className="py-1.5">Currency</th>
                            <th className="py-1.5">Gross</th>
                            <th className="py-1.5">Pending T+N</th>
                            <th className="py-1.5">Held</th>
                            <th className="py-1.5">Reversed</th>
                            <th className="py-1.5">Settled Available</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-surface-border/40 font-mono">
                          {creatorEarnings.balances_by_currency.map((b) => (
                            <tr key={b.currency}>
                              <td className="py-1.5 font-semibold">{b.currency}</td>
                              <td className="py-1.5">{formatMonetaryAmount(b.gross_minor_units, b.currency, language)}</td>
                              <td className="py-1.5">{formatMonetaryAmount(b.pending_settlement_minor_units, b.currency, language)}</td>
                              <td className="py-1.5">{formatMonetaryAmount(b.held_minor_units, b.currency, language)}</td>
                              <td className="py-1.5">{formatMonetaryAmount(b.reversed_minor_units, b.currency, language)}</td>
                              <td className={`py-1.5 ${b.available_balance_minor_units < 0 ? 'text-rose-500' : 'text-emerald-500'}`}>
                                {formatMonetaryAmount(b.available_balance_minor_units, b.currency, language)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </Card>
                )}
              </>
            )}

            {/* Payout Records Table */}
            <Card variant="elevated" className="p-5 border-surface-border space-y-3">
              <h3 className="text-xs font-bold text-foreground uppercase tracking-wider">
                Recent Disbursals &amp; Payout Records
              </h3>
              {creatorEarnings?.payout_records && creatorEarnings.payout_records.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-start text-xs">
                    <thead>
                      <tr className="border-b border-surface-border text-muted-foreground">
                        <th className="py-2">Payout ID</th>
                        <th className="py-2">Amount</th>
                        <th className="py-2">Status</th>
                        <th className="py-2">Initiated</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-surface-border/40 text-foreground">
                      {creatorEarnings.payout_records.map((p) => (
                        <tr key={p.id}>
                          <td className="py-2 font-mono text-[11px] text-muted-foreground">{p.id}</td>
                          <td className="py-2 font-mono font-medium text-foreground">
                            {formatMonetaryAmount(p.amount_cents, p.currency, language)}
                          </td>
                          <td className="py-2">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase ${
                                p.status === 'PAID'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-400 dark:border-emerald-500/30'
                                  : p.status === 'PENDING'
                                  ? 'bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-400 dark:border-amber-500/30'
                                  : 'bg-surface-subtle text-foreground-secondary border border-surface-border'
                              }`}
                            >
                              {p.status}
                            </span>
                          </td>
                          <td className="py-2 text-muted-foreground text-[11px]">
                            {formatDate(p.created_at)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground italic py-2">
                  No previous disbursals recorded. Available earnings accumulate automatically towards the next scheduled settlement cycle.
                </p>
              )}
            </Card>

            {/* Draft Payout Requests (Sandbox / Server-Authoritative) */}
            <Card variant="elevated" className="p-5 border-surface-border space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold text-foreground uppercase tracking-wider">
                    Draft Payout Requests
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {eligibility?.can_receive_payouts
                      ? 'Create, submit, or cancel payout drafts.'
                      : 'Payouts remain locked (can_receive_payouts=false) until provider, KYC, and tax onboarding complete.'}
                  </p>
                </div>
                <Badge variant="outline">Sandbox Mode</Badge>
              </div>

              <form
                className="flex flex-wrap items-end gap-3"
                onSubmit={async (e) => {
                  e.preventDefault();
                  setPayoutActionError(null);
                  setPayoutActionSuccess(null);
                  const parsedAmount = Number.parseInt(draftAmountMinor, 10);
                  if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
                    setPayoutActionError('Enter a valid positive minor-unit amount.');
                    return;
                  }
                  setIsMutatingPayout(true);
                  try {
                    const created = await createCreatorPayoutDraft({
                      amountMinor: parsedAmount,
                      currency: draftCurrency.trim().toUpperCase() || 'USD',
                    });
                    if (created.success && created.data) {
                      setPayoutRequests((prev) => [created.data!, ...prev]);
                      setPayoutActionSuccess('Draft payout request created.');
                    }
                  } catch (err) {
                    setPayoutActionError(
                      err instanceof Error ? err.message : 'Unable to create draft payout request.'
                    );
                  } finally {
                    setIsMutatingPayout(false);
                  }
                }}
              >
                <div>
                  <label htmlFor="draft-amount-minor" className="block text-[11px] text-muted-foreground mb-1">
                    Amount (minor units)
                  </label>
                  <input
                    id="draft-amount-minor"
                    type="number"
                    min={1}
                    value={draftAmountMinor}
                    onChange={(e) => setDraftAmountMinor(e.target.value)}
                    className="w-36 rounded-lg border border-surface-border bg-background px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="draft-currency" className="block text-[11px] text-muted-foreground mb-1">
                    Currency
                  </label>
                  <input
                    id="draft-currency"
                    type="text"
                    maxLength={3}
                    value={draftCurrency}
                    onChange={(e) => setDraftCurrency(e.target.value.toUpperCase())}
                    className="w-24 rounded-lg border border-surface-border bg-background px-3 py-1.5 text-xs font-mono"
                  />
                </div>
                <Button type="submit" size="sm" variant="outline" isLoading={isMutatingPayout}>
                  Save Draft Request
                </Button>
              </form>

              {payoutActionError && (
                <p role="alert" className="text-xs text-rose-500">
                  {payoutActionError}
                </p>
              )}
              {payoutActionSuccess && (
                <p role="status" className="text-xs text-emerald-600 dark:text-emerald-400">
                  {payoutActionSuccess}
                </p>
              )}

              {isLoadingPayouts ? (
                <p className="text-xs text-muted-foreground">Loading payout requests…</p>
              ) : payoutRequests.length === 0 ? (
                <p className="text-xs text-muted-foreground italic">
                  No draft or submitted payout requests yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {payoutRequests.map((req) => (
                    <div
                      key={req.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-surface-border px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-[11px] text-muted-foreground">{req.id}</span>
                        <span className="font-mono font-semibold">
                          {formatMonetaryAmount(req.amount_minor, req.currency, language)}
                        </span>
                        <Badge variant="outline">{req.status}</Badge>
                      </div>
                      <div className="flex items-center gap-2">
                        {req.status === 'DRAFT' && (
                          <Button
                            type="button"
                            size="sm"
                            variant="primary"
                            disabled={isMutatingPayout || !eligibility?.can_receive_payouts}
                            onClick={async () => {
                              setPayoutActionError(null);
                              setPayoutActionSuccess(null);
                              setIsMutatingPayout(true);
                              try {
                                const res = await submitCreatorPayoutDraft(req.id);
                                if (res.success && res.data) {
                                  setPayoutRequests((prev) =>
                                    prev.map((item) => (item.id === req.id ? res.data! : item))
                                  );
                                  setPayoutActionSuccess('Payout draft submitted.');
                                }
                              } catch (err) {
                                setPayoutActionError(
                                  err instanceof Error ? err.message : 'Unable to submit payout draft.'
                                );
                              } finally {
                                setIsMutatingPayout(false);
                              }
                            }}
                          >
                            Submit
                          </Button>
                        )}
                        {(req.status === 'DRAFT' || req.status === 'PENDING' || req.status === 'SUBMITTED') && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isMutatingPayout}
                            onClick={async () => {
                              setPayoutActionError(null);
                              setPayoutActionSuccess(null);
                              setIsMutatingPayout(true);
                              try {
                                const res = await cancelCreatorPayoutRequest(req.id);
                                if (res.success && res.data) {
                                  setPayoutRequests((prev) =>
                                    prev.map((item) => (item.id === req.id ? res.data! : item))
                                  );
                                  setPayoutActionSuccess('Payout request cancelled.');
                                }
                              } catch (err) {
                                setPayoutActionError(
                                  err instanceof Error ? err.message : 'Unable to cancel payout request.'
                                );
                              } finally {
                                setIsMutatingPayout(false);
                              }
                            }}
                          >
                            Cancel
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        )}

        {/* Content Management Table (Real Backend Courses) */}
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-surface-border/60">
            <div>
              <h2 className="text-lg font-bold text-foreground tracking-tight flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-primary" /> Course Tracks &amp; Syllabus Manager
              </h2>
              <p className="text-xs text-muted-foreground">
                Author and manage your verified academic tracks, curriculum modules, and interactive lectures.
              </p>
            </div>

            {/* Filter Tabs */}
            <div className="flex items-center gap-1.5 p-1 bg-surface-elevated/60 rounded-xl border border-surface-border text-xs">
              {(['ALL', 'PUBLISHED', 'DRAFT'] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`px-3 py-1.5 rounded-lg font-medium transition-all ${
                    activeTab === tab
                      ? 'bg-primary text-white shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {tab === 'ALL'
                    ? `All (${courses.length})`
                    : tab === 'PUBLISHED'
                    ? `${t('creator.tabsCourses')} (${publishedCount})`
                    : `Drafts (${courses.length - publishedCount})`}
                </button>
              ))}
            </div>
          </div>

          {isLoading ? (
            <div className="p-8 text-center space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : error ? (
            <ErrorState title="Failed to Load Courses" message={error} onRetry={() => fetchInstructorCourses()} />
          ) : filteredCourses.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title={activeTab === 'ALL' ? 'No Course Tracks Yet' : `No ${activeTab.toLowerCase()} courses`}
              description="Create a structured course track with milestone modules, verifiable code labs, and certified lectures."
              actionLabel="Create First Track"
              onAction={() => setIsNewCourseModalOpen(true)}
            />
          ) : (
            <div className="rounded-2xl border border-surface-border overflow-hidden bg-surface-card/60 shadow-lg">
              <div className="overflow-x-auto">
                <table className="w-full text-start text-xs">
                  <thead className="bg-surface-elevated/70 text-muted-foreground font-semibold border-b border-surface-border/70 uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="py-3.5 px-4">Title &amp; Tier</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-4">Level</th>
                      <th className="py-3.5 px-4">Enrolled</th>
                      <th className="py-3.5 px-4">Rating</th>
                      <th className="py-3.5 px-4 text-end">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-surface-border/50 text-foreground">
                    {filteredCourses.map((c) => (
                      <tr key={c.id} className="hover:bg-surface-elevated/40 transition-colors group">
                        <td className="py-3.5 px-4 max-w-sm">
                          <p className="font-semibold text-foreground group-hover:text-primary transition-colors line-clamp-1">
                            {c.title}
                          </p>
                          <div className="flex items-center gap-2 mt-0.5">
                            <span className="text-[10px] font-mono text-muted-foreground">
                              {c.tier === 'FREE' ? 'Free Track' : formatMonetaryAmount(c.price_cents || 0, 'USD', language)}
                            </span>
                            <span className="text-muted-foreground">•</span>
                            <span className="text-[10px] font-mono text-primary">
                              /{c.slug}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <Badge variant={c.is_published ? 'success' : 'secondary'}>
                            {c.is_published ? 'Published' : 'Draft'}
                          </Badge>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-foreground-secondary">
                          {c.level}
                        </td>
                        <td className="py-3.5 px-4 font-mono text-foreground-secondary">
                          {c.enrolled_count} students
                        </td>
                        <td className="py-3.5 px-4 font-mono">
                          {c.rating > 0 ? (
                            <span className="text-amber-400">{Number(c.rating).toFixed(1)} ★</span>
                          ) : (
                            <span className="text-muted-foreground">Unrated</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-end">
                          <div className="flex items-center justify-end gap-2">
                            <Button
                              size="sm"
                              variant="secondary"
                              className="h-7 text-xs px-2.5"
                              onClick={() => openSyllabusEditor(c.id)}
                            >
                              Manage Syllabus
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 text-xs px-2"
                              title="Edit course metadata"
                              aria-label={`Edit metadata for ${c.title}`}
                              onClick={() => openEditCourse(c)}
                            >
                              <Edit3 className="w-3.5 h-3.5 text-muted-foreground" />
                            </Button>
                            <Button
                              size="sm"
                              variant={c.is_published ? 'outline' : 'primary'}
                              className="h-7 text-xs px-2.5"
                              onClick={() => handleTogglePublish(c)}
                            >
                              {c.is_published ? 'Unpublish' : 'Publish'}
                            </Button>
                            <Link href={`/courses/${c.slug || c.id}`}>
                              <Button size="sm" variant="ghost" className="h-7 text-xs px-2" aria-label={`Open course ${c.title}`}>
                                <ExternalLink className="w-3.5 h-3.5 text-muted-foreground" />
                              </Button>
                            </Link>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 text-xs px-2 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                              aria-label={`Delete course ${c.title}`}
                              onClick={() => handleDeleteCourse(c.id)}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Modal 1: Create New Course Track */}
        <Dialog
          isOpen={isNewCourseModalOpen}
          onClose={() => setIsNewCourseModalOpen(false)}
          title="Create New Structured Course Track"
          description="Author a certified academic course with syllabus modules, interactive code labs, and verifiable lectures."
          maxWidth="lg"
        >
          <form onSubmit={handleCreateCourse} className="space-y-4 pt-1">
            {courseModalError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-500/30 dark:text-rose-200 text-xs">
                {courseModalError}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-foreground-secondary mb-1">
                Course Title *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Distributed Systems Architecture: Consensus & Consistency"
                value={courseTitle}
                onChange={(e) => setCourseTitle(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-surface-subtle border border-surface-border text-xs text-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground-secondary mb-1">
                Custom URL Slug (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. distributed-consensus-architecture"
                value={courseSlug}
                onChange={(e) => setCourseSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                className="w-full px-3.5 py-2 rounded-xl bg-surface-subtle border border-surface-border text-xs font-mono text-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-foreground-secondary mb-1">
                  Difficulty Level
                </label>
                <select
                  value={courseLevel}
                  onChange={(e) => setCourseLevel(e.target.value as CourseLevel)}
                  className="w-full px-3 py-2 rounded-xl bg-surface-subtle border border-surface-border text-xs text-foreground focus:outline-none focus:border-primary"
                >
                  <option value="BEGINNER">Beginner</option>
                  <option value="INTERMEDIATE">Intermediate</option>
                  <option value="ADVANCED">Advanced</option>
                  <option value="ALL_LEVELS">All Levels</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground-secondary mb-1">
                  Pricing Tier
                </label>
                <select
                  value={courseTier}
                  onChange={(e) => setCourseTier(e.target.value as ContentTier)}
                  className="w-full px-3 py-2 rounded-xl bg-surface-subtle border border-surface-border text-xs text-foreground focus:outline-none focus:border-primary"
                >
                  <option value="FREE">Free Track</option>
                  <option value="PREMIUM" disabled={!canPublishPaidCourses}>
                    {canPublishPaidCourses
                      ? 'Premium Track'
                      : 'Premium Track (Requires Verified Adult Creator)'}
                  </option>
                </select>
                {!canPublishPaidCourses && (
                  <p className="text-[10px] text-amber-600 dark:text-amber-400 mt-1">
                    Paid monetization is locked until adult assurance and creator verification are approved.
                  </p>
                )}
              </div>
            </div>

            {courseTier === 'PREMIUM' && (
              <div>
                <label className="block text-xs font-semibold text-foreground-secondary mb-1">
                  Price in Cents (e.g. 4900 = $49.00)
                </label>
                <input
                  type="number"
                  min="0"
                  value={coursePriceCents}
                  onChange={(e) => setCoursePriceCents(Number(e.target.value))}
                  className="w-full px-3.5 py-2 rounded-xl bg-surface-subtle border border-surface-border text-xs text-foreground focus:outline-none focus:border-primary"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-foreground-secondary mb-1">
                Short Summary (Tagline)
              </label>
              <input
                type="text"
                placeholder="Brief summary for catalog cards"
                value={courseSummary}
                onChange={(e) => setCourseSummary(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-surface-subtle border border-surface-border text-xs text-foreground focus:outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground-secondary mb-1">
                Detailed Course Description *
              </label>
              <textarea
                required
                rows={4}
                placeholder="Comprehensive syllabus description, prerequisites, and learning objectives..."
                value={courseDescription}
                onChange={(e) => setCourseDescription(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-surface-subtle border border-surface-border text-xs text-foreground focus:outline-none focus:border-primary font-sans"
              />
            </div>

            <div className="p-3 rounded-xl bg-surface-elevated/60 border border-surface-border flex items-center justify-between text-xs">
              <span className="text-foreground-secondary">Publish immediately to Student Course Catalog</span>
              <input
                type="checkbox"
                checked={isPublishedInitial}
                onChange={(e) => setIsPublishedInitial(e.target.checked)}
                className="rounded text-brand-indigo-600 focus:ring-primary/30"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-surface-border/60">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setIsNewCourseModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                isLoading={isSubmittingCourse}
                rightIcon={<Upload className="w-3.5 h-3.5" />}
              >
                Create Course Track
              </Button>
            </div>
          </form>
        </Dialog>

        {/* Modal 2: Syllabus & Module/Lesson Manager */}
        <Dialog
          isOpen={isSyllabusModalOpen}
          onClose={() => {
            setIsSyllabusModalOpen(false);
            setSelectedCourse(null);
            setActiveModuleForLesson(null);
          }}
          title={selectedCourse ? `Syllabus: ${selectedCourse.title}` : 'Course Syllabus Manager'}
          description="Build modules, lecture notes, video streaming configurations, and verifiable code labs."
          maxWidth="2xl"
        >
          {isLoadingSyllabus ? (
            <div className="py-8 space-y-3">
              <Skeleton className="h-8 w-1/2" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : syllabusError ? (
            <ErrorState title="Failed to load syllabus" message={syllabusError} />
          ) : selectedCourse ? (
            <div className="space-y-6 max-h-[70vh] overflow-y-auto pe-1">
              {/* Modules List */}
              <div className="space-y-4">
                {(selectedCourse.modules || []).length === 0 ? (
                  <p className="text-xs text-muted-foreground py-4 text-center border border-dashed border-surface-border rounded-xl">
                    No modules created yet. Add your first syllabus module below.
                  </p>
                ) : (
                  (selectedCourse.modules || []).map((mod, modIdx) => (
                    <Card key={mod.id} variant="elevated" className="border-surface-border p-4 space-y-3">
                      <div className="flex items-center justify-between pb-2 border-b border-surface-border/60">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs text-primary font-bold">
                            Module {modIdx + 1}:
                          </span>
                          <h3 className="text-sm font-bold text-foreground">{mod.title}</h3>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="secondary"
                            className="h-7 text-xs px-2"
                            leftIcon={<Plus className="w-3 h-3" />}
                            onClick={() => setActiveModuleForLesson(mod.id)}
                          >
                            Add Lesson
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 text-xs px-2 text-rose-400 hover:text-rose-300"
                            onClick={() => handleDeleteModule(mod.id)}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </div>

                      {/* Lessons inside Module */}
                      <div className="space-y-2 ps-2">
                        {(mod.lessons || []).length === 0 ? (
                          <p className="text-[11px] text-muted-foreground italic py-1">
                            No lessons in this module. Click &quot;Add Lesson&quot; to author lectures.
                          </p>
                        ) : (
                          (mod.lessons || []).map((l, lIdx) => (
                            <div
                              key={l.id}
                              className="p-2 rounded-xl bg-surface-subtle/60 border border-surface-border/60 flex items-center justify-between text-xs"
                            >
                              <div className="flex items-center gap-2 min-w-0 pe-2">
                                <span className="font-mono text-[10px] text-muted-foreground shrink-0">
                                  {modIdx + 1}.{lIdx + 1}
                                </span>
                                <span className="font-medium text-foreground truncate">{l.title}</span>
                                {l.is_preview && (
                                  <Badge variant="success" className="text-[9px] px-1 py-0 shrink-0">
                                    Preview
                                  </Badge>
                                )}
                                {l.code_lab && (
                                  <Badge variant="tier" className="text-[9px] px-1 py-0 shrink-0">
                                    Code Lab
                                  </Badge>
                                )}
                              </div>
                              <div className="flex items-center gap-3 shrink-0">
                                <span className="font-mono text-[10px] text-muted-foreground">
                                  {l.duration_minutes}m
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteLesson(l.id)}
                                  className="text-muted-foreground hover:text-rose-400 transition-colors"
                                  title="Delete Lesson"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>

                      {/* Inline Lesson Authoring Form for this Module */}
                      {activeModuleForLesson === mod.id && (
                        <form onSubmit={handleAddLesson} className="p-3.5 rounded-xl bg-surface-elevated/70 border border-primary/40 space-y-3 mt-3 animate-in fade-in">
                          <div className="flex items-center justify-between pb-1 border-b border-surface-border/60">
                            <span className="text-xs font-bold text-primary">
                              New Lesson in {mod.title}
                            </span>
                            <button
                              type="button"
                              onClick={() => setActiveModuleForLesson(null)}
                              className="text-xs text-muted-foreground hover:text-foreground"
                            >
                              ✕ Cancel
                            </button>
                          </div>

                          <div className="grid grid-cols-3 gap-2">
                            <div className="col-span-2">
                              <label className="block text-[11px] font-semibold text-foreground-secondary mb-0.5">
                                Lesson Title *
                              </label>
                              <input
                                type="text"
                                required
                                placeholder="e.g. 1.1 Leader Election Invariants"
                                value={newLessonTitle}
                                onChange={(e) => setNewLessonTitle(e.target.value)}
                                className="w-full px-2.5 py-1.5 rounded-lg bg-surface-subtle border border-surface-border text-xs text-foreground focus:outline-none focus:border-primary"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-foreground-secondary mb-0.5">
                                Duration (mins)
                              </label>
                              <input
                                type="number"
                                min="1"
                                value={newLessonDuration}
                                onChange={(e) => setNewLessonDuration(Number(e.target.value))}
                                className="w-full px-2.5 py-1.5 rounded-lg bg-surface-subtle border border-surface-border text-xs text-foreground focus:outline-none focus:border-primary"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[11px] font-semibold text-foreground-secondary mb-0.5">
                                Video Stream URL (optional)
                              </label>
                              <input
                                type="url"
                                placeholder="https://cdn.example.com/lecture.mp4"
                                value={newLessonVideoUrl}
                                onChange={(e) => setNewLessonVideoUrl(e.target.value)}
                                className="w-full px-2.5 py-1.5 rounded-lg bg-surface-subtle border border-surface-border text-xs text-foreground focus:outline-none focus:border-primary"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-foreground-secondary mb-0.5">
                                Slides / Materials URL (optional)
                              </label>
                              <input
                                type="url"
                                placeholder="https://cdn.example.com/slides.pdf"
                                value={newLessonResourceUrl}
                                onChange={(e) => setNewLessonResourceUrl(e.target.value)}
                                className="w-full px-2.5 py-1.5 rounded-lg bg-surface-subtle border border-surface-border text-xs text-foreground focus:outline-none focus:border-primary"
                              />
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              id={`preview-${mod.id}`}
                              checked={newLessonIsPreview}
                              onChange={(e) => setNewLessonIsPreview(e.target.checked)}
                              className="rounded text-brand-indigo-600 focus:ring-primary/30"
                            />
                            <label htmlFor={`preview-${mod.id}`} className="text-xs text-foreground-secondary cursor-pointer">
                              Free Preview Lecture (Accessible without enrollment)
                            </label>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-foreground-secondary mb-0.5">
                              Concept Notes &amp; Mathematical Invariants (Markdown) *
                            </label>
                            <textarea
                              required
                              rows={4}
                              placeholder="Include theorem statements, formal invariants, proof outlines..."
                              value={newLessonContent}
                              onChange={(e) => setNewLessonContent(e.target.value)}
                              className="w-full px-2.5 py-1.5 rounded-lg bg-surface-subtle border border-surface-border text-xs text-foreground focus:outline-none focus:border-primary font-mono"
                            />
                          </div>

                          {/* Code Lab Option */}
                          <div className="p-2.5 rounded-lg bg-surface-base border border-surface-border space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-bold text-cyan-600 dark:text-cyan-400 flex items-center gap-1">
                                <Code2 className="w-3.5 h-3.5" /> Verifiable Code Lab (Optional)
                              </span>
                              <select
                                value={newLessonCodeLang}
                                onChange={(e) => setNewLessonCodeLang(e.target.value)}
                                className="px-2 py-0.5 rounded bg-surface-subtle border border-surface-border text-[10px] text-foreground"
                              >
                                <option value="rust">Rust</option>
                                <option value="python">Python</option>
                                <option value="typescript">TypeScript</option>
                              </select>
                            </div>
                            <textarea
                              rows={3}
                              placeholder="Starter code template for assignment verification..."
                              value={newLessonCodeStarter}
                              onChange={(e) => setNewLessonCodeStarter(e.target.value)}
                              className="w-full px-2.5 py-1.5 rounded-lg bg-surface-subtle border border-surface-border text-[11px] text-foreground focus:outline-none font-mono"
                            />
                            <textarea
                              rows={2}
                              placeholder="Formal test assertions or verification invariants (optional)..."
                              value={newLessonCodeAssertions}
                              onChange={(e) => setNewLessonCodeAssertions(e.target.value)}
                              className="w-full px-2.5 py-1.5 rounded-lg bg-surface-subtle border border-surface-border text-[11px] text-foreground focus:outline-none font-mono"
                            />
                          </div>

                          <div className="flex items-center justify-end gap-2 pt-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-7 text-xs"
                              onClick={() => setActiveModuleForLesson(null)}
                            >
                              Cancel
                            </Button>
                            <Button
                              type="submit"
                              variant="primary"
                              size="sm"
                              className="h-7 text-xs"
                              isLoading={isSubmittingLesson}
                            >
                              Save Lesson
                            </Button>
                          </div>
                        </form>
                      )}
                    </Card>
                  ))
                )}
              </div>

              {/* Add New Module Form */}
              <form onSubmit={handleAddModule} className="p-4 rounded-xl bg-surface-elevated/40 border border-dashed border-surface-border flex items-center gap-2">
                <input
                  type="text"
                  required
                  placeholder="New Module Title (e.g. Module 3: Byzantine Fault Tolerance)"
                  value={newModuleTitle}
                  onChange={(e) => setNewModuleTitle(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-xl bg-surface-subtle border border-surface-border text-xs text-foreground focus:outline-none focus:border-primary"
                />
                <Button
                  type="submit"
                  size="sm"
                  variant="primary"
                  isLoading={isSubmittingModule}
                  leftIcon={<Plus className="w-3.5 h-3.5" />}
                >
                  Add Module
                </Button>
              </form>
            </div>
          ) : null}
        </Dialog>

        {/* Creator Channel Modal */}
        <Dialog
          isOpen={isChannelModalOpen}
          onClose={() => setIsChannelModalOpen(false)}
          title={myChannel ? 'Manage Creator Broadcast Channel' : 'Establish Broadcast Channel'}
          description="A dedicated academy channel for certified technical broadcasts and masterclasses."
          maxWidth="md"
        >
          <form onSubmit={handleSaveChannel} className="space-y-4 pt-2">
            {channelError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-500/30 dark:text-rose-300 text-xs rounded-lg">
                {channelError}
              </div>
            )}

            <div>
              <label htmlFor="ch-name" className="block text-xs font-medium text-foreground-secondary mb-1">
                Channel Name *
              </label>
              <input
                id="ch-name"
                type="text"
                required
                minLength={3}
                maxLength={80}
                placeholder="e.g. Frontier Robotics Academy"
                value={channelName}
                onChange={(e) => setChannelName(e.target.value)}
                className="w-full px-3 py-1.5 text-xs bg-surface-subtle border border-surface-border rounded-lg text-foreground focus:outline-none focus:border-brand-cyan-500"
              />
            </div>

            {!myChannel && (
              <div>
                <label htmlFor="ch-slug" className="block text-xs font-medium text-foreground-secondary mb-1">
                  Unique Slug (Optional)
                </label>
                <input
                  id="ch-slug"
                  type="text"
                  placeholder="frontier-robotics-academy"
                  value={channelSlug}
                  onChange={(e) => setChannelSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                  className="w-full px-3 py-1.5 text-xs bg-surface-subtle border border-surface-border rounded-lg text-foreground focus:outline-none focus:border-brand-cyan-500"
                />
              </div>
            )}

            <div>
              <label htmlFor="ch-desc" className="block text-xs font-medium text-foreground-secondary mb-1">
                Channel Description
              </label>
              <textarea
                id="ch-desc"
                rows={3}
                maxLength={2000}
                placeholder="Core topics, curriculum orientation, and academic scope..."
                value={channelDesc}
                onChange={(e) => setChannelDesc(e.target.value)}
                className="w-full px-3 py-1.5 text-xs bg-surface-subtle border border-surface-border rounded-lg text-foreground focus:outline-none focus:border-brand-cyan-500 resize-none"
              />
            </div>

            {myChannel && (
              <div className="p-3 bg-surface-subtle border border-surface-border rounded-xl flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Total Subscribers</span>
                <span className="font-mono font-bold text-foreground">{myChannel.subscriber_count}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-4 border-t border-surface-border">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setIsChannelModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                isLoading={isSubmittingChannel}
              >
                {myChannel ? 'Save Changes' : 'Establish Channel'}
              </Button>
            </div>
          </form>
        </Dialog>

        {/* Edit Course Metadata Dialog */}
        <Dialog
          isOpen={!!editingCourse}
          onClose={() => setEditingCourse(null)}
          title={editingCourse ? `Edit Course: ${editingCourse.title}` : 'Edit Course'}
          description="Update track title, difficulty, pricing tier, or syllabus description."
          maxWidth="lg"
        >
          <form onSubmit={handleUpdateCourse} className="space-y-4 pt-1">
            <div>
              <label className="block text-xs font-semibold text-foreground-secondary mb-1">
                Course Title *
              </label>
              <input
                type="text"
                required
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-surface-subtle border border-surface-border text-xs text-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-foreground-secondary mb-1">
                  Difficulty Level
                </label>
                <select
                  value={editLevel}
                  onChange={(e) => setEditLevel(e.target.value as CourseLevel)}
                  className="w-full px-3 py-2 rounded-xl bg-surface-subtle border border-surface-border text-xs text-foreground focus:outline-none focus:border-primary"
                >
                  <option value="BEGINNER">Beginner</option>
                  <option value="INTERMEDIATE">Intermediate</option>
                  <option value="ADVANCED">Advanced</option>
                  <option value="ALL_LEVELS">All Levels</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-foreground-secondary mb-1">
                  Pricing Tier
                </label>
                <select
                  value={editTier}
                  onChange={(e) => setEditTier(e.target.value as ContentTier)}
                  className="w-full px-3 py-2 rounded-xl bg-surface-subtle border border-surface-border text-xs text-foreground focus:outline-none focus:border-primary"
                >
                  <option value="FREE">Free Track</option>
                  <option value="PREMIUM" disabled={!canPublishPaidCourses && editTier !== 'PREMIUM'}>
                    {canPublishPaidCourses || editTier === 'PREMIUM'
                      ? 'Premium Track'
                      : 'Premium Track (Requires Verified Adult Creator)'}
                  </option>
                </select>
                {!canPublishPaidCourses && (
                  <p className="text-[10px] text-amber-600 dark:text-amber-400 mt-1">
                    Paid monetization is locked until adult assurance and creator verification are approved.
                  </p>
                )}
              </div>
            </div>

            {editTier === 'PREMIUM' && (
              <div>
                <label className="block text-xs font-semibold text-foreground-secondary mb-1">
                  Price in Cents
                </label>
                <input
                  type="number"
                  min="0"
                  value={editPriceCents}
                  onChange={(e) => setEditPriceCents(Number(e.target.value))}
                  className="w-full px-3.5 py-2 rounded-xl bg-surface-subtle border border-surface-border text-xs text-foreground focus:outline-none focus:border-primary"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-foreground-secondary mb-1">
                Short Summary
              </label>
              <input
                type="text"
                value={editSummary}
                onChange={(e) => setEditSummary(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-surface-subtle border border-surface-border text-xs text-foreground focus:outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground-secondary mb-1">
                Description *
              </label>
              <textarea
                required
                rows={4}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-surface-subtle border border-surface-border text-xs text-foreground focus:outline-none focus:border-primary"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-surface-border">
              <Button type="button" variant="ghost" size="sm" onClick={() => setEditingCourse(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" isLoading={isUpdatingCourse}>
                Save Course Changes
              </Button>
            </div>
          </form>
        </Dialog>

        {/* Modal: Apply for Non-PII Academic Creator Verification */}
        <Dialog
          isOpen={isApplyModalOpen}
          onClose={() => setIsApplyModalOpen(false)}
          title="Apply for Academic Creator Verification"
          description="Submit your public academic affiliation for review. No government IDs or banking credentials are collected here."
          maxWidth="md"
        >
          <form onSubmit={handleApplyForVerification} className="space-y-4 pt-1">
            {applyError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-500/30 dark:text-rose-200 text-xs">
                {applyError}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-foreground-secondary mb-1">
                Requested Creator Role
              </label>
              <select
                value={applyRequestedRole}
                onChange={(e) => setApplyRequestedRole(e.target.value as 'CREATOR' | 'EDUCATOR' | 'RESEARCHER')}
                className="w-full px-3 py-2 rounded-xl bg-surface-subtle border border-surface-border text-xs text-foreground focus:outline-none focus:border-primary"
              >
                <option value="CREATOR">Creator</option>
                <option value="EDUCATOR">Educator</option>
                <option value="RESEARCHER">Researcher</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground-secondary mb-1">
                Academic or Institutional Affiliation (Optional)
              </label>
              <input
                type="text"
                maxLength={160}
                placeholder="e.g. Department of Computer Science"
                value={applyAffiliation}
                onChange={(e) => setApplyAffiliation(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-surface-subtle border border-surface-border text-xs text-foreground focus:outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground-secondary mb-1">
                Public Portfolio or Publication URL (Optional)
              </label>
              <input
                type="url"
                maxLength={300}
                placeholder="https://example.edu/faculty/profile"
                value={applyPortfolioUrl}
                onChange={(e) => setApplyPortfolioUrl(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-surface-subtle border border-surface-border text-xs text-foreground focus:outline-none focus:border-primary"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-surface-border/60">
              <Button type="button" variant="ghost" size="sm" onClick={() => setIsApplyModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" isLoading={isSubmittingApply}>
                Submit Verification Request
              </Button>
            </div>
          </form>
        </Dialog>

        <ConfirmDialog
          isOpen={!!pendingDelete}
          onClose={() => setPendingDelete(null)}
          onConfirm={handleConfirmDelete}
          title={pendingDelete?.title || 'Confirm Delete'}
          description={pendingDelete?.description || 'This action cannot be undone.'}
          confirmLabel="Delete"
          variant="danger"
          isLoading={isDeleting}
        />
      </div>
    </AppShell>
  );
}

export default function CreatorPage() {
  return (
    <Suspense
      fallback={
        <AppShell>
          <div className="max-w-7xl mx-auto p-6">
            <Skeleton className="h-48 w-full rounded-2xl" />
          </div>
        </AppShell>
      }
    >
      <CreatorStudioContent />
    </Suspense>
  );
}
