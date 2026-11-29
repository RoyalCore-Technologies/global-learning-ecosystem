import { describe, it, expect, beforeEach } from 'vitest';
import { resolveDemoRequest, resetDemoState } from './demo-service';

interface DemoPost {
  id: string;
  title: string;
  slug: string;
  content: string;
  type: string;
  tags: string[];
  upvote_count: number;
  author: { display_name: string; username: string; verification_status: string };
  user_interactions: { has_upvoted: boolean };
}

interface DemoCommunity {
  name: string;
  slug: string;
  description: string;
  member_count: number;
  channels: unknown[];
  rules: unknown[];
  user_membership: { role: string };
}

interface DemoMember {
  role: string;
}

interface DemoProfile {
  display_name: string;
  username: string;
  role: string;
}

describe('Workstream C: Four Defect Regression Test Suite', () => {
  beforeEach(() => {
    resetDemoState();
  });

  describe('Defect Regression 1: Offline Explore Feed Filtering & Post Resolution', () => {
    it('1.1 loads default recent academic posts with valid schema', async () => {
      const res = await resolveDemoRequest<DemoPost[]>('posts?feed=recent&limit=25');
      expect(res).not.toBeNull();
      expect(res?.success).toBe(true);
      expect(Array.isArray(res?.data)).toBe(true);
      expect(res?.data?.length).toBeGreaterThanOrEqual(4);

      const first = res?.data?.[0];
      expect(first).toHaveProperty('id');
      expect(first).toHaveProperty('title');
      expect(first).toHaveProperty('slug');
      expect(first).toHaveProperty('content');
      expect(first).toHaveProperty('author');
      expect(first?.author).toHaveProperty('display_name');
      expect(first?.author).toHaveProperty('verification_status');
    });

    it('1.2 filters accurately by academic category tag', async () => {
      const systemsRes = await resolveDemoRequest<DemoPost[]>('posts?tag=systems');
      expect(systemsRes?.success).toBe(true);
      expect(systemsRes?.data?.length).toBeGreaterThanOrEqual(1);
      systemsRes?.data?.forEach((p) => {
        expect(p.tags).toContain('systems');
      });

      const aiRes = await resolveDemoRequest<DemoPost[]>('posts?tag=ai');
      expect(aiRes?.success).toBe(true);
      expect(aiRes?.data?.length).toBeGreaterThanOrEqual(1);
      aiRes?.data?.forEach((p) => {
        expect(p.tags).toContain('ai');
      });
    });

    it('1.3 filters accurately by post type (ARTICLE vs TUTORIAL vs SNIPPET)', async () => {
      const tutorialRes = await resolveDemoRequest<DemoPost[]>('posts?type=TUTORIAL');
      expect(tutorialRes?.success).toBe(true);
      tutorialRes?.data?.forEach((p) => {
        expect(p.type).toBe('TUTORIAL');
      });

      const snippetRes = await resolveDemoRequest<DemoPost[]>('posts?type=SNIPPET');
      expect(snippetRes?.success).toBe(true);
      snippetRes?.data?.forEach((p) => {
        expect(p.type).toBe('SNIPPET');
      });
    });

    it('1.4 performs case-insensitive full-text keyword search', async () => {
      const searchRes = await resolveDemoRequest<DemoPost[]>('posts?search=byzantine');
      expect(searchRes?.success).toBe(true);
      expect(searchRes?.data?.length).toBeGreaterThanOrEqual(1);
      expect(searchRes?.data?.[0].title.toLowerCase()).toContain('byzantine');

      const noMatchRes = await resolveDemoRequest<DemoPost[]>('posts?search=nonexistent_xyz_query');
      expect(noMatchRes?.success).toBe(true);
      expect(noMatchRes?.data?.length).toBe(0);
    });

    it('1.5 sorts correctly by peer-review endorsements and recency', async () => {
      const endorsedRes = await resolveDemoRequest<DemoPost[]>('posts?feed=endorsed');
      expect(endorsedRes?.success).toBe(true);
      const counts = endorsedRes?.data?.map((p) => p.upvote_count) ?? [];
      for (let i = 0; i < counts.length - 1; i++) {
        expect(counts[i]).toBeGreaterThanOrEqual(counts[i + 1]);
      }
    });
  });

  describe('Defect Regression 2: Community Guild Details & Member Rosters', () => {
    it('2.1 resolves known academic guild by slug with channels and rules', async () => {
      const res = await resolveDemoRequest<DemoCommunity>('communities/distributed-systems');
      expect(res).not.toBeNull();
      expect(res?.success).toBe(true);
      expect(res?.data?.name).toBe('Distributed Systems & Cloud Guild');
      expect(res?.data?.slug).toBe('distributed-systems');
      expect(res?.data?.channels.length).toBeGreaterThanOrEqual(3);
      expect(res?.data?.rules.length).toBeGreaterThanOrEqual(2);
      expect(res?.data?.member_count).toBeGreaterThan(0);
    });

    it('2.2 resolves community member roster with student and educator roles', async () => {
      const res = await resolveDemoRequest<DemoMember[]>('communities/comm-distributed-systems/members');
      expect(res?.success).toBe(true);
      expect(Array.isArray(res?.data)).toBe(true);
      expect(res?.data?.length).toBeGreaterThanOrEqual(3);

      const roles = res?.data?.map((m) => m.role);
      expect(roles).toContain('LEAD');
      expect(roles).toContain('MEMBER');
      expect(roles).toContain('MODERATOR');
    });

    it('2.3 generates safe dynamic academic community for newly accessed slugs', async () => {
      const res = await resolveDemoRequest<DemoCommunity>('communities/quantum-thermodynamics');
      expect(res?.success).toBe(true);
      expect(res?.data?.name).toContain('Quantum Thermodynamics');
      expect(res?.data?.slug).toBe('quantum-thermodynamics');
      expect(res?.data?.channels.length).toBeGreaterThan(0);
      expect(res?.data?.user_membership.role).toBe('MEMBER');
    });
  });

  describe('Defect Regression 3: Community Creation Wizard & Dynamic Registration', () => {
    it('3.1 registers new guild, stores in-memory, and retains custom channels and rules', async () => {
      const payload = {
        name: 'Computational Neuroscience Guild',
        slug: 'computational-neuroscience',
        description: 'Exploring spiking neural networks, synaptic plasticity, and EEG decoding.',
        visibility: 'PUBLIC',
        channels: ['#announcements', '#spiking-models', '#eeg-datasets'],
        rules: ['Cite biological evidence.', 'Respect intellectual diversity.'],
      };

      const createRes = await resolveDemoRequest<DemoCommunity>('communities', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      expect(createRes?.success).toBe(true);
      expect(createRes?.data?.slug).toBe('computational-neuroscience');
      expect(createRes?.data?.name).toBe('Computational Neuroscience Guild');
      expect(createRes?.data?.channels.length).toBe(3);
      expect(createRes?.data?.rules.length).toBe(2);
      expect(createRes?.data?.user_membership.role).toBe('LEAD');

      // Verify immediate lookup by slug returns the created community
      const fetchRes = await resolveDemoRequest<DemoCommunity>('communities/computational-neuroscience');
      expect(fetchRes?.success).toBe(true);
      expect(fetchRes?.data?.description).toContain('spiking neural networks');
    });
  });

  describe('Defect Regression 4: Academic Messaging State & Search', () => {
    it('4.1 verifies user profile resolution for messaging participants', async () => {
      const profileRes = await resolveDemoRequest<DemoProfile>('profiles/me');
      expect(profileRes?.success).toBe(true);
      expect(profileRes?.data?.display_name).toBeDefined();
      expect(profileRes?.data?.username).toBe('aarav_sharma');
      expect(profileRes?.data?.role).toBe('STUDENT');
    });

    it('4.2 post creation prepends to active feed and generates correct metadata', async () => {
      const postPayload = {
        title: 'Fourier Transform Invariants in Wave Optics',
        content: 'Analyzing spatial frequency distributions in Fraunhofer diffraction patterns.',
        category: 'physics',
        type: 'ARTICLE',
      };

      const createRes = await resolveDemoRequest<DemoPost>('posts', {
        method: 'POST',
        body: JSON.stringify(postPayload),
      });

      expect(createRes?.success).toBe(true);
      expect(createRes?.data?.title).toBe(postPayload.title);
      expect(createRes?.data?.author.username).toBe('aarav_sharma');
      expect(createRes?.data?.user_interactions.has_upvoted).toBe(true);

      const feedRes = await resolveDemoRequest<DemoPost[]>('posts?feed=recent');
      expect(feedRes?.data?.[0].title).toBe(postPayload.title);
    });
  });
});
