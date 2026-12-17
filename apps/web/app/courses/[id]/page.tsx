'use client';

import React, { useState, useEffect, use, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { cn } from '@/lib/utils';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge, MasteryBadge } from '@/components/ui/badge';
import { Avatar } from '@/components/ui/avatar';
import { ProgressBar } from '@/components/ui/progress';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { useToast } from '@/components/ui/toast';
import { CodeBlock } from '@/components/ui/code-block';
import { Accordion, AccordionItem } from '@/components/ui/accordion';
import { Dialog } from '@/components/ui/dialog';
import { Skeleton, ErrorState } from '@/components/ui/feedback';
import { apiClient, streamAiClient, ApiError } from '@/lib/api-client';
import { createCheckoutSession, getMyEntitlements, formatMonetaryAmount } from '@/lib/monetization';
import { useI18n } from '@/lib/i18n';
import { isSafeCheckoutUrl } from '@/lib/security/redirect';
import {
  getSupabaseBrowserClient,
  isSupabaseBrowserConfigured,
} from '@/lib/supabase/client';
import {
  AI_SUPPORTED_LANGUAGES,
  AI_AGE_GROUPS,
  getAiLocaleConfig,
} from '@/lib/i18n/ai-locales';
import type {
  Course,
  CourseModule,
  Lesson,
  CourseEnrollment,
  AiScaffoldingMode,
  LearningAgeGroup,
  AiChatMessage,
  AssessmentCheckResponseDto,
  SubmitAssessmentResultDto,
  AdaptiveRecommendationsDto,
  AiLearningSessionSummary,
  AiLearningSessionDetail,
  PaymentProvider,
  UserEntitlement,
} from '@platform/types';
import {
  Play,
  Pause,
  RotateCcw,
  Maximize2,
  Minimize2,
  CheckCircle2,
  Clock,
  BookOpen,
  Code2,
  MessageSquare,
  FileText,
  ChevronLeft,
  ChevronRight,
  Download,
  Share2,
  Lock,
  Sparkles,
  AlertCircle,
  Video,
  Copy,
  Check,
  FileDown,
  Brain,
  RefreshCw,
  Target,
  Send,
  Globe,
  Shield,
  Square,
} from 'lucide-react';

export default function CourseLectureInterfacePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const resolvedParams = use(params);
  const courseSlugOrId = resolvedParams.id;
  const router = useRouter();
  const toast = useToast();
  const { t, language, translateError } = useI18n();

  const [course, setCourse] = useState<Course | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isFocusMode, setIsFocusMode] = useState(false);

  // Enrollment State
  const [enrollment, setEnrollment] = useState<CourseEnrollment | null>(null);
  const [isEnrolling, setIsEnrolling] = useState(false);
  const [enrollmentMessage, setEnrollmentMessage] = useState<string | null>(null);
  const [enrollmentError, setEnrollmentError] = useState<string | null>(null);

  // User Entitlement & Monetization State (M6.4)
  const [userEntitlement, setUserEntitlement] = useState<UserEntitlement | null>(null);
  const [isCheckoutModalOpen, setIsCheckoutModalOpen] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState<PaymentProvider>('STRIPE');
  const [isCreatingCheckout, setIsCreatingCheckout] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  // Player & Lesson Navigation State
  const [activeLessonId, setActiveLessonId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'notes' | 'lab' | 'companion' | 'transcript' | 'resources' | 'qa'>('notes');
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState('1x');
  const [currentProgressSec, setCurrentProgressSec] = useState(0);
  const [videoDurationSec, setVideoDurationSec] = useState<number>(0);
  const [completedLessonMap, setCompletedLessonMap] = useState<Record<string, boolean>>({});
  const [isTogglingProgress, setIsTogglingProgress] = useState(false);
  const [userCode, setUserCode] = useState<string>('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [isRunningSandbox, setIsRunningSandbox] = useState(false);
  const [sandboxOutput, setSandboxOutput] = useState<{
    status: string;
    passed: boolean;
    stdout: string;
    stderr: string;
    isolatedRunner: boolean;
  } | null>(null);
  const [certificateData, setCertificateData] = useState<{
    verification_code: string;
    recipient_name: string;
    issued_at: string;
  } | null>(null);
  const [isLoadingCert, setIsLoadingCert] = useState(false);
  const [certError, setCertError] = useState<string | null>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);

  // Companion & Adaptive Learning State
  const [companionMode, setCompanionMode] = useState<AiScaffoldingMode>('EXPLANATION');
  const [companionLevel, setCompanionLevel] = useState<'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED'>('INTERMEDIATE');
  const [companionLanguage, setCompanionLanguage] = useState<string>('en');
  const [companionAgeGroup, setCompanionAgeGroup] = useState<LearningAgeGroup>('ADULT');
  const [companionSessionId, setCompanionSessionId] = useState<string | null>(null);
  const [companionMessages, setCompanionMessages] = useState<AiChatMessage[]>([]);
  const [companionInput, setCompanionInput] = useState('');
  const [isGeneratingCompanion, setIsGeneratingCompanion] = useState(false);
  const [companionError, setCompanionError] = useState<string | null>(null);
  const companionAbortRef = React.useRef<AbortController | null>(null);
  const { option: companionLocaleOption, strings: companionLocaleStrings } = getAiLocaleConfig(companionLanguage);

  // Lesson Knowledge Check & Assessment State
  const [companionAssessment, setCompanionAssessment] = useState<AssessmentCheckResponseDto | null>(null);
  const [isGeneratingAssessment, setIsGeneratingAssessment] = useState(false);
  const [companionAnswers, setCompanionAnswers] = useState<Record<string, number>>({});
  const [isSubmittingAssessment, setIsSubmittingAssessment] = useState(false);
  const [assessmentResult, setAssessmentResult] = useState<SubmitAssessmentResultDto | null>(null);

  // Adaptive Retention & Spaced-Repetition State
  const [adaptiveData, setAdaptiveData] = useState<AdaptiveRecommendationsDto | null>(null);
  const [isLoadingAdaptive, setIsLoadingAdaptive] = useState(false);
  const [showAdaptiveDrawer, setShowAdaptiveDrawer] = useState(false);

  // Fetch course details from GET /api/v1/courses/:slugOrId
  const fetchCourseData = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const res = await apiClient<Course>(`courses/${courseSlugOrId}`);
      if (res.success && res.data) {
        const fetchedCourse = res.data;
        setCourse(fetchedCourse);
        setEnrollment(fetchedCourse.user_enrollment || null);

        // Build completed lessons map from API syllabus response
        const completedMap: Record<string, boolean> = {};
        const modules = fetchedCourse.modules || [];
        let firstLessonId = '';

        modules.forEach((mod) => {
          (mod.lessons || []).forEach((les) => {
            if (!firstLessonId) firstLessonId = les.id;
            if (les.user_progress?.is_completed) {
              completedMap[les.id] = true;
            }
          });
        });

        setCompletedLessonMap(completedMap);
        if (firstLessonId) {
          setActiveLessonId((prev) => prev || firstLessonId);
        }

        // Fetch user entitlements in background
        try {
          const entRes = await getMyEntitlements();
          if (entRes.success && entRes.data) {
            setUserEntitlement(entRes.data);
          }
        } catch {
          // Unauthenticated or guest
        }
      } else {
        setError('Course not found or is currently unavailable.');
      }
    } catch (err) {
      const apiErr = err as ApiError;
      if (apiErr.statusCode === 404) {
        setError(t('courses.courseUnavailableDesc'));
      } else {
        setError(
          err instanceof ApiError
            ? translateError(err.code, err.message)
            : apiErr.message || t('courses.courseUnavailableDesc')
        );
      }
    } finally {
      setIsLoading(false);
    }
  }, [courseSlugOrId, t, translateError]);

  useEffect(() => {
    fetchCourseData();
  }, [fetchCourseData]);

  const handleFetchCertificate = async () => {
    if (!course) return;
    setIsLoadingCert(true);
    setCertError(null);
    try {
      const res = await apiClient<{
        verification_code: string;
        recipient_name: string;
        issued_at: string;
      }>(`courses/${course.id}/certificate`);
      if (res.success && res.data) {
        setCertificateData(res.data);
      } else {
        setCertError('Unable to issue certificate.');
      }
    } catch (err) {
      setCertError(err instanceof Error ? err.message : 'Unable to issue certificate.');
    } finally {
      setIsLoadingCert(false);
    }
  };

  const handleRunSandbox = async () => {
    if (!activeLesson?.code_lab || !userCode.trim()) return;
    setIsRunningSandbox(true);
    setSandboxOutput(null);
    try {
      const res = await apiClient<{
        status: string;
        passed: boolean;
        stdout: string;
        stderr: string;
        isolatedRunner: boolean;
      }>(`courses/lessons/${activeLesson.id}/code-lab/evaluate`, {
        method: 'POST',
        body: JSON.stringify({
          language: activeLesson.code_lab.language,
          code: userCode,
          lessonTitle: activeLesson.title,
        }),
      });
      if (res.data) {
        setSandboxOutput(res.data);
      }
    } catch (err) {
      setSandboxOutput({
        status: 'SANDBOX_UNAVAILABLE',
        passed: false,
        stdout: '',
        stderr: err instanceof Error ? err.message : 'Sandbox request failed.',
        isolatedRunner: false,
      });
    } finally {
      setIsRunningSandbox(false);
    }
  };

  // Handle Enrollment Action: POST /api/v1/courses/:id/enroll
  const handleEnroll = async () => {
    if (!course) return;

    setEnrollmentMessage(null);
    setEnrollmentError(null);

    if (!isSupabaseBrowserConfigured()) {
      setEnrollmentError(
        'Please sign in to enroll in this course. Authentication is not configured in this environment.'
      );
      return;
    }

    try {
      const supabase = getSupabaseBrowserClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.user) {
        setEnrollmentError('Please sign in to enroll in this course.');
        router.push(
          `/auth/login?next=${encodeURIComponent(window.location.pathname)}&message=Please sign in to enroll`
        );
        return;
      }
    } catch {
      setEnrollmentError(
        'Unable to verify your authentication session right now. Please sign in and try again.'
      );
      return;
    }

    setIsEnrolling(true);

    try {
      const res = await apiClient<CourseEnrollment>(`courses/${course.id}/enroll`, {
        method: 'POST',
      }) as Awaited<ReturnType<typeof apiClient<CourseEnrollment>>> & { message?: string };

      if (res.success && res.data) {
        setEnrollment(res.data);
        setEnrollmentMessage(res.message || 'Successfully enrolled in course!');
        // Refresh course to get unredacted lesson content
        await fetchCourseData();
      }
    } catch (err) {
      const apiErr = err as ApiError;
      if (apiErr.statusCode === 402) {
        // Open checkout modal for premium course purchase
        setIsCheckoutModalOpen(true);
      } else {
        setEnrollmentError(apiErr.message || 'Failed to enroll in course. Please try again.');
      }
    } finally {
      setIsEnrolling(false);
    }
  };

  // Handle Checkout Initiation: POST /api/v1/monetization/checkout/session
  const handleInitiateCourseCheckout = async () => {
    if (!course) return;

    setIsCreatingCheckout(true);
    setCheckoutError(null);

    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const successUrl = `${origin}/checkout/success?session_id={CHECKOUT_SESSION_ID}&course_id=${encodeURIComponent(course.id)}`;
      const cancelUrl = `${origin}/checkout/cancel?course_id=${encodeURIComponent(course.id)}`;

      const res = await createCheckoutSession({
        course_id: course.id,
        provider: selectedProvider,
        success_url: successUrl,
        cancel_url: cancelUrl,
      });

      if (res.success && res.data?.checkout_url) {
        const checkoutUrl = res.data.checkout_url;
        // Verify checkout URL before navigating to prevent Open Redirect
        if (isSafeCheckoutUrl(checkoutUrl)) {
          window.location.href = checkoutUrl;
        } else {
          setCheckoutError('Security Error: Received untrusted payment checkout gateway destination.');
        }
      } else {
        setCheckoutError('Failed to initialize checkout session. Please try again.');
      }
    } catch (err) {
      const apiErr = err as ApiError;
      setCheckoutError(apiErr.message || 'Payment provider service unreachable. Please retry shortly.');
    } finally {
      setIsCreatingCheckout(false);
    }
  };

  // Focus Mode & Course Player Keyboard Shortcuts (Batch 2 & Batch 5)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Do not hijack typing or activation on interactive controls, dialogs, or inputs
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'BUTTON' ||
          target.tagName === 'A' ||
          target.isContentEditable ||
          target.closest('[role="dialog"]') ||
          target.closest('input, textarea, select, button, a'))
      ) {
        return;
      }

      if (e.key === 'Escape' && isFocusMode) {
        e.preventDefault();
        setIsFocusMode(false);
        return;
      }

      // Video Player Shortcuts: Space / k (Play/Pause), f (Focus Mode), Arrows (Seek)
      if (e.key === ' ' || e.key === 'k' || e.key === 'K') {
        e.preventDefault();
        if (videoRef.current) {
          if (videoRef.current.paused) {
            videoRef.current.play().catch(() => {});
          } else {
            videoRef.current.pause();
          }
        } else {
          setIsPlaying((prev) => !prev);
        }
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        setIsFocusMode((prev) => !prev);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const nextSec = Math.max(0, currentProgressSec - 5);
        setCurrentProgressSec(nextSec);
        if (videoRef.current) {
          videoRef.current.currentTime = nextSec;
        }
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        const nextSec = Math.min(videoDurationSec || 300, currentProgressSec + 5);
        setCurrentProgressSec(nextSec);
        if (videoRef.current) {
          videoRef.current.currentTime = nextSec;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFocusMode, videoDurationSec, currentProgressSec]);

  // Handle Toggle Lesson Complete: POST /api/v1/lessons/:id/progress
  const handleToggleLessonComplete = async (lessonId: string) => {
    if (!isEnrolled) {
      setEnrollmentError('You must be enrolled in this course to record lesson progress.');
      return;
    }

    const currentStatus = !!completedLessonMap[lessonId];
    const newStatus = !currentStatus;

    // Optimistic UI update
    setCompletedLessonMap((prev) => ({
      ...prev,
      [lessonId]: newStatus,
    }));
    setIsTogglingProgress(true);

    try {
      const res = await apiClient<unknown>(`lessons/${lessonId}/progress`, {
        method: 'POST',
        body: JSON.stringify({ is_completed: newStatus }),
      }) as Awaited<ReturnType<typeof apiClient<unknown>>> & {
        enrollment?: { progress_percentage: number; completed_at: string | null };
      };

      const enrollmentRes = res.enrollment;
      if (res.success && enrollmentRes) {
        setEnrollment((prev) =>
          prev
            ? {
                ...prev,
                progress_percentage: enrollmentRes.progress_percentage,
                completed_at: enrollmentRes.completed_at,
              }
            : null
        );
        if (newStatus) {
          toast.success('Lesson marked as completed! Progress updated.', { title: 'Progress Saved' });
        }
      }
    } catch (err) {
      // Rollback optimistic update
      setCompletedLessonMap((prev) => ({
        ...prev,
        [lessonId]: currentStatus,
      }));
      const apiErr = err as ApiError;
      setEnrollmentError(apiErr.message || 'Failed to update progress.');
      toast.error(apiErr.message || 'Failed to update progress. Changes rolled back.', { title: 'Network Error' });
    } finally {
      setIsTogglingProgress(false);
    }
  };

  const isEnrolled = !!enrollment;
  const modules: CourseModule[] = course?.modules || [];
  const allLessons: Lesson[] = modules.flatMap((m) => m.lessons || []);
  const activeLesson: Lesson | undefined =
    allLessons.find((l) => l.id === activeLessonId) || allLessons[0];
  const isAuthorizedToWatch = isEnrolled || !!activeLesson?.is_preview;

  const totalLessonsCount = allLessons.length;
  const completedLessonsCount = allLessons.filter((l) => completedLessonMap[l.id]).length;
  const progressPercent =
    enrollment?.progress_percentage ??
    (totalLessonsCount > 0 ? Math.round((completedLessonsCount / totalLessonsCount) * 100) : 0);

  const effectiveDurationSec =
    videoDurationSec > 0
      ? videoDurationSec
      : (activeLesson?.duration_minutes || 30) * 60;

  const slidesResource = activeLesson?.resources?.find(
    (r) => r.type === 'SLIDES' || r.type === 'PDF' || r.url?.endsWith('.pdf')
  );

  // Sync starter code & reset player when active lesson changes
  useEffect(() => {
    if (activeLesson?.code_lab?.starter_code) {
      setUserCode(activeLesson.code_lab.starter_code);
    } else {
      setUserCode('');
    }
    setCurrentProgressSec(0);
    setVideoDurationSec(0);
    setIsPlaying(false);
    if (videoRef.current) {
      videoRef.current.currentTime = 0;
      videoRef.current.pause();
    }
  }, [activeLesson?.id, activeLesson?.code_lab?.starter_code]);

  // Synchronize companion greeting & load persisted session per active lesson
  const activeLessonIdValue = activeLesson?.id;
  const activeLessonTitleValue = activeLesson?.title;

  useEffect(() => {
    if (!activeLessonIdValue || !activeLessonTitleValue) return;
    let cancelled = false;

    const initMsg: AiChatMessage = {
      id: `init-${activeLessonIdValue}`,
      sender: 'ai',
      text: `Hello! I am your AI Learning Companion for "${activeLessonTitleValue}".\n\nI can assist you with step-by-step conceptual proofs, Socratic dialogue, assignment code reviews, or generate a quick knowledge-check quiz based on this lesson's invariants.`,
      citations: [
        'Learnova Curriculum Peer-Verified Standard',
        'Academic Literature Grounding Engine',
      ],
      follow_up_questions: [
        `Can you explain the key intuition behind ${activeLessonTitleValue}?`,
        `Walk me through an invariant proof for this lesson.`,
        `What are common failure modes or edge-cases in this topic?`,
      ],
      provider: 'learnova-academic-core',
      is_fallback: false,
      timestamp: 'Ready',
    };

    setCompanionSessionId(null);
    setCompanionAssessment(null);
    setAssessmentResult(null);
    setCompanionAnswers({});
    setCompanionError(null);
    setCompanionMessages([initMsg]);

    if (course?.id && isSupabaseBrowserConfigured()) {
      try {
        getSupabaseBrowserClient()
          .auth.getSession()
          .then(async ({ data: { session } }) => {
            if (!session?.user || cancelled) return;
            try {
              const sessRes = await apiClient<AiLearningSessionSummary[]>(
                `ai/sessions?courseId=${encodeURIComponent(course.id)}&lessonId=${encodeURIComponent(activeLessonIdValue)}`
              );
              if (!cancelled && sessRes.success && Array.isArray(sessRes.data) && sessRes.data.length > 0) {
                const latest = sessRes.data[0];
                const detailRes = await apiClient<AiLearningSessionDetail>(`ai/sessions/${latest.id}`);
                if (!cancelled && detailRes.success && detailRes.data && detailRes.data.messages.length > 0) {
                  setCompanionSessionId(detailRes.data.id);
                  setCompanionMessages(detailRes.data.messages);
                }
              }
            } catch {
              // Non-blocking: start fresh session if unavailable
            }
          })
          .catch(() => {});
      } catch {
        // Non-blocking: start fresh session if Supabase client unavailable
      }
    }

    return () => {
      cancelled = true;
    };
  }, [course?.id, activeLessonIdValue, activeLessonTitleValue]);

  const fetchAdaptiveRecommendations = useCallback(async () => {
    setIsLoadingAdaptive(true);
    try {
      const res = await apiClient<AdaptiveRecommendationsDto>('ai/adaptive/recommendations');
      if (res.success && res.data) {
        setAdaptiveData(res.data);
      }
    } catch (err) {
      console.warn('Failed to load adaptive recommendations:', err);
    } finally {
      setIsLoadingAdaptive(false);
    }
  }, []);

  const handleStopCompanionStream = () => {
    companionAbortRef.current?.abort();
    companionAbortRef.current = null;
    setIsGeneratingCompanion(false);
  };

  const handleSendCompanionQuery = async (overrideText?: string) => {
    const text = (overrideText || companionInput).trim();
    if (!text || isGeneratingCompanion) return;

    setCompanionError(null);
    const userMsg: AiChatMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text,
      language: companionLanguage,
      timestamp: 'Just now',
    };

    const streamMsgId = `ai-stream-${Date.now()}`;
    const placeholderMsg: AiChatMessage = {
      id: streamMsgId,
      sender: 'ai',
      text: '',
      language: companionLanguage,
      timestamp: 'Streaming...',
    };

    setCompanionMessages((prev) => [...prev, userMsg, placeholderMsg]);
    if (!overrideText) setCompanionInput('');
    setIsGeneratingCompanion(true);

    const controller = new AbortController();
    companionAbortRef.current = controller;

    try {
      const endpoint = companionSessionId
        ? `ai/sessions/${companionSessionId}/stream`
        : 'ai/query/stream';

      const payload = {
        query: text,
        mode: companionMode,
        context: {
          course_id: course?.id,
          course_title: course?.title,
          lesson_id: activeLesson?.id,
          lesson_title: activeLesson?.title,
          learner_level: companionLevel,
          preferred_language: companionLanguage,
          age_group: companionAgeGroup,
          code_context: userCode
            ? {
                language: activeLesson?.code_lab?.language || 'typescript',
                student_code: userCode,
              }
            : undefined,
        },
        conversation_history: companionMessages
          .filter((m) => !m.id.startsWith('init-') && (m.sender === 'user' || m.sender === 'ai'))
          .slice(-6)
          .map((m) => ({ sender: m.sender as 'user' | 'ai', text: m.text })),
      };

      await streamAiClient(
        endpoint,
        payload,
        (chunk) => {
          if (chunk.event === 'session' && chunk.session_id) {
            setCompanionSessionId(chunk.session_id);
          } else if (chunk.event === 'delta' && chunk.delta) {
            setCompanionMessages((prev) =>
              prev.map((m) => (m.id === streamMsgId ? { ...m, text: m.text + chunk.delta } : m))
            );
          } else if (chunk.event === 'complete' && chunk.response) {
            const aiRes = chunk.response;
            setCompanionMessages((prev) =>
              prev.map((m) =>
                m.id === streamMsgId
                  ? {
                      ...m,
                      id: aiRes.message_id || streamMsgId,
                      text: aiRes.text,
                      codeSnippet: aiRes.codeSnippet,
                      citations: aiRes.citations,
                      follow_up_questions: aiRes.follow_up_questions,
                      provider: aiRes.provider,
                      model: aiRes.model,
                      is_fallback: aiRes.is_fallback,
                      fallback_reason: aiRes.fallback_reason,
                      language: aiRes.language || companionLanguage,
                      safety_status: aiRes.safety_status,
                      timestamp: 'Just now',
                    }
                  : m
              )
            );
          } else if (chunk.event === 'error') {
            throw new ApiError(500, 'STREAM_ERROR', chunk.error || 'AI companion error.');
          }
        },
        controller.signal
      );
    } catch (err: unknown) {
      if (typeof err === 'object' && err !== null && (err as { name?: string }).name === 'AbortError') {
        setCompanionMessages((prev) =>
          prev.map((m) =>
            m.id === streamMsgId
              ? { ...m, text: m.text || 'Generation stopped by learner.', timestamp: 'Stopped' }
              : m
          )
        );
      } else {
        setCompanionMessages((prev) => prev.filter((m) => m.id !== streamMsgId));
        setCompanionError((err instanceof Error ? err.message : null) || 'Error communicating with AI Companion service.');
      }
    } finally {
      companionAbortRef.current = null;
      setIsGeneratingCompanion(false);
    }
  };

  const handleGenerateLessonAssessment = async () => {
    if (!activeLesson || isGeneratingAssessment) return;
    setIsGeneratingAssessment(true);
    setCompanionAssessment(null);
    setAssessmentResult(null);
    setCompanionAnswers({});
    setCompanionError(null);

    try {
      const res = await apiClient<AssessmentCheckResponseDto>('ai/assessments/generate', {
        method: 'POST',
        body: JSON.stringify({
          topic: activeLesson.title,
          level: companionLevel,
          context: {
            course_id: course?.id,
            course_title: course?.title,
            lesson_id: activeLesson.id,
            lesson_title: activeLesson.title,
            learner_level: companionLevel,
            preferred_language: companionLanguage,
            age_group: companionAgeGroup,
          },
        }),
      });

      if (res.success && res.data) {
        setCompanionAssessment(res.data);
      } else {
        setCompanionError('Could not generate assessment quiz for this lesson.');
      }
    } catch (err: unknown) {
      setCompanionError((err instanceof Error ? err.message : null) || 'Failed to generate assessment.');
    } finally {
      setIsGeneratingAssessment(false);
    }
  };

  const handleSubmitLessonAssessment = async () => {
    if (!companionAssessment || isSubmittingAssessment) return;
    setIsSubmittingAssessment(true);

    try {
      const answersPayload = Object.entries(companionAnswers).map(([qId, optIdx]) => ({
        question_id: qId,
        selected_option_index: optIdx,
      }));

      const res = await apiClient<SubmitAssessmentResultDto>('ai/assessments/submit', {
        method: 'POST',
        body: JSON.stringify({
          assessment_id: companionAssessment.assessment_id,
          answers: answersPayload,
        }),
      });

      if (res.success && res.data) {
        setAssessmentResult(res.data);
        fetchAdaptiveRecommendations();
      }
    } catch (err: unknown) {
      setCompanionError((err instanceof Error ? err.message : null) || 'Failed to grade assessment.');
    } finally {
      setIsSubmittingAssessment(false);
    }
  };

  const handleTogglePlay = () => {
    if (!videoRef.current) {
      setIsPlaying(!isPlaying);
      return;
    }
    if (isPlaying) {
      videoRef.current.pause();
    } else {
      videoRef.current.play().catch(() => {});
    }
  };

  const handleSeek = (seconds: number) => {
    if (isNaN(seconds) || !isFinite(seconds)) return;
    const clamped = Math.max(0, Math.min(seconds, effectiveDurationSec));
    setCurrentProgressSec(clamped);
    if (videoRef.current) {
      videoRef.current.currentTime = clamped;
    }
  };

  const handleSpeedChange = (speedStr: string) => {
    setPlaybackSpeed(speedStr);
    const num = parseFloat(speedStr);
    if (videoRef.current && !isNaN(num)) {
      videoRef.current.playbackRate = num;
    }
  };

  const handleJumpToTimestamp = (timestampSec: number) => {
    handleSeek(timestampSec);
    if (videoRef.current) {
      videoRef.current.play().catch(() => {});
      setIsPlaying(true);
    }
  };

  const handleCopyCode = async () => {
    if (!userCode) return;
    try {
      await navigator.clipboard.writeText(userCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Fallback
    }
  };

  const handleResetCode = () => {
    if (activeLesson?.code_lab?.starter_code) {
      setUserCode(activeLesson.code_lab.starter_code);
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  if (isLoading) {
    return (
      <AppShell>
        <div className="space-y-6 max-w-7xl mx-auto pb-16">
          <div className="space-y-2">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-8 w-2/3" />
            <Skeleton className="h-4 w-1/3" />
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-4">
              <Skeleton className="aspect-video w-full rounded-2xl" />
              <Skeleton className="h-40 w-full rounded-2xl" />
            </div>
            <div className="space-y-4">
              <Skeleton className="h-96 w-full rounded-2xl" />
            </div>
          </div>
        </div>
      </AppShell>
    );
  }

  if (error || !course) {
    return (
      <AppShell>
        <div className="max-w-2xl mx-auto py-12">
          <ErrorState
            title={t('courses.courseUnavailableTitle')}
            message={error || t('courses.courseUnavailableDesc')}
            onRetry={fetchCourseData}
            retryLabel={t('common.retryRequest')}
          />
          <div className="mt-6 text-center">
            <Link href="/courses">
              <Button size="sm" variant="secondary" leftIcon={<ChevronLeft className="w-4 h-4 rtl:rotate-180" />}>
                {t('courses.browseCatalog')}
              </Button>
            </Link>
          </div>
        </div>
      </AppShell>
    );
  }

  const instructorName =
    course.instructor?.display_name || course.instructor?.username || t('courses.verifiedEducator');
  const instructorInstitution =
    course.instructor?.institution || course.instructor?.headline || t('common.appName');

  // Entitlement Rule Alignment:
  // Free courses or users with active ENTERPRISE tier have platform-wide access.
  // Individual premium course access requires verified purchase or ENTERPRISE entitlement.
  const hasAccessEntitlement =
    course.tier === 'FREE' ||
    !course.price_cents ||
    (userEntitlement?.status === 'ACTIVE' &&
      (userEntitlement.tier === 'ENTERPRISE' ||
        (course.tier !== 'PREMIUM' &&
          (userEntitlement.tier === 'PRO_LEARNER' || userEntitlement.tier === 'CREATOR_PRO'))));

  return (
    <AppShell>
      <div className={cn("space-y-6 pb-16 transition-all", isFocusMode ? "max-w-full px-2" : "max-w-7xl mx-auto")}>
        {/* Focus Mode Sticky Banner */}
        {isFocusMode && (
          <div className="sticky top-2 z-40 bg-surface-card/95 backdrop-blur-md border border-primary/40 px-4 py-2.5 flex items-center justify-between rounded-2xl shadow-xl mb-4 transition-all animate-in fade-in">
            <div className="flex items-center gap-2.5 min-w-0">
              <Badge variant="ai" className="text-[10px] shrink-0">{t('courses.focusMode')}</Badge>
              <span dir="auto" className="text-xs font-semibold text-foreground truncate max-w-md">{activeLesson?.title || course.title}</span>
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setIsFocusMode(false)}
                leftIcon={<Minimize2 className="w-3.5 h-3.5" />}
                className="text-xs border-surface-border hover:bg-surface-elevated text-foreground"
              >
                {t('courses.exitFocusShortcut')}
              </Button>
            </div>
          </div>
        )}

        {/* Navigation Breadcrumbs */}
        <Breadcrumbs
          items={[
            { label: t('nav.dashboard'), href: '/dashboard' },
            { label: t('nav.courses'), href: '/courses' },
            { label: course.title },
          ]}
          className="mb-1"
        />

        {/* Course Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-surface-border/60">
          <div className="space-y-1 max-w-3xl">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge variant={course.tier === 'FREE' ? 'secondary' : 'tier'}>
                {course.tier === 'FREE' ? t('courses.freeTrack') : t('courses.premiumTrack')}
              </Badge>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-surface-elevated text-foreground-secondary">
                {course.level === 'BEGINNER'
                  ? t('courses.beginner')
                  : course.level === 'INTERMEDIATE'
                  ? t('courses.intermediate')
                  : course.level === 'ADVANCED'
                  ? t('courses.advanced')
                  : course.level}
              </span>
              {isEnrolled && (
                <Badge variant="success" className="text-[10px]">
                  {t('common.verified')}
                </Badge>
              )}
            </div>

            <h1 dir="auto" className="text-xl sm:text-2xl font-bold text-foreground tracking-tight leading-snug">
              {course.title}
            </h1>

            <div className="flex items-center gap-2 pt-0.5">
              <Avatar
                name={instructorName}
                src={course.instructor?.avatar_url || undefined}
                size="xs"
              />
              <span className="text-xs text-foreground-secondary font-semibold">{instructorName}</span>
              <span className="text-xs text-muted-foreground">•</span>
              <span className="text-xs text-muted-foreground">{instructorInstitution}</span>
              <span className="text-xs text-muted-foreground">•</span>
              <span className="text-xs text-muted-foreground">{t('courses.studentsCount', { count: course.enrolled_count })}</span>
            </div>
          </div>

          {/* Enrollment / Progress Actions Header */}
          <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
            <Button
              size="sm"
              variant={isFocusMode ? 'primary' : 'secondary'}
              onClick={() => setIsFocusMode(!isFocusMode)}
              leftIcon={isFocusMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              title={isFocusMode ? t('courses.exitFocusShortcut') : t('courses.focusMode')}
              aria-pressed={isFocusMode}
            >
              {isFocusMode ? t('courses.exitFocus') : t('courses.focusMode')}
            </Button>
            {isEnrolled ? (
              <>
                <div className="min-w-[140px] hidden md:block">
                  <ProgressBar
                    value={progressPercent}
                    showLabel
                    colorScheme="gradient"
                    className="w-full"
                  />
                </div>
                {activeLesson && (
                  <Button
                    size="sm"
                    variant={completedLessonMap[activeLesson.id] ? 'secondary' : 'primary'}
                    leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
                    isLoading={isTogglingProgress}
                    onClick={() => handleToggleLessonComplete(activeLesson.id)}
                  >
                    {completedLessonMap[activeLesson.id] ? t('courses.completed') : t('courses.markComplete')}
                  </Button>
                )}
                {progressPercent >= 100 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      isLoading={isLoadingCert}
                      onClick={handleFetchCertificate}
                    >
                      {certificateData ? `Cert: ${certificateData.verification_code}` : 'View Certificate'}
                    </Button>
                    {certificateData && (
                      <Link
                        href={`/certificates/verify?code=${encodeURIComponent(certificateData.verification_code)}`}
                        className="text-xs font-medium text-brand-600 hover:underline"
                      >
                        Verify / Print
                      </Link>
                    )}
                    {certError && (
                      <span role="alert" className="text-xs text-rose-500">
                        {certError}
                      </span>
                    )}
                  </div>
                )}
              </>
            ) : (
              <Button
                size="md"
                variant="primary"
                isLoading={isEnrolling}
                onClick={
                  !hasAccessEntitlement
                    ? () => setIsCheckoutModalOpen(true)
                    : handleEnroll
                }
              >
                {course.tier === 'FREE' || !course.price_cents
                  ? t('courses.enrollFree')
                  : hasAccessEntitlement
                  ? t('courses.startEnterprise')
                  : t('courses.purchaseCourse', {
                      price: formatMonetaryAmount(course.price_cents, 'USD', language),
                    })}
              </Button>
            )}
          </div>
        </div>

        {/* Informational Alerts */}
        {enrollmentMessage && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-500/40 dark:text-emerald-200 text-xs flex items-center justify-between animate-in fade-in">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              {enrollmentMessage}
            </span>
            <button onClick={() => setEnrollmentMessage(null)} className="text-emerald-400 hover:text-foreground text-xs">
              ✕
            </button>
          </div>
        )}

        {enrollmentError && (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 dark:bg-amber-950/40 dark:border-amber-500/40 dark:text-amber-200 text-xs flex items-center justify-between animate-in fade-in">
            <span className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
              {enrollmentError}
            </span>
            <button onClick={() => setEnrollmentError(null)} className="text-amber-400 hover:text-foreground text-xs shrink-0 ms-2">
              ✕
            </button>
          </div>
        )}

        {/* Main Interface: Player + Tabs (Left) vs Curriculum Drawer (Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column (2 Cols): Lecture Player + Multi-Tab Workspace */}
          <div className="lg:col-span-2 space-y-6">
            {/* 16:9 Lecture Player Canvas */}
            <div className="relative aspect-video rounded-2xl bg-black border border-surface-border overflow-hidden shadow-2xl flex flex-col justify-between group">
              {/* Real Video Element if video_url is present and authorized */}
              {isAuthorizedToWatch && activeLesson?.video_url ? (
                <video
                  ref={videoRef}
                  src={activeLesson.video_url}
                  className="absolute inset-0 w-full h-full object-contain z-0"
                  onTimeUpdate={(e) => {
                    setCurrentProgressSec(Math.floor(e.currentTarget.currentTime));
                  }}
                  onLoadedMetadata={(e) => {
                    if (e.currentTarget.duration && !isNaN(e.currentTarget.duration)) {
                      setVideoDurationSec(Math.floor(e.currentTarget.duration));
                    }
                  }}
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  onEnded={() => setIsPlaying(false)}
                />
              ) : null}

              {/* Top Video Overlay Bar */}
              <div className="relative z-10 p-4 bg-gradient-to-b from-black/85 via-black/40 to-transparent flex items-center justify-between pointer-events-auto">
                <div className="flex items-center gap-2">
                  <Badge variant={activeLesson?.is_preview ? 'success' : 'ai'}>
                    {activeLesson?.is_preview ? t('courses.freePreview') : t('courses.verifiedLecture')}
                  </Badge>
                  <span dir="auto" className="text-xs text-white font-medium truncate max-w-sm">
                    {activeLesson?.title || t('courses.verifiedLecture')}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {slidesResource ? (
                    <a
                      href={slidesResource.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={t('courses.slides')}
                      className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors text-xs flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{t('courses.slides')}</span>
                    </a>
                  ) : null}
                  <button
                    type="button"
                    aria-label="Share lesson link"
                    onClick={() => {
                      if (typeof window !== 'undefined') {
                        navigator.clipboard?.writeText(window.location.href).catch(() => {});
                        toast.success('Lecture link copied to clipboard.');
                      }
                    }}
                    className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Center Playback Canvas / Lock State */}
              <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center z-10 pointer-events-none">
                {!isAuthorizedToWatch ? (
                  /* Locked Lesson Screen */
                  <div className="space-y-3 max-w-md bg-black/85 p-6 rounded-2xl border border-white/10 backdrop-blur-md pointer-events-auto">
                    <div className="w-12 h-12 rounded-2xl bg-surface-elevated text-amber-400 mx-auto flex items-center justify-center border border-surface-border">
                      <Lock className="w-6 h-6" />
                    </div>
                    <h3 className="text-sm font-bold text-white">{t('courses.enrollmentRequiredTitle')}</h3>
                    <p className="text-xs text-slate-300">
                      {t('courses.enrollmentRequiredDesc')}
                    </p>
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={
                        !hasAccessEntitlement
                          ? () => setIsCheckoutModalOpen(true)
                          : handleEnroll
                      }
                      isLoading={isEnrolling}
                    >
                      {course.tier === 'FREE' || !course.price_cents
                        ? t('courses.enrollFree')
                        : hasAccessEntitlement
                        ? t('courses.startEnterprise')
                        : t('courses.purchaseCourse', {
                            price: formatMonetaryAmount(course.price_cents, 'USD', language),
                          })}
                    </Button>
                  </div>
                ) : allLessons.length === 0 ? (
                  /* Zero Lessons Empty State */
                  <div className="space-y-2 max-w-md bg-black/75 p-6 rounded-2xl border border-white/10 backdrop-blur-sm pointer-events-auto">
                    <div className="w-12 h-12 rounded-2xl bg-surface-elevated text-brand-indigo-400 mx-auto flex items-center justify-center border border-surface-border">
                      <BookOpen className="w-6 h-6" />
                    </div>
                    <h3 className="text-sm font-bold text-white">{t('courses.curriculumEmptyTitle')}</h3>
                    <p className="text-xs text-slate-300">
                      {t('courses.curriculumEmptyDesc')}
                    </p>
                  </div>
                ) : !activeLesson?.video_url ? (
                  /* Honest Video Stream In Preparation Screen */
                  <div className="space-y-2 max-w-md bg-black/75 p-6 rounded-2xl border border-white/10 backdrop-blur-sm pointer-events-auto">
                    <div className="w-12 h-12 rounded-2xl bg-surface-elevated text-slate-400 mx-auto flex items-center justify-center border border-surface-border">
                      <Video className="w-6 h-6" />
                    </div>
                    <h3 className="text-sm font-bold text-white">{t('courses.streamPreparingTitle')}</h3>
                    <p className="text-xs text-slate-300">
                      {t('courses.streamPreparingDesc')}
                    </p>
                  </div>
                ) : (
                  /* Active Player Controls */
                  <button
                    onClick={handleTogglePlay}
                    aria-label={isPlaying ? 'Pause lecture' : 'Play lecture'}
                    className={`w-16 h-16 rounded-full bg-brand-indigo-600/90 hover:bg-brand-indigo-500 text-white flex items-center justify-center shadow-xl hover:scale-105 transition-all backdrop-blur-sm pointer-events-auto ${
                      isPlaying ? 'opacity-0 group-hover:opacity-100' : 'opacity-100'
                    }`}
                  >
                    {isPlaying ? <Pause className="w-7 h-7" /> : <Play className="w-7 h-7 ml-1" />}
                  </button>
                )}
              </div>

              {/* Bottom Video Controls Scrubber Bar */}
              <div className="relative z-10 p-4 bg-gradient-to-t from-black/90 via-black/50 to-transparent space-y-2 pointer-events-auto">
                <div
                  role="slider"
                  aria-label="Video playback progress"
                  aria-valuenow={currentProgressSec}
                  aria-valuemin={0}
                  aria-valuemax={effectiveDurationSec}
                  tabIndex={0}
                  className="w-full h-1.5 rounded-full bg-white/20 cursor-pointer overflow-hidden relative focus:outline-none focus:ring-1 focus:ring-brand-indigo-400"
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowRight') handleSeek(currentProgressSec + 5);
                    if (e.key === 'ArrowLeft') handleSeek(currentProgressSec - 5);
                  }}
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const clickX = e.clientX - rect.left;
                    const percent = clickX / rect.width;
                    handleSeek(Math.round(percent * effectiveDurationSec));
                  }}
                >
                  <div
                    className="h-full bg-brand-indigo-500 rounded-full"
                    style={{
                      width: `${((currentProgressSec / effectiveDurationSec) * 100) || 0}%`,
                    }}
                  />
                </div>

                <div className="flex items-center justify-between text-xs text-white">
                  <div className="flex items-center gap-3">
                    <button
                      onClick={handleTogglePlay}
                      className="hover:text-brand-indigo-400 transition-colors"
                      aria-label={isPlaying ? 'Pause' : 'Play'}
                    >
                      {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    </button>
                    <button
                      onClick={() => handleSeek(currentProgressSec - 10)}
                      className="hover:text-brand-indigo-400 transition-colors"
                      aria-label="Rewind 10 seconds"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                    <span className="font-mono text-[11px] text-slate-300">
                      {formatTime(currentProgressSec)} / {formatTime(effectiveDurationSec)}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1 font-mono text-[11px] bg-white/10 px-2 py-0.5 rounded">
                      {['1x', '1.25x', '1.5x', '2x'].map((spd) => (
                        <button
                          key={spd}
                          onClick={() => handleSpeedChange(spd)}
                          className={`px-1 rounded ${
                            playbackSpeed === spd
                              ? 'bg-brand-indigo-500 text-white font-bold'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          {spd}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      aria-label="Toggle fullscreen"
                      onClick={() => {
                        if (videoRef.current?.requestFullscreen) {
                          videoRef.current.requestFullscreen();
                        }
                      }}
                      className="p-1 rounded hover:bg-white/10 text-slate-300 hover:text-white transition-colors focus:outline-none"
                    >
                      <Maximize2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Interactive Multi-Tab Learning Workspace */}
            <div className="space-y-4">
              <div className="flex items-center gap-2 border-b border-surface-border pb-2 overflow-x-auto no-scrollbar">
                {[
                  { id: 'notes' as const, label: t('courses.tabNotes'), icon: BookOpen },
                  { id: 'lab' as const, label: t('courses.tabLab'), icon: Code2 },
                  { id: 'companion' as const, label: t('courses.tabCompanion'), icon: Sparkles },
                  { id: 'transcript' as const, label: t('courses.tabTranscript'), icon: FileText },
                  { id: 'resources' as const, label: t('courses.tabResources'), icon: FileDown },
                  { id: 'qa' as const, label: t('courses.tabQa'), icon: MessageSquare },
                ].map((tabItem) => {
                  const Icon = tabItem.icon;
                  const isActive = activeTab === tabItem.id;
                  return (
                    <button
                      key={tabItem.id}
                      onClick={() => setActiveTab(tabItem.id)}
                      className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                        isActive
                          ? 'bg-primary text-white shadow-sm'
                          : 'text-muted-foreground hover:text-foreground hover:bg-surface-elevated'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{tabItem.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Tab 1: Notes & Concepts */}
              {activeTab === 'notes' && (
                <Card variant="elevated" className="p-6 space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-surface-border/60">
                    <h2 dir="auto" className="text-sm font-bold text-foreground flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-primary" />{' '}
                      {activeLesson?.title || t('courses.tabNotes')}
                    </h2>
                    <span className="text-[10px] font-mono text-emerald-700 bg-emerald-50 dark:text-emerald-400 dark:bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-500/30">
                      {t('courses.peerVerified')}
                    </span>
                  </div>

                  {activeLesson?.content ? (
                    <div dir="auto" className="prose dark:prose-invert prose-xs text-foreground-secondary leading-relaxed font-sans space-y-3 whitespace-pre-line">
                      {activeLesson.content}
                    </div>
                  ) : !isEnrolled && !activeLesson?.is_preview ? (
                    <div className="p-8 text-center space-y-3 rounded-xl bg-surface-subtle/50 border border-surface-border">
                      <Lock className="w-8 h-8 text-amber-400 mx-auto" />
                      <h3 className="text-sm font-bold text-foreground">{t('courses.notesRestrictedTitle')}</h3>
                      <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                        {t('courses.notesRestrictedDesc')}
                      </p>
                      <Button size="sm" onClick={handleEnroll} isLoading={isEnrolling}>
                        {t('courses.enrollToUnlock')}
                      </Button>
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground italic">{t('courses.noNotes')}</p>
                  )}
                </Card>
              )}

              {/* Tab 2: Code Lab */}
              {activeTab === 'lab' && (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                        <Code2 className="w-4 h-4 text-cyan-600 dark:text-cyan-400" /> {t('courses.playgroundTitle')}
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        {t('courses.playgroundDesc')}
                      </p>
                    </div>
                    {activeLesson?.code_lab && (
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={handleResetCode}
                          leftIcon={<RotateCcw className="w-3 h-3" />}
                        >
                          {t('courses.resetCode')}
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={handleCopyCode}
                          leftIcon={copiedCode ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        >
                          {copiedCode ? t('courses.copied') : t('courses.copyCode')}
                        </Button>
                        <Button
                          size="sm"
                          variant="primary"
                          isLoading={isRunningSandbox}
                          disabled={!userCode.trim()}
                          onClick={handleRunSandbox}
                        >
                          Run Sandbox
                        </Button>
                      </div>
                    )}
                  </div>

                  {activeLesson?.code_lab ? (
                    <div className="space-y-3">
                      <div className="rounded-xl border border-surface-border bg-surface-subtle overflow-hidden" dir="ltr">
                        <div className="px-4 py-2 bg-surface-base border-b border-surface-border flex items-center justify-between text-xs">
                          <span className="font-mono text-foreground-secondary font-semibold flex items-center gap-2">
                            <Code2 className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                            {activeLesson.code_lab.filename || 'solution'}
                          </span>
                          <Badge variant="tier" className="text-[10px] uppercase">
                            {activeLesson.code_lab.language}
                          </Badge>
                        </div>
                        <textarea
                          value={userCode}
                          onChange={(e) => setUserCode(e.target.value)}
                          spellCheck={false}
                          className="w-full h-64 p-4 font-mono text-xs bg-surface-subtle text-foreground resize-y focus:outline-none focus:ring-1 focus:ring-primary/30/50 leading-relaxed"
                          placeholder="Write your solution here..."
                        />
                      </div>

                      {activeLesson.code_lab.test_assertions && (
                        <Card variant="elevated" className="p-4 space-y-2">
                          <h3 className="text-xs font-bold text-foreground flex items-center gap-2">
                            <Sparkles className="w-3.5 h-3.5 text-amber-400" /> {t('courses.targetAssertions')}
                          </h3>
                          <CodeBlock
                            code={activeLesson.code_lab.test_assertions}
                            language={activeLesson.code_lab.language}
                            filename="assertions"
                          />
                        </Card>
                      )}

                      <div className="p-3 rounded-lg bg-surface-elevated/40 border border-surface-border/60 text-[11px] text-muted-foreground flex items-start gap-2">
                        <Sparkles className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                        <p>
                          {t('courses.sandboxNotice')}
                        </p>
                      </div>
                      {sandboxOutput && (
                        <Card variant="elevated" className="p-3 space-y-1.5 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-foreground">
                              Sandbox Status: {sandboxOutput.status}
                            </span>
                            <Badge variant={sandboxOutput.passed ? 'success' : 'secondary'}>
                              {sandboxOutput.passed ? 'PASSED' : 'NOT PASSED'}
                            </Badge>
                          </div>
                          {sandboxOutput.stdout && (
                            <pre className="p-2 rounded bg-surface-base font-mono text-[11px] overflow-x-auto">{sandboxOutput.stdout}</pre>
                          )}
                          {sandboxOutput.stderr && (
                            <pre className="p-2 rounded bg-rose-950/20 text-rose-400 font-mono text-[11px] overflow-x-auto">{sandboxOutput.stderr}</pre>
                          )}
                        </Card>
                      )}
                    </div>
                  ) : (
                    <Card className="p-8 text-center text-xs text-muted-foreground">
                      {t('courses.noCodeLab')}
                    </Card>
                  )}
                </div>
              )}

              {/* Tab: AI Companion & Socratic Tutor */}
              {activeTab === 'companion' && (
                <div dir={companionLocaleOption.dir} className="space-y-4">
                  {/* Companion Header Controls */}
                  <Card variant="elevated" className="p-4 space-y-3">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-surface-border/60">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                            <Sparkles className="w-4 h-4 text-primary" /> {companionLocaleStrings.companionTitle}
                          </h2>
                          <Badge variant="secondary" className="text-[10px] font-mono">
                            {companionSessionId ? 'Continuous Session Active' : 'New Session'}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Server-side streaming AI grounded in peer-reviewed literature, lesson context, and safety guardrails.
                        </p>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setShowAdaptiveDrawer(!showAdaptiveDrawer);
                            if (!adaptiveData) fetchAdaptiveRecommendations();
                          }}
                          className="text-xs flex items-center gap-1.5"
                        >
                          <Target className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                          <span>{showAdaptiveDrawer ? 'Hide Mastery & SM-2' : companionLocaleStrings.adaptiveLabel}</span>
                        </Button>
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={handleGenerateLessonAssessment}
                          isLoading={isGeneratingAssessment}
                          className="text-xs flex items-center gap-1.5"
                        >
                          <Brain className="w-3.5 h-3.5" />
                          <span>{companionLocaleStrings.knowledgeCheckLabel}</span>
                        </Button>
                      </div>
                    </div>

                    {/* Controls row: Mode, Level, Language & Age Safety Calibration */}
                    <div className="flex flex-col gap-2.5 pt-1">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[11px] font-mono text-muted-foreground">Mode:</span>
                          {[
                            { id: 'EXPLANATION' as const, label: 'Concept Breakdown' },
                            { id: 'SOCRATIC' as const, label: 'Socratic Dialogue' },
                            { id: 'PROOF' as const, label: 'Formal Proof' },
                            { id: 'CODE_ANALYSIS' as const, label: 'Code Review' },
                          ].map((m) => (
                            <button
                              key={m.id}
                              onClick={() => setCompanionMode(m.id)}
                              className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                                companionMode === m.id
                                  ? 'bg-primary text-white shadow-sm'
                                  : 'bg-surface-subtle text-muted-foreground hover:text-foreground hover:bg-surface-elevated'
                              }`}
                            >
                              {m.label}
                            </button>
                          ))}
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-mono text-muted-foreground">Level:</span>
                          {(['BEGINNER', 'INTERMEDIATE', 'ADVANCED'] as const).map((lvl) => (
                            <button
                              key={lvl}
                              onClick={() => setCompanionLevel(lvl)}
                              className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase transition-colors ${
                                companionLevel === lvl
                                  ? 'bg-slate-200 text-slate-900 font-bold'
                                  : 'text-muted-foreground hover:text-foreground'
                              }`}
                            >
                              {lvl}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-surface-border/40 text-[11px]">
                        <div className="flex items-center gap-2">
                          <Globe className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                          <span className="font-mono text-muted-foreground">Language:</span>
                          <select
                            aria-label="Companion response language"
                            value={companionLanguage}
                            onChange={(e) => setCompanionLanguage(e.target.value)}
                            className="bg-surface-subtle border border-surface-border rounded px-2 py-0.5 text-[11px] text-foreground focus:outline-none"
                          >
                            {AI_SUPPORTED_LANGUAGES.map((l) => (
                              <option key={l.code} value={l.code}>
                                {l.nativeLabel}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="flex items-center gap-2">
                          <Shield className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="font-mono text-muted-foreground">Age Calibration:</span>
                          <select
                            aria-label="Learner age group"
                            value={companionAgeGroup}
                            onChange={(e) => setCompanionAgeGroup(e.target.value as LearningAgeGroup)}
                            className="bg-surface-subtle border border-surface-border rounded px-2 py-0.5 text-[11px] text-foreground focus:outline-none"
                          >
                            {AI_AGE_GROUPS.map((g) => (
                              <option key={g.id} value={g.id}>
                                {g.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  </Card>

                  {/* Adaptive Mastery & SM-2 Retention Drawer */}
                  {showAdaptiveDrawer && (
                    <Card variant="elevated" className="p-5 space-y-4 border-primary/40 bg-brand-indigo-950/10">
                      <div className="flex items-center justify-between pb-2 border-b border-surface-border/60">
                        <div className="flex items-center gap-2">
                          <Target className="w-4 h-4 text-primary" />
                          <h3 className="text-sm font-bold text-foreground">
                            Adaptive Mastery &amp; SM-2 Spaced Repetition
                          </h3>
                        </div>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={fetchAdaptiveRecommendations}
                          isLoading={isLoadingAdaptive}
                          className="h-7 text-xs text-muted-foreground hover:text-foreground"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                        </Button>
                      </div>

                      {isLoadingAdaptive && !adaptiveData ? (
                        <div className="p-6 text-center text-xs text-muted-foreground">Loading mastery evidence...</div>
                      ) : adaptiveData ? (
                        <div className="space-y-4">
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            <div className="p-3 rounded-lg bg-surface-subtle border border-surface-border">
                              <span className="text-[10px] font-mono text-muted-foreground">OVERALL RETENTION</span>
                              <div className="flex items-center justify-between mt-1">
                                <span className="text-xl font-bold text-foreground">
                                  {adaptiveData.overall_mastery_percentage}%
                                </span>
                                <MasteryBadge masteryPercentage={adaptiveData.overall_mastery_percentage} className="text-[9px]" />
                              </div>
                            </div>
                            <div className="p-3 rounded-lg bg-surface-subtle border border-surface-border">
                              <span className="text-[10px] font-mono text-muted-foreground">CONCEPTS TRACKED</span>
                              <div className="text-xl font-bold text-cyan-600 dark:text-cyan-400 mt-1">
                                {adaptiveData.total_concepts_tracked}
                              </div>
                            </div>
                            <div className="p-3 rounded-lg bg-surface-subtle border border-surface-border">
                              <span className="text-[10px] font-mono text-muted-foreground">REVIEWS DUE (SM-2)</span>
                              <div className="text-xl font-bold text-amber-400 mt-1">
                                {adaptiveData.due_reviews.length}
                              </div>
                            </div>
                            <div className="p-3 rounded-lg bg-surface-subtle border border-surface-border">
                              <span className="text-[10px] font-mono text-muted-foreground">KNOWLEDGE GAPS</span>
                              <div className="text-xl font-bold text-rose-400 mt-1">
                                {adaptiveData.knowledge_gaps.length}
                              </div>
                            </div>
                          </div>

                          {/* Recommended Actions */}
                          {adaptiveData.recommended_actions.length > 0 && (
                            <div className="space-y-2">
                              <h4 className="text-xs font-semibold text-foreground-secondary">Recommended Next Steps:</h4>
                              <div className="space-y-2">
                                {adaptiveData.recommended_actions.map((act, idx) => (
                                  <div
                                    key={idx}
                                    className="p-3 rounded-lg bg-surface-subtle border border-surface-border/60 flex items-start justify-between gap-3 text-xs"
                                  >
                                    <div className="space-y-1">
                                      <div className="flex items-center gap-2">
                                        <Badge
                                          variant={act.priority === 'HIGH' ? 'warning' : 'secondary'}
                                          className="text-[9px]"
                                        >
                                          {act.priority} PRIORITY
                                        </Badge>
                                        <span className="font-semibold text-foreground">{act.title}</span>
                                      </div>
                                      <p className="text-muted-foreground">{act.reason}</p>
                                    </div>
                                    {act.concept_tag && (
                                      <Button
                                        size="sm"
                                        variant="secondary"
                                        className="text-[11px] h-7 shrink-0"
                                        onClick={() => {
                                          handleSendCompanionQuery(
                                            `Explain the core invariant and common mistakes for concept: ${act.concept_tag}`
                                          );
                                          setShowAdaptiveDrawer(false);
                                        }}
                                      >
                                        Study Now
                                      </Button>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground text-center py-4">
                          Complete a lesson knowledge check to build your personalized mastery schedule.
                        </p>
                      )}
                    </Card>
                  )}

                  {/* Lesson Knowledge Check Modal/Inline View */}
                  {companionAssessment && (
                    <Card variant="elevated" className="p-5 space-y-4 border-brand-cyan-500/40 bg-surface-elevated/90">
                      <div className="flex items-center justify-between pb-3 border-b border-surface-border/60">
                        <div>
                          <div className="flex items-center gap-2">
                            <Brain className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                            <h3 className="text-sm font-bold text-foreground">
                              Lesson Assessment: {companionAssessment.topic}
                            </h3>
                          </div>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            Adaptive quiz questions with SM-2 spaced repetition tracking.
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setCompanionAssessment(null)}
                          className="h-7 text-xs text-muted-foreground"
                        >
                          Close Quiz
                        </Button>
                      </div>

                      {/* Assessment Result Banner */}
                      {assessmentResult ? (
                        <div className="space-y-4">
                          <div
                            className={`p-4 rounded-xl border ${
                              assessmentResult.passed
                                ? 'bg-emerald-950/20 border-emerald-500/40 text-emerald-300'
                                : 'bg-rose-950/20 border-rose-500/40 text-rose-300'
                            } flex items-center justify-between`}
                          >
                            <div className="space-y-1">
                              <h4 className="text-sm font-bold">
                                {assessmentResult.passed ? 'Assessment Passed!' : 'Needs Revision'}
                              </h4>
                              <p className="text-xs opacity-90">
                                Score: {assessmentResult.score} / {assessmentResult.total_questions} (
                                {assessmentResult.percentage}%) — Concept mastery updated in database.
                              </p>
                            </div>
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={handleGenerateLessonAssessment}
                              isLoading={isGeneratingAssessment}
                            >
                              Retake Quiz
                            </Button>
                          </div>

                          <div className="space-y-3">
                            {assessmentResult.detailed_feedback.map((fb, idx) => (
                              <div
                                key={idx}
                                className={`p-3 rounded-lg border text-xs space-y-1.5 ${
                                  fb.is_correct
                                    ? 'border-emerald-500/30 bg-emerald-950/10'
                                    : 'border-rose-500/30 bg-rose-950/10'
                                }`}
                              >
                                <div className="flex items-center justify-between font-semibold">
                                  <span className="text-foreground">Question {idx + 1}</span>
                                  <Badge
                                    variant={fb.is_correct ? 'success' : 'secondary'}
                                    className="text-[9px]"
                                  >
                                    {fb.is_correct ? 'Correct' : 'Incorrect'}
                                  </Badge>
                                </div>
                                <p className="text-foreground-secondary">{fb.explanation}</p>
                                <div className="text-[10px] font-mono text-muted-foreground">
                                  Concept Invariant: {fb.concept_tag}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : (
                        /* Question options */
                        <div className="space-y-5">
                          {companionAssessment.questions.map((q, qIdx) => (
                            <div key={q.id} className="space-y-2 p-3.5 rounded-xl bg-surface-subtle border border-surface-border">
                              <div className="flex items-start justify-between gap-2">
                                <h4 className="text-xs font-semibold text-foreground">
                                  {qIdx + 1}. {q.prompt}
                                </h4>
                                <Badge variant="secondary" className="text-[9px] font-mono">
                                  {q.concept_tag}
                                </Badge>
                              </div>

                              <div className="space-y-1.5 pt-1">
                                {q.options.map((opt, optIdx) => (
                                  <label
                                    key={optIdx}
                                    className={`flex items-center gap-2.5 p-2.5 rounded-lg text-xs cursor-pointer border transition-colors ${
                                      companionAnswers[q.id] === optIdx
                                        ? 'bg-brand-indigo-950/40 border-primary/70 text-foreground'
                                        : 'bg-surface-elevated/40 border-surface-border/40 text-foreground-secondary hover:bg-surface-elevated'
                                    }`}
                                  >
                                    <input
                                      type="radio"
                                      name={q.id}
                                      checked={companionAnswers[q.id] === optIdx}
                                      onChange={() =>
                                        setCompanionAnswers((prev) => ({
                                          ...prev,
                                          [q.id]: optIdx,
                                        }))
                                      }
                                      className="text-brand-indigo-600 focus:ring-primary/30"
                                    />
                                    <span>{opt}</span>
                                  </label>
                                ))}
                              </div>
                            </div>
                          ))}

                          <Button
                            size="sm"
                            variant="primary"
                            onClick={handleSubmitLessonAssessment}
                            isLoading={isSubmittingAssessment}
                            disabled={
                              Object.keys(companionAnswers).length !== companionAssessment.questions.length
                            }
                            className="w-full text-xs"
                          >
                            Submit Answers for Grading &amp; Mastery Tracking
                          </Button>
                        </div>
                      )}
                    </Card>
                  )}

                  {/* Chat Conversation Thread */}
                  <Card variant="elevated" className="p-4 space-y-4">
                    <div className="space-y-4 max-h-[500px] overflow-y-auto pe-1">
                      {companionMessages.map((msg) => (
                        <div
                          key={msg.id}
                          className={`flex gap-3 ${
                            msg.sender === 'user' ? 'justify-end' : 'justify-start'
                          }`}
                        >
                          {msg.sender === 'ai' && (
                            <div className="w-8 h-8 rounded-full bg-primary/20 border border-primary/30 flex items-center justify-center shrink-0 mt-0.5">
                              <Sparkles className="w-4 h-4 text-primary" />
                            </div>
                          )}

                          <div
                            className={`max-w-[85%] rounded-2xl p-4 text-xs space-y-2.5 leading-relaxed ${
                              msg.sender === 'user'
                                ? 'bg-primary text-white'
                                : 'bg-surface-subtle border border-surface-border text-foreground'
                            }`}
                          >
                            {msg.sender === 'ai' && (
                              <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-surface-border/60 text-[10px]">
                                <span className="font-semibold text-primary">
                                  Learnova Academic AI Companion
                                </span>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {msg.safety_status && msg.safety_status !== 'SAFE' && (
                                    <span className="px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-300 border border-rose-500/30 font-sans">
                                      Guardrail: {msg.safety_status}
                                    </span>
                                  )}
                                  <span
                                    className={`px-1.5 py-0.5 rounded font-mono ${
                                      msg.is_fallback
                                        ? 'bg-amber-500/10 text-amber-300 border border-amber-500/30'
                                        : 'bg-brand-indigo-500/15 text-primary border border-primary/30'
                                    }`}
                                  >
                                    {msg.is_fallback
                                      ? companionLocaleStrings.fallbackBadge
                                      : msg.provider || companionLocaleStrings.liveBadge}
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20 font-sans">
                                    {companionLocaleStrings.aiNoticeBadge}
                                  </span>
                                </div>
                              </div>
                            )}

                            <p className="whitespace-pre-line">
                              {msg.text || (isGeneratingCompanion && msg.sender === 'ai' ? 'Streaming response...' : '')}
                            </p>

                            {msg.codeSnippet && (
                              <div className="pt-1">
                                <CodeBlock
                                  code={msg.codeSnippet.code}
                                  language={msg.codeSnippet.language}
                                  filename={msg.codeSnippet.filename || 'invariant-sample.ts'}
                                />
                              </div>
                            )}

                            {msg.citations && msg.citations.length > 0 && (
                              <div className="pt-2 border-t border-surface-border/40 space-y-1">
                                <span className="text-[10px] font-mono text-muted-foreground uppercase flex items-center gap-1">
                                  <BookOpen className="w-3 h-3 text-muted-foreground" /> Literature References:
                                </span>
                                <ul className="list-disc list-inside text-[10px] text-muted-foreground space-y-0.5">
                                  {msg.citations.map((c, i) => (
                                    <li key={i}>{c}</li>
                                  ))}
                                </ul>
                              </div>
                            )}

                            {msg.follow_up_questions && msg.follow_up_questions.length > 0 && (
                              <div className="pt-2 border-t border-surface-border/40 space-y-1.5">
                                <span className="text-[10px] font-mono text-primary">
                                  Deepen Concept (Quick Prompts):
                                </span>
                                <div className="flex flex-wrap gap-1.5">
                                  {msg.follow_up_questions.map((q, idx) => (
                                    <button
                                      key={idx}
                                      onClick={() => handleSendCompanionQuery(q)}
                                      className="text-start text-[11px] px-2.5 py-1 rounded bg-surface-elevated hover:bg-primary/20 border border-surface-border hover:border-primary/50 text-foreground-secondary hover:text-foreground transition-colors"
                                    >
                                      {q}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      ))}

                      {isGeneratingCompanion && (
                        <div className="flex gap-3 items-center text-xs text-muted-foreground ps-2">
                          <Sparkles className="w-4 h-4 text-primary animate-spin" />
                          <span>Streaming peer-reviewed conceptual guidance...</span>
                        </div>
                      )}
                    </div>

                    {companionError && (
                      <div className="p-3 rounded-lg bg-rose-950/30 border border-rose-500/40 text-xs text-rose-300 flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                        <span>{companionError}</span>
                      </div>
                    )}

                    {/* Chat Input */}
                    <div className="pt-2 border-t border-surface-border/60 space-y-2">
                      <div className="text-[10px] text-muted-foreground flex items-center justify-between">
                        <span>
                          Active Context: <strong>{activeLesson?.title || 'Lesson Invariants'}</strong> ({companionLevel} • {companionLanguage.toUpperCase()} • {companionAgeGroup})
                        </span>
                        <span className="font-mono">Server-Side Streaming &amp; Guardrails</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={companionInput}
                          onChange={(e) => setCompanionInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSendCompanionQuery();
                          }}
                          disabled={isGeneratingCompanion}
                          placeholder={companionLocaleStrings.askPlaceholder}
                          className="flex-1 bg-surface-subtle border border-surface-border rounded-lg px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
                        />
                        {isGeneratingCompanion ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={handleStopCompanionStream}
                          >
                            <Square className="w-3.5 h-3.5" />
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => handleSendCompanionQuery()}
                            disabled={!companionInput.trim()}
                          >
                            <Send className="w-3.5 h-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>
                  </Card>
                </div>
              )}

              {/* Tab 3: Transcript */}
              {activeTab === 'transcript' && (
                <Card variant="elevated" className="p-5 space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-surface-border/60">
                    <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                      <FileText className="w-4 h-4 text-primary" /> {t('courses.transcriptTitle')}
                    </h2>
                    <span className="text-[10px] text-muted-foreground">{t('courses.jumpTimestampHint')}</span>
                  </div>
                  {activeLesson?.transcript && activeLesson.transcript.length > 0 ? (
                    <div className="space-y-2 text-xs">
                      {activeLesson.transcript.map((seg, idx) => {
                        const nextSeg = activeLesson.transcript?.[idx + 1];
                        const isActive =
                          currentProgressSec >= seg.timestamp_sec &&
                          (!nextSeg || currentProgressSec < nextSeg.timestamp_sec);

                        return (
                          <div
                            key={idx}
                            onClick={() => handleJumpToTimestamp(seg.timestamp_sec)}
                            className={`p-2.5 rounded-xl cursor-pointer transition-all flex items-start gap-3 border ${
                              isActive
                                ? 'bg-blue-50 border-blue-300 text-blue-950 dark:bg-indigo-950/40 dark:border-indigo-500/50 dark:text-foreground font-medium shadow-sm'
                                : 'hover:bg-surface-elevated border-transparent text-foreground-secondary'
                            }`}
                          >
                            <span className="font-mono text-primary font-semibold shrink-0 flex items-center gap-1" dir="ltr">
                              <Clock className="w-3 h-3" />
                              {seg.label}
                            </span>
                            <p dir="auto" className="leading-relaxed">{seg.text}</p>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      {t('courses.noTranscript')}
                    </p>
                  )}
                </Card>
              )}

              {/* Tab 4: Resources */}
              {activeTab === 'resources' && (
                <Card variant="elevated" className="p-5 space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-surface-border/60">
                    <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                      <FileDown className="w-4 h-4 text-primary" /> {t('courses.resourcesTitle')}
                    </h2>
                    <span className="text-xs text-muted-foreground font-mono">
                      {t('courses.assetsCount', { count: activeLesson?.resources?.length || 0 })}
                    </span>
                  </div>

                  {activeLesson?.resources && activeLesson.resources.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {activeLesson.resources.map((res, idx) => (
                        <a
                          key={idx}
                          href={res.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-3 rounded-xl bg-surface-subtle hover:bg-surface-elevated border border-surface-border hover:border-primary/50 transition-all flex items-center justify-between group"
                        >
                          <div className="space-y-1 min-w-0 pe-2">
                            <div className="flex items-center gap-2">
                              <Badge variant="tier" className="text-[9px] uppercase">
                                {res.type}
                              </Badge>
                              {res.size_bytes && (
                                <span className="text-[10px] font-mono text-muted-foreground" dir="ltr">
                                  {(res.size_bytes / 1024).toFixed(1)} KB
                                </span>
                              )}
                            </div>
                            <h3 dir="auto" className="text-xs font-semibold text-foreground group-hover:text-primary truncate">
                              {res.title}
                            </h3>
                          </div>
                          <Download className="w-4 h-4 text-muted-foreground group-hover:text-foreground shrink-0" />
                        </a>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground py-4 text-center">
                      {t('courses.noResources')}
                    </p>
                  )}
                </Card>
              )}

              {/* Tab 5: Q&A */}
              {activeTab === 'qa' && (
                <Card variant="elevated" className="p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-surface-border">
                    <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                      <MessageSquare className="w-4 h-4 text-primary" /> {t('courses.qaTitle')}
                    </h2>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setActiveTab('companion')}
                      >
                        {t('courses.askAiTutorBtn')}
                      </Button>
                      <Link href={`/explore?compose=1`}>
                        <Button size="sm" variant="primary">
                          {t('courses.askCommunityBtn')}
                        </Button>
                      </Link>
                    </div>
                  </div>
                  <p dir="auto" className="text-xs text-muted-foreground leading-relaxed">
                    {activeLesson?.title || course.title}
                  </p>
                </Card>
              )}
            </div>
          </div>

          {/* Right Column (1 Col): Curriculum & Modules Drawer (Syllabus) */}
          <div className="space-y-4">
            <Card variant="elevated" className="p-5 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-surface-border/60">
                <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-primary" /> {t('courses.syllabusTitle')}
                </h3>
                <span className="text-xs font-mono text-muted-foreground">
                  {t('courses.doneProgress', { completed: completedLessonsCount, total: totalLessonsCount })}
                </span>
              </div>

              {modules.length === 0 ? (
                <p className="text-xs text-muted-foreground py-4 text-center">
                  {t('courses.noModules')}
                </p>
              ) : (
                <Accordion className="space-y-3">
                  {modules.map((m) => {
                    const moduleLessons = m.lessons || [];
                    const isOpen = moduleLessons.some((l) => l.id === activeLessonId);

                    return (
                      <AccordionItem
                        key={m.id}
                        id={m.id}
                        title={m.title}
                        defaultOpen={isOpen}
                      >
                        <div className="space-y-1 pt-1">
                          {moduleLessons.map((lesson) => {
                            const isCurrent = lesson.id === activeLessonId;
                            const isDone = !!completedLessonMap[lesson.id];
                            const isLocked = !isEnrolled && !lesson.is_preview;

                            return (
                              <div
                                key={lesson.id}
                                onClick={() => setActiveLessonId(lesson.id)}
                                className={`p-2.5 rounded-xl cursor-pointer transition-all flex items-center justify-between text-xs ${
                                  isCurrent
                                    ? 'bg-blue-50 border border-blue-300 text-blue-950 dark:bg-indigo-600/20 dark:border-indigo-500/50 dark:text-foreground font-medium'
                                    : 'hover:bg-surface-elevated/70 text-foreground-secondary'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0 pe-2">
                                  {isEnrolled ? (
                                    <button
                                      type="button"
                                      aria-label={isDone ? t('courses.completed') : t('courses.markComplete')}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleToggleLessonComplete(lesson.id);
                                      }}
                                      className="shrink-0"
                                    >
                                      <CheckCircle2
                                        className={`w-4 h-4 ${
                                          isDone
                                            ? 'text-emerald-400 fill-emerald-400/20'
                                            : 'text-muted-foreground hover:text-muted-foreground'
                                        }`}
                                      />
                                    </button>
                                  ) : isLocked ? (
                                    <Lock className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                                  ) : (
                                    <span className="text-[9px] font-bold text-emerald-700 bg-emerald-50 dark:text-emerald-400 dark:bg-emerald-950/60 px-1 rounded border border-emerald-200 dark:border-emerald-500/30">
                                      {t('courses.freeLabel')}
                                    </span>
                                  )}
                                  <span dir="auto" className="truncate">{lesson.title}</span>
                                </div>
                                <span className="font-mono text-[10px] text-muted-foreground shrink-0">
                                  {lesson.duration_minutes ? `${lesson.duration_minutes}m` : t('courses.lessons')}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </AccordionItem>
                    );
                  })}
                </Accordion>
              )}

              {/* Bottom Navigation Controls */}
              {allLessons.length > 1 && (
                <div className="pt-3 border-t border-surface-border/60 flex items-center justify-between gap-2">
                  <Button
                    size="sm"
                    variant="ghost"
                    leftIcon={<ChevronLeft className="w-4 h-4 rtl:rotate-180" />}
                    disabled={allLessons.findIndex((l) => l.id === activeLessonId) <= 0}
                    onClick={() => {
                      const idx = allLessons.findIndex((l) => l.id === activeLessonId);
                      if (idx > 0) setActiveLessonId(allLessons[idx - 1].id);
                    }}
                  >
                    {t('courses.previous')}
                  </Button>
                  <Button
                    size="sm"
                    variant="primary"
                    rightIcon={<ChevronRight className="w-4 h-4 rtl:rotate-180" />}
                    disabled={
                      allLessons.findIndex((l) => l.id === activeLessonId) >= allLessons.length - 1
                    }
                    onClick={() => {
                      const idx = allLessons.findIndex((l) => l.id === activeLessonId);
                      if (idx < allLessons.length - 1) {
                        setActiveLessonId(allLessons[idx + 1].id);
                      }
                    }}
                  >
                    {t('courses.nextLesson')}
                  </Button>
                </div>
              )}
            </Card>
          </div>
        </div>

        {/* Premium Course Checkout Modal (M6.4) */}
        {course && (
          <Dialog
            isOpen={isCheckoutModalOpen}
            onClose={() => setIsCheckoutModalOpen(false)}
            title={t('courses.unlockModalTitle')}
            description={t('courses.unlockModalDesc')}
            maxWidth="md"
          >
            <div className="space-y-5 pt-2">
              {checkoutError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-500/30 dark:text-rose-300 text-xs rounded-xl flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{checkoutError}</span>
                </div>
              )}

              {/* Course Order Summary */}
              <div className="p-4 rounded-xl bg-surface-subtle border border-surface-border space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">{t('courses.courseTrackLabel')}</span>
                  <span dir="auto" className="font-semibold text-foreground truncate max-w-[240px]">{course.title}</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">{t('courses.accessLevelLabel')}</span>
                  <span className="font-mono text-amber-400">{t('courses.lifetimeAccess')}</span>
                </div>
                <div className="pt-2 border-t border-surface-border flex items-center justify-between">
                  <span className="text-xs font-medium text-foreground-secondary">{t('courses.totalDue')}</span>
                  <span className="text-lg font-bold text-foreground font-mono" dir="ltr">
                    {formatMonetaryAmount(course.price_cents || 0, 'USD', language)} USD
                  </span>
                </div>
              </div>

              {/* Payment Provider Selection */}
              <div className="space-y-2">
                <label className="block text-xs font-medium text-foreground-secondary">
                  {t('courses.selectProvider')}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedProvider('STRIPE')}
                    className={`p-3 rounded-xl border text-center transition-all ${
                      selectedProvider === 'STRIPE'
                        ? 'bg-blue-50 border-blue-400 text-blue-950 dark:bg-indigo-600/20 dark:border-indigo-500 dark:text-foreground font-semibold'
                        : 'bg-surface-subtle border-surface-border text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <div className="text-xs font-bold">Stripe</div>
                    <div className="text-[10px] text-muted-foreground">Cards &amp; Apple Pay</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedProvider('LEMON_SQUEEZY')}
                    className={`p-3 rounded-xl border text-center transition-all ${
                      selectedProvider === 'LEMON_SQUEEZY'
                        ? 'bg-blue-50 border-blue-400 text-blue-950 dark:bg-indigo-600/20 dark:border-indigo-500 dark:text-foreground font-semibold'
                        : 'bg-surface-subtle border-surface-border text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <div className="text-xs font-bold">Lemon Squeezy</div>
                    <div className="text-[10px] text-muted-foreground">Global Tax Compliant</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedProvider('RAZORPAY')}
                    className={`p-3 rounded-xl border text-center transition-all ${
                      selectedProvider === 'RAZORPAY'
                        ? 'bg-blue-50 border-blue-400 text-blue-950 dark:bg-indigo-600/20 dark:border-indigo-500 dark:text-foreground font-semibold'
                        : 'bg-surface-subtle border-surface-border text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <div className="text-xs font-bold">Razorpay</div>
                    <div className="text-[10px] text-muted-foreground">UPI, NetBanking &amp; Cards</div>
                  </button>
                </div>
              </div>

              {/* Security Notice */}
              <div className="p-3 bg-surface-elevated/40 border border-surface-border rounded-xl text-[11px] text-muted-foreground flex items-start gap-2">
                <Shield className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  {t('courses.encryptedCheckoutNote')}
                </span>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-surface-border">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isCreatingCheckout}
                  onClick={() => setIsCheckoutModalOpen(false)}
                >
                  {t('common.cancel')}
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  isLoading={isCreatingCheckout}
                  onClick={handleInitiateCourseCheckout}
                >
                  {t('courses.proceedToCheckout', {
                    price: formatMonetaryAmount(course.price_cents || 0, 'USD', language),
                  })}
                </Button>
              </div>
            </div>
          </Dialog>
        )}
      </div>
    </AppShell>
  );
}
