import {
  DEMO_STUDENT,
  DEMO_COURSES,
  DEMO_COURSE_TRANSLATIONS,
  DEMO_ENROLLMENTS,
  DEMO_ADAPTIVE_DATA,
  DEMO_WARD_DETAILS,
  DEMO_NOTIFICATIONS,
  DEMO_AI_CURATED_TOPICS,
  DEMO_POSTS,
  DEMO_COMMUNITIES,
  DEMO_COMMUNITY_MEMBERS,
} from './demo-fixtures';
import {
  ApiResponse,
  Course,
  AiQueryResponseDto,
  UserRole,
  type CreatorEligibilityEvaluation,
} from '@platform/types';

export const DEMO_STORAGE_KEY = 'learnova_demo_active';

/**
 * Checks whether the Exhibition Demo Mode is active.
 * Enabled via:
 * 1. Process environment variable `NEXT_PUBLIC_DEMO_MODE=true`
 * 2. In-browser session storage flag `learnova_demo_active=true`
 * 3. URL search parameter `?demo=true`
 */
export function isDemoModeActive(): boolean {
  // H3 Isolation Gate: Explicitly disabled in staging/production environments
  if (
    process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE === 'false' ||
    process.env.NEXT_PUBLIC_DEMO_MODE === 'false'
  ) {
    return false;
  }

  if (typeof window === 'undefined') {
    return process.env.NEXT_PUBLIC_DEMO_MODE === 'true';
  }

  // 1. Check environment variable
  if (process.env.NEXT_PUBLIC_DEMO_MODE === 'true') {
    return true;
  }

  // 2. Check URL parameter ?demo=true or ?exhibition=true
  try {
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('demo') === 'true' || urlParams.get('exhibition') === 'true') {
      window.sessionStorage.setItem(DEMO_STORAGE_KEY, 'true');
      return true;
    }
  } catch {
    // Ignore URL parse errors
  }

  // 3. Check Session Storage
  try {
    return window.sessionStorage.getItem(DEMO_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

/**
 * Activates Exhibition Demo Mode in browser session storage.
 */
export function activateDemoMode(): void {
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(DEMO_STORAGE_KEY, 'true');
    } catch (err) {
      console.warn('[Learnova Demo] Failed to set session storage:', err);
    }
  }
}

/**
 * Deactivates Exhibition Demo Mode.
 */
export function deactivateDemoMode(): void {
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.removeItem(DEMO_STORAGE_KEY);
    } catch (err) {
      console.warn('[Learnova Demo] Failed to clear session storage:', err);
    }
  }
}

let inMemoryCreatorEligibility: CreatorEligibilityEvaluation = {
  user_id: DEMO_STUDENT.id,
  age_bracket: 'ADULT',
  age_assurance_level: 'INSTITUTIONAL_VERIFIED',
  role: UserRole.CREATOR,
  verification_status: 'VERIFIED',
  guardian_consent_status: 'NOT_APPLICABLE',
  can_author_educational_content: true,
  can_publish_paid_courses: true,
  can_access_monetization_earnings: true,
  can_receive_payouts: false,
  overall_status: 'ELIGIBLE',
  restriction_codes: ['PAYOUT_PROVIDER_NOT_ONBOARDED'],
  summary_message:
    '[Demo Simulation] Simulated verified adult creator preview. Production creator verification and payouts are enforced exclusively by the backend API.',
};

/**
 * Helper to get active language code from localStorage or document lang.
 */
function getActiveLanguage(): string {
  if (typeof window !== 'undefined') {
    try {
      const stored = localStorage.getItem('learnova_lang');
      if (stored) return stored;
    } catch {
      // Ignore
    }
  }
  return 'en';
}

/**
 * Returns localized course instances according to the active language.
 */
function getLocalizedCourses(lang: string = 'en'): Course[] {
  return DEMO_COURSES.map((course) => {
    const translations = DEMO_COURSE_TRANSLATIONS[course.id];
    if (translations && (lang === 'hi' || lang === 'te')) {
      const localized = translations[lang];
      if (localized) {
        return {
          ...course,
          title: localized.title,
          summary: localized.summary,
        };
      }
    }
    return course;
  });
}

/**
 * Synthesizes a structured, Socratic educational answer for queries not matching static presets.
 */
function generateDynamicSocraticResponse(query: string, lang: string): AiQueryResponseDto {
  const isHindi = lang === 'hi' || /[\u0900-\u097F]/.test(query);
  const isTelugu = lang === 'te' || /[\u0C00-\u0C7F]/.test(query);

  let responseText = '';
  if (isHindi) {
    responseText = `### शैक्षणिक मार्गदर्शन और सिद्धांत अन्वेषण (Socratic Inquiry)

आपने पूछा: **"${query}"**

#### 1. मूल संकल्पना का अन्वेषण
इस वैज्ञानिक विषय को समझने के लिए, आइए पहले बुनियादी सिद्धांतों को विभाजित करें:
- **प्राथमिक सिद्धांत**: किसी भी वैज्ञानिक निष्कर्ष पर पहुँचने से पहले हमें अवलोकनीय प्रमाणों और मूल नियमों की पहचान करनी चाहिए।
- **वैज्ञानिक कार्यप्रणाली**: क्या यह घटना ऊर्जा संरक्षण, संवेग या आणविक परस्पर क्रिया पर आधारित है?

#### 2. आत्म-मूल्यांकन के लिए प्रश्न
1. इस प्रक्रिया में प्राथमिक ऊर्जा परिवर्तन क्या है?
2. यदि बाह्य परिस्थितियाँ (जैसे तापमान या दबाव) बदल दी जाएँ, तो इसका क्या प्रभाव पड़ेगा?

*यह उत्तर लर्नोवा के स्थानीय शैक्षणिक इंजन द्वारा तैयार किया गया है। छात्र को स्वयं सोचने और निष्कर्ष निकालने के लिए प्रेरित किया जाता है।*`;
  } else if (isTelugu) {
    responseText = `### శాస్త్రీయ మార్గదర్శకత్వం మరియు సూత్ర విశ్లేషణ (Socratic Inquiry)

మీ ప్రశ్న: **"${query}"**

#### 1. ప్రాథమిక భావనల విశ్లేషణ
ఈ శాస్త్రీయ అంశాన్ని లోతుగా అర్థం చేసుకోవడానికి, ప్రాథమిక నియమాలను పరిశీలిద్దాం:
- **ప్రాథమిక సూత్రం**: ఏ శాస్త్రీయ నిర్ధారణకు రావాలన్నా మొదట ప్రత్యక్ష ఆధారాలు మరియు నియమాలను గుర్తించాలి.
- **శాస్త్రీయ పద్ధతి**: ఈ ప్రక్రియ శక్తి పరిరక్షణ లేదా కణాల పరస్పర చర్యపై ఎలా ఆధారపడి ఉంది?

#### 2. ఆలోచించదగిన ప్రశ్నలు
1. ఈ ప్రక్రియలో ప్రాథమిక శక్తి మార్పిడి ఏమిటి?
2. ఉష్ణోగ్రత లేదా పీడనం మారినప్పుడు ఫలితంలో ఎలాంటి మార్పులు వస్తాయి?

*ఈ వివరణ విద్యార్థి స్వతంత్ర ఆలోచనను ప్రోత్సహించడానికి స్థానిక అకాడెమిక్ ఇంజిన్ ద్వారా రూపొందించబడింది.*`;
  } else {
    responseText = `### Socratic Educational Guidance & Concept Decomposition

Regarding your query: **"${query}"**

#### 1. Pedagogical Scaffolding
Rather than providing a direct solution, let us break down this phenomenon into verifiable physical or mathematical principles:
- **First-Principles Foundation**: Identify the governing physical laws (e.g. conservation laws, thermodynamics, algorithmic invariants, or atomic structures).
- **Causal Mechanism**: What is the root interaction driving this observed state transition?

#### 2. Guided Invariant Reflection
1. What are the independent variables and constraints in this scenario?
2. If boundary conditions are varied (e.g. scale, mass, or latency), does the relationship scale linearly or exponentially?

*Generated by Learnova Local Cognitive Engine (Offline RSBVP Demo Mode) — Guiding students toward first-principles understanding without academic dishonesty.*`;
  }

  return {
    message_id: `demo-msg-${Date.now()}`,
    text: responseText,
    mode: 'SOCRATIC',
    citations: [
      'National Council of Educational Research and Training (NCERT) Science Curriculum Standards',
      'Feynman, R. P. (1963) "The Feynman Lectures on Physics"',
    ],
    follow_up_questions: [
      'What experimental test could you design to verify this hypothesis?',
      'How does this principle apply to modern technological systems?',
    ],
    provider: 'learnova-academic-core',
    model: 'gemini-1.5-pro-academic-scaffolding',
    is_fallback: true,
    safety_status: 'SAFE',
    created_at: new Date().toISOString(),
  };
}

/**
 * Intercepts API requests in Demo Mode and returns verified, local exhibition fixtures.
 * Returns null if the request is not handled by the demo provider.
 */

// In-memory reactive state for demo session interactions
let inMemoryPosts = [...DEMO_POSTS];
let inMemoryCommunities = [...DEMO_COMMUNITIES];

/**
 * Resets in-memory demo state back to base fixtures.
 */
export function resetDemoState(): void {
  inMemoryPosts = [...DEMO_POSTS];
  inMemoryCommunities = [...DEMO_COMMUNITIES];
}

export async function resolveDemoRequest<T = unknown>(
  endpoint: string,
  options: RequestInit = {}
): Promise<ApiResponse<T> | null> {
  const cleanEndpoint = endpoint.replace(/^\/+/, '').replace(/^backend-api\//, '').replace(/^api\/v1\//, '');
  const activeLang = getActiveLanguage();

  // 0. Current User Profile (/profiles/me and /profiles/:username)
  if (cleanEndpoint.startsWith('profiles/me') || cleanEndpoint.startsWith('profiles/aarav_sharma') || cleanEndpoint.startsWith('profiles/demo-student')) {
    return {
      success: true,
      data: {
        ...DEMO_STUDENT,
        display_name: DEMO_STUDENT.name,
        role: DEMO_STUDENT.role,
        verification_status: 'VERIFIED',
        skills: ['Physics', 'Distributed Systems', 'Machine Learning'],
        reputation: 480,
      } as unknown as T,
    };
  }

  // 0.1 Knowledge-First Social Posts (/posts)
  if (cleanEndpoint.startsWith('posts')) {
    // Handle POST /posts (Post Creation)
    if (options.method === 'POST' && (!cleanEndpoint.includes('/') || cleanEndpoint === 'posts')) {
      let bodyData: Record<string, unknown> = {};
      try {
        if (typeof options.body === 'string') {
          bodyData = JSON.parse(options.body) as Record<string, unknown>;
        }
      } catch {
        bodyData = {};
      }
      const titleStr = typeof bodyData.title === 'string' ? bodyData.title : 'Untitled Academic Inquiry';
      const contentStr = typeof bodyData.content === 'string' ? bodyData.content : '';
      const newPost: (typeof DEMO_POSTS)[number] = {
        id: `post-demo-${Date.now()}`,
        author_id: DEMO_STUDENT.id,
        title: titleStr,
        slug: (titleStr || 'untitled-inquiry').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, ''),
        summary: (typeof bodyData.summary === 'string' ? bodyData.summary : '') || contentStr.slice(0, 140),
        content: contentStr,
        type: (typeof bodyData.type === 'string' ? bodyData.type : 'ARTICLE') as (typeof DEMO_POSTS)[number]['type'],
        status: 'PUBLISHED',
        view_count: 1,
        upvote_count: 1,
        comment_count: 0,
        is_pinned: false,
        published_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        tags: typeof bodyData.category === 'string' ? [bodyData.category] : ['systems', 'research'],
        user_interactions: { has_upvoted: true, has_endorsed: false, has_bookmarked: false },
        author: {
          id: DEMO_STUDENT.id,
          username: DEMO_STUDENT.username,
          display_name: DEMO_STUDENT.name,
          avatar_url: null,
          role: DEMO_STUDENT.role,
          verification_status: 'VERIFIED',
          headline: DEMO_STUDENT.headline,
        },
      };
      inMemoryPosts.unshift(newPost);
      return {
        success: true,
        data: newPost as unknown as T,
      };
    }

    // Handle Upvote / Reaction
    if (cleanEndpoint.includes('/upvote') || cleanEndpoint.includes('/reactions')) {
      const postId = cleanEndpoint.split('/')[1];
      const match = inMemoryPosts.find((p) => p.id === postId || p.slug === postId);
      if (match) {
        match.upvote_count = (match.upvote_count || 0) + 1;
        if (!match.user_interactions) {
          match.user_interactions = { has_upvoted: false, has_endorsed: false, has_bookmarked: false };
        }
        match.user_interactions.has_upvoted = true;
      }
      return {
        success: true,
        data: { status: 'upvoted', upvote_count: match?.upvote_count || 1 } as unknown as T,
      };
    }

    // Handle Bookmark
    if (cleanEndpoint.includes('/bookmark')) {
      const postId = cleanEndpoint.split('/')[1];
      const match = inMemoryPosts.find((p) => p.id === postId || p.slug === postId);
      if (match) {
        if (!match.user_interactions) {
          match.user_interactions = { has_upvoted: false, has_endorsed: false, has_bookmarked: false };
        }
        match.user_interactions.has_bookmarked = !match.user_interactions.has_bookmarked;
      }
      return {
        success: true,
        data: { status: 'bookmarked', has_bookmarked: match?.user_interactions?.has_bookmarked } as unknown as T,
      };
    }

    // Single Post (/posts/:id or /posts/:slug)
    if (cleanEndpoint.includes('/') && !cleanEndpoint.includes('?')) {
      const slugOrId = cleanEndpoint.replace('posts/', '').split('/')[0];
      const match = inMemoryPosts.find((p) => p.id === slugOrId || p.slug === slugOrId) || inMemoryPosts[0];
      return {
        success: true,
        data: match as unknown as T,
      };
    }

    // Feed / Query Posts
    try {
      const url = new URL(`http://localhost/${cleanEndpoint}`);
      const searchParam = url.searchParams.get('search')?.toLowerCase();
      const typeParam = url.searchParams.get('type');
      const tagParam = url.searchParams.get('tag')?.toLowerCase();
      const feedParam = url.searchParams.get('feed');
      const communityId = url.searchParams.get('community_id');

      let results = [...inMemoryPosts];

      if (communityId) {
        results = results.filter((p) => p.community_id === communityId);
        // If empty for this community, return top 2 posts so community always looks active
        if (results.length === 0) {
          results = inMemoryPosts.slice(0, 2);
        }
      }

      if (typeParam && typeParam !== 'ALL') {
        results = results.filter((p) => p.type === typeParam);
      }

      if (tagParam && tagParam !== 'all') {
        results = results.filter((p) =>
          Array.isArray(p.tags) && p.tags.some((t: string) => t.toLowerCase().includes(tagParam))
        );
      }

      if (searchParam) {
        results = results.filter(
          (p) =>
            p.title.toLowerCase().includes(searchParam) ||
            p.content.toLowerCase().includes(searchParam)
        );
      }

      if (feedParam === 'endorsed') {
        results.sort((a, b) => (b.upvote_count || 0) - (a.upvote_count || 0));
      } else {
        results.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      }

      return {
        success: true,
        data: results as unknown as T,
        total: results.length,
      } as unknown as ApiResponse<T>;
    } catch {
      return {
        success: true,
        data: inMemoryPosts as unknown as T,
        total: inMemoryPosts.length,
      } as unknown as ApiResponse<T>;
    }
  }

  // 0.2 Academic Communities & Guilds (/communities)
  if (cleanEndpoint.startsWith('communities')) {
    // Handle POST /communities (Wizard Creation)
    if (options.method === 'POST' && (!cleanEndpoint.includes('/') || cleanEndpoint === 'communities')) {
      let bodyData: Record<string, unknown> = {};
      try {
        if (typeof options.body === 'string') {
          bodyData = JSON.parse(options.body) as Record<string, unknown>;
        }
      } catch {
        bodyData = {};
      }
      const nameStr = typeof bodyData.name === 'string' ? bodyData.name : 'Academic Research Guild';
      const slug = (typeof bodyData.slug === 'string' ? bodyData.slug : '') || (nameStr || 'new-guild').toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const rulesList = Array.isArray(bodyData.rules)
        ? (bodyData.rules as string[])
        : ['Maintain academic honesty.', 'Respectful scholarly inquiry.'];
      const channelsList = Array.isArray(bodyData.channels)
        ? (bodyData.channels as string[])
        : ['#announcements', '#general-discussion'];
      const newCommunity: (typeof DEMO_COMMUNITIES)[number] = {
        id: `comm-demo-${Date.now()}`,
        creator_id: DEMO_STUDENT.id,
        name: nameStr,
        slug,
        description: typeof bodyData.description === 'string' ? bodyData.description : 'A collaborative student and educator research circle.',
        avatar_url: null,
        banner_url: null,
        is_private: bodyData.visibility === 'PRIVATE',
        member_count: 1,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        rules: rulesList,
        channels: channelsList.map((ch, idx) => ({
          id: `chan-demo-${Date.now()}-${idx}`,
          community_id: `comm-demo-${Date.now()}`,
          name: ch.replace(/^#/, ''),
          slug: ch.replace(/^#/, '').toLowerCase(),
          type: 'DISCUSSIONS',
          description: `Channel for ${ch}`,
          topic_count: 1,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })),
        study_rooms: [],
        user_membership: {
          role: 'LEAD',
          joined_at: new Date().toISOString(),
        },
      };
      inMemoryCommunities.unshift(newCommunity);
      return {
        success: true,
        data: newCommunity as unknown as T,
      };
    }

    // Community Members (/communities/:id/members)
    if (cleanEndpoint.includes('/members')) {
      const commId = cleanEndpoint.split('/')[1];
      const members = DEMO_COMMUNITY_MEMBERS[commId] || DEMO_COMMUNITY_MEMBERS['comm-distributed-systems'] || [];
      return {
        success: true,
        data: members as unknown as T,
      };
    }

    // Join / Leave community
    if (cleanEndpoint.includes('/join') || cleanEndpoint.includes('/leave')) {
      return {
        success: true,
        data: { status: 'success' } as unknown as T,
      };
    }

    // Single Community (/communities/:slug)
    if (cleanEndpoint.includes('/') && !cleanEndpoint.includes('?')) {
      const slugOrId = cleanEndpoint.replace('communities/', '').split('/')[0];
      let match = inMemoryCommunities.find((c) => c.slug === slugOrId || c.id === slugOrId);
      if (!match) {
        // Dynamic fallback so any slug created via wizard or navigated works cleanly
        match = {
          id: `comm-${slugOrId}`,
          creator_id: DEMO_STUDENT.id,
          name: slugOrId.replace(/-/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase()),
          slug: slugOrId,
          description: `An active scholarly guild focusing on ${slugOrId.replace(/-/g, ' ')}.`,
          is_private: false,
          member_count: 42,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          rules: [
            'Maintain academic honesty and cite peer-reviewed sources.',
            'Respectful scholarly debate; zero harassment or hate speech.',
            'Protect minors and adhere to DPDP/COPPA safety boundaries.',
          ],
          channels: [
            {
              id: `chan-${slugOrId}-announcements`,
              community_id: `comm-${slugOrId}`,
              name: 'Announcements',
              slug: 'announcements',
              type: 'DISCUSSIONS',
              description: 'Official guild announcements and research dates.',
              is_pinned: true,
              topic_count: 3,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            },
            {
              id: `chan-${slugOrId}-discussions`,
              community_id: `comm-${slugOrId}`,
              name: 'General Discussion',
              slug: 'general-discussion',
              type: 'DISCUSSIONS',
              description: 'Open scholarly inquiry and peer problem-solving.',
              is_pinned: false,
              topic_count: 12,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            },
          ],
          study_rooms: [],
          user_membership: {
            role: 'MEMBER',
            joined_at: new Date().toISOString(),
          },
        };
      }
      return {
        success: true,
        data: match as unknown as T,
      };
    }

    // Communities Listing
    return {
      success: true,
      data: inMemoryCommunities as unknown as T,
      total: inMemoryCommunities.length,
    } as unknown as ApiResponse<T>;
  }

  // 1. Current Student Enrollments (Dashboard progress meters)
  if (cleanEndpoint.startsWith('me/enrollments')) {
    return {
      success: true,
      data: DEMO_ENROLLMENTS as unknown as T,
    };
  }

  // 2. Course Catalog Listing
  if (cleanEndpoint.startsWith('courses') && !cleanEndpoint.includes('/')) {
    const url = new URL(`http://localhost/${cleanEndpoint}`);
    const searchParam = url.searchParams.get('search')?.toLowerCase();
    const levelParam = url.searchParams.get('level');
    const langParam = url.searchParams.get('language') || activeLang;

    let courses = getLocalizedCourses(langParam);

    if (levelParam && levelParam !== 'ALL') {
      courses = courses.filter((c) => c.level === levelParam);
    }
    if (searchParam) {
      courses = courses.filter(
        (c) =>
          c.title.toLowerCase().includes(searchParam) ||
          (c.summary || '').toLowerCase().includes(searchParam)
      );
    }

    return {
      success: true,
      data: courses as unknown as T,
      total: courses.length,
    } as unknown as ApiResponse<T>;
  }

  // 3. Single Course Syllabus Detail (courses/:id or courses/:slug)
  if (cleanEndpoint.startsWith('courses/')) {
    const slugOrId = cleanEndpoint.replace('courses/', '').split('?')[0];
    const courses = getLocalizedCourses(activeLang);
    const match =
      courses.find((c) => c.id === slugOrId || c.slug === slugOrId) ||
      courses[0];

    return {
      success: true,
      data: match as unknown as T,
    };
  }

  // 4. Adaptive Mastery Recommendations
  if (cleanEndpoint.startsWith('ai/adaptive/recommendations')) {
    return {
      success: true,
      data: DEMO_ADAPTIVE_DATA as unknown as T,
    };
  }

  // 5. Guardian Supervision & Wards (Child Safety)
  if (cleanEndpoint.startsWith('safety/guardian/wards')) {
    return {
      success: true,
      data: DEMO_WARD_DETAILS as unknown as T,
    };
  }

  // 6. AI Cognitive Companion Streaming / Query
  if (cleanEndpoint.startsWith('ai/query') || cleanEndpoint.startsWith('ai/sessions')) {
    let queryText = '';
    try {
      if (typeof options.body === 'string') {
        const parsed = JSON.parse(options.body);
        queryText = parsed.query || '';
      }
    } catch {
      queryText = '';
    }

    const lowerQuery = queryText.toLowerCase();

    // Match Curated RSBVP Topics
    let matchTopic: AiQueryResponseDto | null = null;
    if (lowerQuery.includes('sky') || lowerQuery.includes('blue') || lowerQuery.includes('आसमान') || lowerQuery.includes('నీలం') || lowerQuery.includes('rayleigh')) {
      matchTopic = DEMO_AI_CURATED_TOPICS.sky_blue;
    } else if (lowerQuery.includes('raft') || lowerQuery.includes('leader') || lowerQuery.includes('consensus')) {
      matchTopic = DEMO_AI_CURATED_TOPICS.raft_consensus;
    } else if (lowerQuery.includes('photosynthesis') || lowerQuery.includes('प्रकाश') || lowerQuery.includes('కిరణజన్య') || lowerQuery.includes('atp')) {
      matchTopic = DEMO_AI_CURATED_TOPICS.photosynthesis;
    } else if (lowerQuery.includes('binary search') || lowerQuery.includes('log n') || lowerQuery.includes('द्वि-आधारी')) {
      matchTopic = DEMO_AI_CURATED_TOPICS.binary_search;
    } else {
      matchTopic = generateDynamicSocraticResponse(queryText || 'Scientific Inquiry', activeLang);
    }

    return {
      success: true,
      data: matchTopic as unknown as T,
    };
  }


  // 8. Notifications & Alerts (Workstream L)
  if (cleanEndpoint.startsWith('notifications')) {
    if (options.method === 'PATCH' && cleanEndpoint.includes('/read')) {
      const notifId = cleanEndpoint.split('/')[1];
      const targetNotif = DEMO_NOTIFICATIONS.find((n) => n.id === notifId);
      if (targetNotif) targetNotif.is_read = true;
      return {
        success: true,
        data: { status: 'marked_read', id: notifId } as unknown as T,
      };
    }
    if (options.method === 'POST' && cleanEndpoint.includes('read-all')) {
      DEMO_NOTIFICATIONS.forEach((n) => {
        n.is_read = true;
      });
      return {
        success: true,
        data: { status: 'all_marked_read' } as unknown as T,
      };
    }
    const unread = DEMO_NOTIFICATIONS.filter((n) => !n.is_read).length;
    return {
      success: true,
      data: {
        data: DEMO_NOTIFICATIONS,
        unreadCount: unread,
      } as unknown as T,
    };
  }

  // Fail-closed payout simulation in Demo Mode (never authorizes real payouts)
  if (cleanEndpoint === 'monetization/creator/payouts/request' && options.method === 'POST') {
    return {
      success: false,
      error: 'CREATOR_PAYOUT_INELIGIBLE',
      message:
        '[Demo Simulation] Live payout disbursements are disabled until creator KYC and payment-provider onboarding are active.',
    } as unknown as ApiResponse<T>;
  }

  // Creator Eligibility & Verification (P2.1)
  if (cleanEndpoint.startsWith('creator/eligibility')) {
    if (cleanEndpoint === 'creator/eligibility' && (!options.method || options.method === 'GET')) {
      return {
        success: true,
        data: inMemoryCreatorEligibility as unknown as T,
      };
    }

    if (cleanEndpoint === 'creator/eligibility/apply' && options.method === 'POST') {
      inMemoryCreatorEligibility = {
        ...inMemoryCreatorEligibility,
        verification_status: 'PENDING',
        can_publish_paid_courses: false,
        can_access_monetization_earnings: false,
        can_receive_payouts: false,
        overall_status: 'PENDING_VERIFICATION',
        restriction_codes: ['VERIFICATION_PENDING'],
        summary_message:
          '[Demo Simulation] Simulated verification submission is pending preview review. Live monetization remains controlled by the backend API.',
      };
      return {
        success: true,
        data: inMemoryCreatorEligibility as unknown as T,
      };
    }

    if (cleanEndpoint.startsWith('creator/eligibility/admin/')) {
      const remainder = cleanEndpoint.replace('creator/eligibility/admin/', '');
      const targetUserId = remainder.split('/')[0] || inMemoryCreatorEligibility.user_id;

      if (remainder.endsWith('/verification') && options.method === 'PATCH') {
        let nextStatus: CreatorEligibilityEvaluation['verification_status'] = 'VERIFIED';
        let nextRole = inMemoryCreatorEligibility.role;
        try {
          if (typeof options.body === 'string') {
            const parsed = JSON.parse(options.body);
            if (parsed.verification_status) nextStatus = parsed.verification_status;
            if (parsed.promote_role) nextRole = parsed.promote_role;
          }
        } catch {
          // ignore parse failures
        }
        inMemoryCreatorEligibility = {
          ...inMemoryCreatorEligibility,
          user_id: targetUserId,
          role: nextRole,
          verification_status: nextStatus,
          can_publish_paid_courses: nextStatus === 'VERIFIED',
          can_access_monetization_earnings: nextStatus === 'VERIFIED',
          can_receive_payouts: false,
          overall_status:
            nextStatus === 'VERIFIED'
              ? 'ELIGIBLE'
              : nextStatus === 'PENDING'
              ? 'PENDING_VERIFICATION'
              : 'REJECTED_VERIFICATION',
          restriction_codes:
            nextStatus === 'VERIFIED'
              ? ['PAYOUT_PROVIDER_NOT_ONBOARDED']
              : nextStatus === 'PENDING'
              ? ['VERIFICATION_PENDING']
              : ['VERIFICATION_REJECTED'],
        };
        return {
          success: true,
          data: inMemoryCreatorEligibility as unknown as T,
        };
      }

      return {
        success: true,
        data: {
          ...inMemoryCreatorEligibility,
          user_id: targetUserId,
        } as unknown as T,
      };
    }
  }

  // 7. Session History (Clean empty state)
  if (cleanEndpoint.startsWith('ai/assessments/history') || cleanEndpoint.startsWith('ai/sessions')) {
    return {
      success: true,
      data: [] as unknown as T,
    };
  }

  return null;
}
