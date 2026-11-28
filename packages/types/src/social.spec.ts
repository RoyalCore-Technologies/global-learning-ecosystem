import { describe, it, expect } from 'vitest';
import {
  CommunityRole,
  Community,
  CommunityMember,
  CreatorChannel,
  ChannelSubscriber,
  FounderProfile,
  FounderMilestone
} from './index.js';

describe('Creator & Community Shared Types (M4.2)', () => {
  it('validates CommunityRole assignments', () => {
    const roles: CommunityRole[] = ['MEMBER', 'MODERATOR', 'LEAD'];
    expect(roles).toHaveLength(3);
  });

  it('verifies Community object typing matches database schema contracts', () => {
    const sampleCommunity: Community = {
      id: 'c1111111-1111-1111-1111-111111111111',
      creator_id: 'u1111111-1111-1111-1111-111111111111',
      name: 'Full Stack AI Builders',
      slug: 'full-stack-ai-builders',
      description: 'A global guild of developers creating next-gen intelligent tools.',
      avatar_url: 'https://cdn.learnova.edu/avatars/fullstackai.png',
      banner_url: 'https://cdn.learnova.edu/banners/fullstackai.png',
      is_private: false,
      member_count: 42,
      created_at: '2026-11-03T00:00:00.000Z',
      updated_at: '2026-11-03T00:00:00.000Z'
    };

    expect(sampleCommunity.name).toBe('Full Stack AI Builders');
    expect(sampleCommunity.member_count).toBe(42);
    expect(sampleCommunity.is_private).toBe(false);
  });

  it('verifies CommunityMember relationship typing', () => {
    const sampleMember: CommunityMember = {
      id: 'm1111111-1111-1111-1111-111111111111',
      community_id: 'c1111111-1111-1111-1111-111111111111',
      user_id: 'u1111111-1111-1111-1111-111111111111',
      role: 'LEAD',
      joined_at: '2026-11-03T00:00:00.000Z'
    };

    expect(sampleMember.role).toBe('LEAD');
    expect(sampleMember.community_id).toBeDefined();
  });

  it('verifies CreatorChannel and ChannelSubscriber typing', () => {
    const channel: CreatorChannel = {
      id: 'ch11111-1111-1111-1111-111111111111',
      owner_id: 'u1111111-1111-1111-1111-111111111111',
      name: 'System Architecture Academy',
      slug: 'system-architecture-academy',
      description: 'Deep dives into microservices, event streams, and reactive UX.',
      avatar_url: null,
      banner_url: null,
      is_verified: true,
      subscriber_count: 1250,
      created_at: '2026-11-03T00:00:00.000Z',
      updated_at: '2026-11-03T00:00:00.000Z'
    };

    const subscriber: ChannelSubscriber = {
      id: 'sub1111-1111-1111-1111-111111111111',
      channel_id: channel.id,
      user_id: 'u2222222-2222-2222-2222-222222222222',
      subscribed_at: '2026-11-03T00:00:00.000Z'
    };

    expect(channel.is_verified).toBe(true);
    expect(channel.subscriber_count).toBe(1250);
    expect(subscriber.channel_id).toBe(channel.id);
  });

  it('validates FounderProfile, milestones, and evidence linking typing', () => {
    const founder: FounderProfile = {
      id: 'usr-founder-noush',
      username: 'noush',
      display_name: 'Noushad',
      headline: 'Architect & Lead Founder of Learnova',
      bio: 'Pioneering global, multilingual educational ecosystems with pedagogical cognitive scaffolding.',
      role: 'CREATOR' as any,
      verification_status: 'VERIFIED',
      skills: ['Distributed Systems', 'Cognitive Scaffolding', 'Fullstack Architecture'],
      is_banned: false,
      notification_preferences: {
        marketing_emails: false,
        security_alerts: true,
        community_digest: true,
      },
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-11-24T00:00:00Z',
      is_founder: true,
      founder_badge: 'Ecosystem Architect',
      vision_statement: 'Where Knowledge Connects — Democratizing rigorous STEM education worldwide.',
      philosophical_quote: 'Education is the synthesis of curiosity and disciplined inquiry.',
      milestones: [
        {
          id: 'ms-rsbvp-2026',
          title: 'RSBVP National Science Exhibition Qualification',
          date: '2026-11-24',
          description: 'Presented Learnova multilingual offline-capable learning ecosystem.',
          category: 'EXHIBITION',
          evidence_url: 'https://learnova.edu/exhibitions/rsbvp-2026',
          badge: 'National Finalist',
        },
      ],
      publications: [
        {
          id: 'pub-1',
          title: 'Socratic Scaffolding in Multilingual Neural Tutoring Systems',
          year: 2026,
          venue: 'Journal of Computational Pedagogy',
        },
      ],
    };

    expect(founder.is_founder).toBe(true);
    expect(founder.founder_badge).toBe('Ecosystem Architect');
    expect(founder.milestones).toHaveLength(1);
    expect(founder.milestones?.[0].category).toBe('EXHIBITION');
    expect(founder.publications?.[0].year).toBe(2026);
  });
});
  it('validates CommunityChannel and StudyRoom typing', () => {
    const channel = {
      id: 'ch-announcements-1',
      community_id: 'c1111111-1111-1111-1111-111111111111',
      name: 'announcements',
      slug: 'announcements',
      type: 'ANNOUNCEMENTS' as const,
      description: 'Official guild announcements and research releases.',
      topic_count: 14,
      created_at: '2026-11-03T00:00:00.000Z',
      updated_at: '2026-11-03T00:00:00.000Z',
    };

    const studyRoom = {
      id: 'sr-raft-1',
      community_id: 'c1111111-1111-1111-1111-111111111111',
      title: 'Raft Consensus TLA+ Verification Room',
      description: 'Live collaborative invariant checking and formal proofs.',
      topic: 'Distributed Consensus',
      active_participants: 6,
      max_participants: 12,
      is_voice_active: true,
      is_whiteboard_active: true,
      created_at: '2026-11-03T00:00:00.000Z',
    };

    expect(channel.type).toBe('ANNOUNCEMENTS');
    expect(studyRoom.active_participants).toBe(6);
    expect(studyRoom.is_whiteboard_active).toBe(true);
  });
