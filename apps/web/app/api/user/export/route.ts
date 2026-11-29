import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { isDemoModeActive } from '../../../../lib/demo/demo-service';
import {
  DEMO_STUDENT,
  DEMO_ENROLLMENTS,
  DEMO_ADAPTIVE_DATA,
  DEMO_POSTS,
  DEMO_COMMUNITIES,
} from '../../../../lib/demo/demo-fixtures';
import { getSupabaseServerClient } from '../../../../lib/supabase/server';
import { checkRateLimit, EXPORT_MAX_REQUESTS, type RateLimitResult } from './rate-limiter';

export interface DataExportPayload {
  export_metadata: {
    format_version: '1.0.0';
    generated_at: string;
    user_id: string;
    checksum_sha256: string;
    legal_basis: string;
    retention_notice: string;
  };
  profile: {
    id: string;
    username: string;
    display_name: string;
    email: string;
    headline?: string;
    bio?: string;
    role: string;
    skills: string[];
    preferred_language?: string;
    created_at: string;
  };
  learning_records: {
    enrollments: Array<{
      course_id: string;
      enrolled_at: string;
      progress_percent: number;
      completed_at?: string | null;
      certificate_issued: boolean;
    }>;
    adaptive_mastery_concepts: Array<{
      concept_id: string;
      concept_name: string;
      mastery_level: number;
      stability_score: number;
      last_reviewed_at: string;
    }>;
  };
  social_contributions: {
    authored_posts: Array<{
      id: string;
      title: string;
      slug: string;
      type: string;
      published_at?: string | null;
      upvote_count: number;
      comment_count: number;
    }>;
    community_memberships: Array<{
      community_id: string;
      community_name: string;
      role: string;
      joined_at: string;
    }>;
  };
  security_and_privacy_boundaries: {
    excluded_sensitive_categories: string[];
    guarantee: string;
  };
}

export async function GET(req: NextRequest) {
  return handleExport(req);
}

export async function POST(req: NextRequest) {
  return handleExport(req);
}

function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return Boolean(
    url &&
      key &&
      !url.includes('placeholder') &&
      !key.includes('placeholder')
  );
}

async function handleExport(req: NextRequest) {
  const authHeader = req.headers.get('authorization');
  const demoExplicitlyDisabled =
    process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE === 'false' ||
    process.env.NEXT_PUBLIC_DEMO_MODE === 'false';
  const demoActive =
    !demoExplicitlyDisabled &&
    (isDemoModeActive() || req.nextUrl.searchParams.get('demo') === 'true');

  let userId: string | null = null;
  let userEmail = '';
  let supabase: Awaited<ReturnType<typeof getSupabaseServerClient>> | null = null;

  if (demoActive) {
    userId = DEMO_STUDENT.id;
    userEmail = DEMO_STUDENT.email;
  } else {
    // Non-demo requests must present either a Bearer token or a Supabase session cookie
    const hasBearer = Boolean(authHeader && authHeader.startsWith('Bearer '));
    const hasSessionCookie = req.cookies.getAll().some((c) => c.name.startsWith('sb-'));
    if (!hasBearer && !hasSessionCookie) {
      return NextResponse.json(
        { error: 'UNAUTHORIZED', message: 'Authentication required. Please sign in to request personal data export.' },
        { status: 401 }
      );
    }

    if (hasBearer) {
      const token = authHeader!.replace('Bearer ', '').trim();
      if (!token || token === 'null' || token === 'undefined') {
        return NextResponse.json(
          { error: 'UNAUTHORIZED', message: 'Valid authentication session required to export academic data.' },
          { status: 401 }
        );
      }
    }

    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        {
          error: 'AUTH_UNCONFIGURED',
          message: 'Authentication service is unconfigured or unavailable in this environment.',
        },
        { status: 503 }
      );
    }

    try {
      supabase = await getSupabaseServerClient();
      const bearerToken =
        authHeader && authHeader.startsWith('Bearer ')
          ? authHeader.replace('Bearer ', '').trim()
          : undefined;

      const {
        data: { user },
        error: authError,
      } = bearerToken
        ? await supabase.auth.getUser(bearerToken)
        : await supabase.auth.getUser();

      if (authError || !user) {
        return NextResponse.json(
          { error: 'UNAUTHORIZED', message: 'Authentication required. Please sign in to request personal data export.' },
          { status: 401 }
        );
      }

      userId = user.id;
      userEmail = user.email || '';
    } catch {
      return NextResponse.json(
        { error: 'UNAUTHORIZED', message: 'Authentication verification failed.' },
        { status: 401 }
      );
    }
  }

  // Rate Limiting Enforcement (strictly keyed to verified userId; bypass header forbidden outside tests)
  const clientIdentifier = userId;
  const skipRateLimit =
    process.env.NODE_ENV === 'test' &&
    req.headers.get('x-bypass-export-ratelimit') === 'true';

  let rateLimitResult: RateLimitResult = { allowed: true, remaining: EXPORT_MAX_REQUESTS, resetTime: 3600 };
  if (!skipRateLimit) {
    rateLimitResult = await checkRateLimit(clientIdentifier);

    if (rateLimitResult.isBackendFailure) {
      return NextResponse.json(
        {
          error: 'RATE_LIMITER_UNAVAILABLE',
          message:
            'Rate limiting backend is temporarily unavailable. Request blocked under fail-closed security policy. Please retry shortly.',
        },
        {
          status: 503,
          headers: {
            'Retry-After': String(rateLimitResult.resetTime),
            'X-RateLimit-Limit': String(EXPORT_MAX_REQUESTS),
            'X-RateLimit-Remaining': '0',
            'X-RateLimit-Reset': String(rateLimitResult.resetTime),
          },
        }
      );
    }

    if (!rateLimitResult.allowed) {
      return NextResponse.json(
        {
          error: 'TOO_MANY_REQUESTS',
          message: 'Too many data export requests. Please wait one hour before generating another academic archive.',
        },
        {
          status: 429,
          headers: {
            'Retry-After': String(rateLimitResult.resetTime),
            'X-RateLimit-Limit': String(EXPORT_MAX_REQUESTS),
            'X-RateLimit-Remaining': '0',
            'X-RateLimit-Reset': String(rateLimitResult.resetTime),
          },
        }
      );
    }
  }

  let profileData: DataExportPayload['profile'];
  let enrollmentsData: DataExportPayload['learning_records']['enrollments'];
  let masteryData: DataExportPayload['learning_records']['adaptive_mastery_concepts'];
  let authoredPostsData: DataExportPayload['social_contributions']['authored_posts'];
  let membershipsData: DataExportPayload['social_contributions']['community_memberships'];

  if (demoActive) {
    profileData = {
      id: DEMO_STUDENT.id,
      username: DEMO_STUDENT.username,
      display_name: DEMO_STUDENT.name,
      email: DEMO_STUDENT.email,
      headline: DEMO_STUDENT.headline,
      bio: 'Secondary Scholar & Young Scientist studying distributed systems and AI architectures.',
      role: DEMO_STUDENT.role,
      skills: ['Distributed Systems', 'Physics', 'Machine Learning'],
      preferred_language: 'en',
      created_at: '2026-01-15T08:00:00Z',
    };
    enrollmentsData = DEMO_ENROLLMENTS.map((e) => ({
      course_id: e.course_id,
      enrolled_at: e.enrolled_at,
      progress_percent: e.progress_percentage,
      completed_at: e.completed_at || null,
      certificate_issued: e.progress_percentage >= 100,
    }));
    masteryData = (DEMO_ADAPTIVE_DATA.knowledge_gaps || []).map(
      (c: { id: string; concept_tag?: string; mastery_score?: number; last_evaluated_at?: string }) => ({
      concept_id: c.id,
      concept_name: c.concept_tag || 'Core Concept',
      mastery_level: (c.mastery_score || 85) / 100,
      stability_score: 2.4,
      last_reviewed_at: c.last_evaluated_at || new Date().toISOString(),
    }));
    authoredPostsData = DEMO_POSTS.filter((p) => p.author_id === userId || p.author?.id === userId).map((p) => ({
      id: p.id,
      title: p.title,
      slug: p.slug,
      type: p.type,
      published_at: p.published_at,
      upvote_count: p.upvote_count,
      comment_count: p.comment_count,
    }));
    membershipsData = DEMO_COMMUNITIES.filter((c) => c.user_membership).map((c) => ({
      community_id: c.id,
      community_name: c.name,
      role: c.user_membership?.role || 'MEMBER',
      joined_at: c.user_membership?.joined_at || new Date().toISOString(),
    }));
  } else {
    // Non-demo authoritative Supabase queries strictly scoped to verified userId
    if (!supabase) {
      return NextResponse.json(
        { error: 'INTERNAL_SERVER_ERROR', message: 'Database client unavailable.' },
        { status: 500 }
      );
    }

    const [profileRes, enrollRes, postsRes, commRes] = await Promise.all([
      supabase
        .from('profiles')
        .select('id, username, display_name, headline, bio, role, skills, preferred_language, created_at')
        .eq('id', userId)
        .maybeSingle(),
      supabase
        .from('course_enrollments')
        .select('course_id, enrolled_at, progress_percentage, completed_at')
        .eq('user_id', userId),
      supabase
        .from('posts')
        .select('id, title, slug, type, published_at, upvote_count, comment_count')
        .eq('author_id', userId),
      supabase
        .from('community_members')
        .select('community_id, role, joined_at')
        .eq('user_id', userId),
    ]);

    if (profileRes.error || enrollRes.error || postsRes.error || commRes.error) {
      return NextResponse.json(
        {
          error: 'EXPORT_QUERY_FAILED',
          message: 'Unable to retrieve your authoritative academic records. Please try again later.',
        },
        { status: 500 }
      );
    }

    const prof = (profileRes.data ?? null) as {
      username?: string;
      display_name?: string;
      headline?: string;
      bio?: string;
      role?: string;
      skills?: unknown;
      preferred_language?: string;
      created_at?: string;
    } | null;
    profileData = {
      id: userId,
      username: prof?.username || 'scholar',
      display_name: prof?.display_name || 'Learnova Scholar',
      email: userEmail,
      headline: prof?.headline || undefined,
      bio: prof?.bio || undefined,
      role: prof?.role || 'STUDENT',
      skills: Array.isArray(prof?.skills) ? prof.skills : [],
      preferred_language: prof?.preferred_language || 'en',
      created_at: prof?.created_at || new Date().toISOString(),
    };

    enrollmentsData = (
      (enrollRes.data || []) as Array<{
        course_id: string;
        enrolled_at: string;
        progress_percentage?: number | null;
        completed_at?: string | null;
      }>
    ).map((e) => ({
      course_id: e.course_id,
      enrolled_at: e.enrolled_at,
      progress_percent: Number(e.progress_percentage ?? 0),
      completed_at: e.completed_at || null,
      certificate_issued: Number(e.progress_percentage ?? 0) >= 100,
    }));

    masteryData = [];

    authoredPostsData = (
      (postsRes.data || []) as Array<{
        id: string;
        title: string;
        slug: string;
        type: string;
        published_at?: string | null;
        upvote_count?: number | null;
        comment_count?: number | null;
      }>
    ).map((p) => ({
      id: p.id,
      title: p.title,
      slug: p.slug,
      type: p.type,
      published_at: p.published_at || null,
      upvote_count: Number(p.upvote_count ?? 0),
      comment_count: Number(p.comment_count ?? 0),
    }));

    membershipsData = (
      (commRes.data || []) as Array<{
        community_id: string;
        role?: string | null;
        joined_at?: string | null;
      }>
    ).map((m) => ({
      community_id: m.community_id,
      community_name: m.community_id,
      role: m.role || 'MEMBER',
      joined_at: m.joined_at || new Date().toISOString(),
    }));
  }

  const coreData = {
    profile: profileData,
    learning_records: {
      enrollments: enrollmentsData,
      adaptive_mastery_concepts: masteryData,
    },
    social_contributions: {
      authored_posts: authoredPostsData,
      community_memberships: membershipsData,
    },
    security_and_privacy_boundaries: {
      excluded_sensitive_categories: [
        'passwords_and_cryptographic_hashes',
        'session_refresh_tokens_and_jwt_signatures',
        'parental_guardian_consent_secret_tokens',
        'moderation_forensic_evidence_snapshots',
        'internal_anti_fraud_and_rate_limiting_logs',
      ],
      guarantee:
        'All private secrets, security credentials, and third-party personal records are excluded from this archive. The SHA-256 value in export_metadata is an integrity checksum (not encryption).',
    },
  };

  const dataString = JSON.stringify(coreData);
  const checksum = crypto.createHash('sha256').update(dataString).digest('hex');

  const exportPayload: DataExportPayload = {
    export_metadata: {
      format_version: '1.0.0',
      generated_at: new Date().toISOString(),
      user_id: userId,
      checksum_sha256: checksum,
      legal_basis: 'India DPDP Act 2023 Sec 11 & GDPR Article 20 Right to Data Portability',
      retention_notice:
        'This export was assembled in memory and streamed directly to your client. No persistent archive files are retained on public server storage.',
    },
    ...coreData,
  };

  const safeUserId = userId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `learnova-academic-export-${safeUserId}-${Date.now()}.json`;

  return new NextResponse(JSON.stringify(exportPayload, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store, no-cache, must-revalidate, private',
      'X-Content-Type-Options': 'nosniff',
      'X-RateLimit-Limit': String(EXPORT_MAX_REQUESTS),
      'X-RateLimit-Remaining': String(rateLimitResult.remaining),
      'X-RateLimit-Reset': String(rateLimitResult.resetTime),
    },
  });
}
