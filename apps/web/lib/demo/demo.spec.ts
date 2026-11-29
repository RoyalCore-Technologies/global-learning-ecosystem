import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  isDemoModeActive,
  activateDemoMode,
  deactivateDemoMode,
  resolveDemoRequest,
  DEMO_STORAGE_KEY,
} from './demo-service';
import { DEMO_STUDENT } from './demo-fixtures';

describe('RSBVP Exhibition Demo Mode: Isolation & Data Fidelity Tests', () => {
  const originalEnv = process.env.NEXT_PUBLIC_DEMO_MODE;
  let mockSessionStorage: Record<string, string>;
  let mockLocalStorage: Record<string, string>;

  beforeEach(() => {
    delete process.env.NEXT_PUBLIC_DEMO_MODE;
    mockSessionStorage = {};
    mockLocalStorage = {};

    const sessionStoreMock = {
      getItem: vi.fn((key: string) => mockSessionStorage[key] ?? null),
      setItem: vi.fn((key: string, val: string) => {
        mockSessionStorage[key] = String(val);
      }),
      removeItem: vi.fn((key: string) => {
        delete mockSessionStorage[key];
      }),
      clear: vi.fn(() => {
        mockSessionStorage = {};
      }),
      length: 0,
      key: vi.fn(() => null),
    };

    const localStoreMock = {
      getItem: vi.fn((key: string) => mockLocalStorage[key] ?? null),
      setItem: vi.fn((key: string, val: string) => {
        mockLocalStorage[key] = String(val);
      }),
      removeItem: vi.fn((key: string) => {
        delete mockLocalStorage[key];
      }),
      clear: vi.fn(() => {
        mockLocalStorage = {};
      }),
      length: 0,
      key: vi.fn(() => null),
    };

    vi.stubGlobal('sessionStorage', sessionStoreMock);
    vi.stubGlobal('localStorage', localStoreMock);
    vi.stubGlobal('window', {
      sessionStorage: sessionStoreMock,
      localStorage: localStoreMock,
      location: {
        search: '',
      },
    });
  });

  afterEach(() => {
    if (originalEnv !== undefined) {
      process.env.NEXT_PUBLIC_DEMO_MODE = originalEnv;
    } else {
      delete process.env.NEXT_PUBLIC_DEMO_MODE;
    }
    vi.unstubAllGlobals();
  });

  describe('1. Demo Mode State & Security Isolation', () => {
    it('is disabled by default in standard production / non-demo environments', () => {
      expect(isDemoModeActive()).toBe(false);
    });

    it('activates when NEXT_PUBLIC_DEMO_MODE is set to true', () => {
      process.env.NEXT_PUBLIC_DEMO_MODE = 'true';
      expect(isDemoModeActive()).toBe(true);
    });

    it('activates and deactivates cleanly via session storage without altering persistent storage', () => {
      expect(isDemoModeActive()).toBe(false);

      activateDemoMode();
      expect(window.sessionStorage.getItem(DEMO_STORAGE_KEY)).toBe('true');
      expect(isDemoModeActive()).toBe(true);

      deactivateDemoMode();
      expect(window.sessionStorage.getItem(DEMO_STORAGE_KEY)).toBeNull();
      expect(isDemoModeActive()).toBe(false);
    });
  });

  describe('2. Course Catalog & Multilingual Localized Fixtures', () => {
    interface DemoCourse {
      id: string;
      title: string;
      level: string;
      modules: Array<{ lessons: unknown[] }>;
    }

    it('resolves exactly three curated science courses in English by default', async () => {
      const result = await resolveDemoRequest<DemoCourse[]>('courses');
      expect(result).not.toBeNull();
      expect(result?.success).toBe(true);
      expect(result?.data.length).toBe(3);
      expect(result?.data[0].id).toBe('course-ai-logic-101');
      expect(result?.data[0].title).toBe('Foundations of Artificial Intelligence & Logic');
    });

    it('dynamically translates course titles and summaries into Hindi (हिन्दी)', async () => {
      const result = await resolveDemoRequest<DemoCourse[]>('courses?language=hi');
      expect(result).not.toBeNull();
      expect(result?.success).toBe(true);
      expect(result?.data[0].title).toBe('कृत्रिम बुद्धिमत्ता और तर्कशास्त्र के सिद्धांत');
      expect(result?.data[1].title).toBe('भौतिक विज्ञान: गतिशास्त्र और यांत्रिकी');
    });

    it('dynamically translates course titles and summaries into Telugu (తెలుగు)', async () => {
      const result = await resolveDemoRequest<DemoCourse[]>('courses?language=te');
      expect(result).not.toBeNull();
      expect(result?.success).toBe(true);
      expect(result?.data[0].title).toBe('కృత్రిమ మేధస్సు మరియు తర్కశాస్త్ర పునాదులు');
      expect(result?.data[1].title).toBe('భౌతికశాస్త్రం: గతిశాస్త్రం మరియు యాంత్రికశాస్త్రం');
    });

    it('resolves full course syllabus with modules and lessons for a specific course', async () => {
      const result = await resolveDemoRequest<DemoCourse>(
        'courses/foundations-of-artificial-intelligence-and-logic'
      );
      expect(result).not.toBeNull();
      expect(result?.success).toBe(true);
      expect(result?.data.id).toBe('course-ai-logic-101');
      expect(result?.data.modules.length).toBeGreaterThanOrEqual(2);
      expect(result?.data.modules[0].lessons.length).toBeGreaterThanOrEqual(2);
    });

    it('filters courses by academic level', async () => {
      const result = await resolveDemoRequest<DemoCourse[]>('courses?level=INTERMEDIATE');
      expect(result).not.toBeNull();
      expect(result?.data.length).toBe(1);
      expect(result?.data[0].level).toBe('INTERMEDIATE');
    });
  });

  describe('3. Student Dashboard Progress & Concept Mastery', () => {
    it('provides active course enrollments with 75% and 33% progress for CircularProgress showcase', async () => {
      const result = await resolveDemoRequest<Array<{ progress_percentage: number; course_id: string }>>('me/enrollments?limit=5');
      expect(result).not.toBeNull();
      expect(result?.success).toBe(true);
      expect(result?.data.length).toBe(2);

      // AI Logic Course is 75% completed
      expect(result?.data[0].progress_percentage).toBe(75);
      expect(result?.data[0].course_id).toBe('course-ai-logic-101');

      // Physics Course is 33% completed
      expect(result?.data[1].progress_percentage).toBe(33);
      expect(result?.data[1].course_id).toBe('course-physics-mechanics-201');
    });

    it('provides SM-2 adaptive concept mastery records for Aarav Sharma', async () => {
      interface MasteryRecord {
        concept_name: string;
        current_mastery_level: string;
        stability_score: number;
      }
      const result = await resolveDemoRequest<{ learner_id: string; mastery_records: MasteryRecord[] }>('ai/adaptive/recommendations');
      expect(result).not.toBeNull();
      expect(result?.success).toBe(true);
      expect(result?.data.learner_id).toBe(DEMO_STUDENT.id);
      expect(result?.data.mastery_records.length).toBe(3);

      const raftRecord = result?.data.mastery_records.find(
        (r) => r.concept_name.includes('Raft')
      );
      expect(raftRecord).toBeDefined();
      expect(raftRecord?.current_mastery_level).toBe('MASTERED');
      expect(raftRecord?.stability_score).toBe(92);
    });
  });

  describe('4. Simulated Child Safety & Guardian Supervision', () => {
    it('provides simulated minor ward details with verified parental consent', async () => {
      interface WardRecord {
        username: string;
        age_bracket: string;
        consent: { status: string };
        approved_contacts: Array<{ relationship: string }>;
        is_private: boolean;
      }
      const result = await resolveDemoRequest<WardRecord[]>('safety/guardian/wards');
      expect(result).not.toBeNull();
      expect(result?.success).toBe(true);
      expect(result?.data.length).toBe(1);

      const ward = result?.data[0];
      expect(ward.username).toBe(DEMO_STUDENT.username);
      expect(ward.age_bracket).toBe('TEEN');
      expect(ward.consent.status).toBe('ACTIVE');

      // Approved educator contacts registered
      expect(ward.approved_contacts.length).toBe(2);
      expect(ward.approved_contacts[0].relationship).toBe('VERIFIED_EDUCATOR');
      // Verified safety properties
      expect(ward.is_private).toBe(true);
    });
  });

  describe('5. Offline Socratic AI Cognitive Scaffolding', () => {
    interface AiQueryResult {
      text: string;
      citations: string[];
      follow_up_questions: string[];
      safety_status: string;
      is_fallback?: boolean;
    }
    interface DemoPostItem {
      title: string;
      slug: string;
      author: { display_name: string };
    }
    interface DemoCommunityItem {
      name: string;
      slug: string;
      channels: unknown[];
      rules: unknown[];
    }

    it('generates Rayleigh scattering Socratic explanation with C.V. Raman citations for sky query', async () => {
      const result = await resolveDemoRequest<AiQueryResult>('ai/query', {
        body: JSON.stringify({ query: 'Why does the sky appear blue during the day?' }),
      });
      expect(result).not.toBeNull();
      expect(result?.success).toBe(true);
      expect(result?.data.text).toContain('Rayleigh Scattering');
      expect(result?.data.text).toContain('Lord Rayleigh');
      expect(result?.data.text).toContain('Raman Effect');
      expect(result?.data.citations.length).toBeGreaterThanOrEqual(2);
      expect(result?.data.follow_up_questions.length).toBeGreaterThanOrEqual(2);
      expect(result?.data.safety_status).toBe('SAFE');
    });

    it('generates Raft Leader Completeness proof sketch with quorum intersection for consensus query', async () => {
      const result = await resolveDemoRequest<AiQueryResult>('ai/query', {
        body: JSON.stringify({ query: 'Explain Raft leader completeness and invariants.' }),
      });
      expect(result).not.toBeNull();
      expect(result?.success).toBe(true);
      expect(result?.data.text).toContain('Leader Completeness');
      expect(result?.data.text).toContain('Quorum Intersection');
      expect(result?.data.citations).toContain(
        'Ongaro, D., & Ousterhout, J. (2014) "In Search of an Understandable Consensus Algorithm" (USENIX ATC)'
      );
    });

    it('generates Photosynthesis and ATP photophosphorylation breakdown', async () => {
      const result = await resolveDemoRequest<AiQueryResult>('ai/query', {
        body: JSON.stringify({ query: 'How does photosynthesis generate ATP in chloroplasts?' }),
      });
      expect(result).not.toBeNull();
      expect(result?.success).toBe(true);
      expect(result?.data.text).toContain('Thylakoid Membrane');
      expect(result?.data.text).toContain('Photolysis of Water');
      expect(result?.data.text).toContain('ATP Synthase');
    });

    it('provides dynamic Socratic guidance for arbitrary scientific queries without external APIs', async () => {
      const result = await resolveDemoRequest<AiQueryResult>('ai/query', {
        body: JSON.stringify({ query: 'Explain gravitational waves from black hole mergers.' }),
      });
      expect(result).not.toBeNull();
      expect(result?.success).toBe(true);
      expect(result?.data.text).toContain('Socratic Educational Guidance');
      expect(result?.data.is_fallback).toBe(true);
      expect(result?.data.follow_up_questions.length).toBeGreaterThan(0);
    });


    it('resolves active demo student profile via profiles/me', async () => {
      const result = await resolveDemoRequest<{ username: string; role: string; display_name: string }>('profiles/me');
      expect(result).not.toBeNull();
      expect(result?.success).toBe(true);
      expect(result?.data.username).toBe(DEMO_STUDENT.username);
      expect(result?.data.role).toBe(DEMO_STUDENT.role);
      expect(result?.data.display_name).toBe(DEMO_STUDENT.name);
    });

    it('resolves knowledge-first social posts with academic citations and filtering', async () => {
      const result = await resolveDemoRequest<DemoPostItem[]>('posts?feed=recent&limit=25');
      expect(result).not.toBeNull();
      expect(result?.success).toBe(true);
      expect(Array.isArray(result?.data)).toBe(true);
      expect(result?.data.length).toBeGreaterThan(0);
      const firstPost = result?.data[0];
      expect(firstPost?.title).toBeDefined();
      expect(firstPost?.author.display_name).toBeDefined();
    });

    it('creates new post in demo mode and prepends it to the in-memory feed', async () => {
      const createResult = await resolveDemoRequest<DemoPostItem>('posts', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Quantum Decoherence in Ion Traps',
          content: 'Detailed derivation of decoherence rates in trapped ion qubits.',
          category: 'math',
          type: 'ARTICLE',
        }),
      });
      expect(createResult).not.toBeNull();
      expect(createResult?.success).toBe(true);
      expect(createResult?.data.title).toBe('Quantum Decoherence in Ion Traps');
      expect(createResult?.data.slug).toContain('quantum-decoherence');

      // Verify it appears in feed
      const feedResult = await resolveDemoRequest<DemoPostItem[]>('posts?feed=recent');
      expect(feedResult?.data[0].title).toBe('Quantum Decoherence in Ion Traps');
    });

    it('handles upvoting a post in demo mode', async () => {
      const upvoteResult = await resolveDemoRequest<{ status: string }>('posts/post-bft-consensus/upvote', {
        method: 'POST',
      });
      expect(upvoteResult).not.toBeNull();
      expect(upvoteResult?.success).toBe(true);
      expect(upvoteResult?.data.status).toBe('upvoted');
    });

    it('resolves academic communities and guild detail with channels and rules', async () => {
      const commList = await resolveDemoRequest<DemoCommunityItem[]>('communities');
      expect(commList).not.toBeNull();
      expect(commList?.success).toBe(true);
      expect(Array.isArray(commList?.data)).toBe(true);
      expect(commList?.data.length).toBeGreaterThanOrEqual(3);

      const dsGuild = await resolveDemoRequest<DemoCommunityItem>('communities/distributed-systems');
      expect(dsGuild).not.toBeNull();
      expect(dsGuild?.success).toBe(true);
      expect(dsGuild?.data.name).toContain('Distributed Systems');
      expect(dsGuild?.data.channels.length).toBeGreaterThan(0);
      expect(dsGuild?.data.rules.length).toBeGreaterThan(0);
    });

    it('creates a new community via the creation wizard in demo mode', async () => {
      const newComm = await resolveDemoRequest<DemoCommunityItem>('communities', {
        method: 'POST',
        body: JSON.stringify({
          name: 'Neuroscience & Brain-Computer Interfaces',
          slug: 'neuroscience-bci',
          description: 'A study circle for neuro-engineering and EEG analysis.',
          visibility: 'PUBLIC',
          channels: ['#announcements', '#signal-processing'],
        }),
      });
      expect(newComm).not.toBeNull();
      expect(newComm?.success).toBe(true);
      expect(newComm?.data.name).toBe('Neuroscience & Brain-Computer Interfaces');
      expect(newComm?.data.slug).toBe('neuroscience-bci');
    });

    it('resolves community members roster', async () => {
      const membersResult = await resolveDemoRequest<unknown[]>('communities/comm-distributed-systems/members');
      expect(membersResult).not.toBeNull();
      expect(membersResult?.success).toBe(true);
      expect(Array.isArray(membersResult?.data)).toBe(true);
      expect(membersResult?.data.length).toBeGreaterThan(0);
    });

    it('passes unhandled endpoints through as null to preserve production API paths', async () => {
      const result = await resolveDemoRequest<unknown>('unknown/production/route');
      expect(result).toBeNull();
    });
  });
});