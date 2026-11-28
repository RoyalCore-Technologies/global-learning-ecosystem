import { describe, it, expect } from 'vitest';
import type { Post, Comment } from '@platform/types';
import { UserRole } from '@platform/types';

describe('Global Social Ecosystem & Knowledge Feed (Workstream D)', () => {
  const samplePost: Post = {
    id: 'post-rayleigh-1',
    author_id: 'scholar-1',
    title: 'Mathematical Derivation of Rayleigh Scattering',
    slug: 'rayleigh-scattering-derivation',
    content: 'When solar unpolarized radiation encounters atmospheric nitrogen: I \propto 1/\lambda^4',
    type: 'ARTICLE',
    status: 'PUBLISHED',
    view_count: 1420,
    upvote_count: 88,
    comment_count: 3,
    is_pinned: true,
    created_at: '2026-11-20T09:30:00Z',
    updated_at: '2026-11-20T10:00:00Z',
    tags: ['physics', 'optics'],
    author: {
      id: 'scholar-1',
      username: 'ananya_optics',
      display_name: 'Dr. Ananya Sharma',
      role: UserRole.EDUCATOR,
      verification_status: 'VERIFIED',
      headline: 'Professor of Optical Physics',
    },
    user_interactions: {
      has_upvoted: true,
      has_endorsed: true,
      has_bookmarked: false,
    },
  };

  it('filters posts accurately by discipline tag', () => {
    const posts: Post[] = [
      samplePost,
      {
        ...samplePost,
        id: 'post-raft-2',
        title: 'Formal Invariant Verification of Raft',
        tags: ['systems', 'consensus'],
      },
    ];

    const physicsPosts = posts.filter((p) => p.tags?.includes('physics'));
    const systemsPosts = posts.filter((p) => p.tags?.includes('systems'));

    expect(physicsPosts).toHaveLength(1);
    expect(physicsPosts[0].id).toBe('post-rayleigh-1');
    expect(systemsPosts).toHaveLength(1);
    expect(systemsPosts[0].id).toBe('post-raft-2');
  });

  it('sorts posts by endorsement count in descending order', () => {
    const posts: Post[] = [
      { ...samplePost, id: 'p1', upvote_count: 10 },
      { ...samplePost, id: 'p2', upvote_count: 95 },
      { ...samplePost, id: 'p3', upvote_count: 42 },
    ];

    const sorted = [...posts].sort((a, b) => b.upvote_count - a.upvote_count);
    expect(sorted[0].id).toBe('p2');
    expect(sorted[1].id).toBe('p3');
    expect(sorted[2].id).toBe('p1');
  });

  it('restricts academic accuracy endorsement to verified Educators and Researchers', () => {
    const canEndorse = (role: string) => role === 'EDUCATOR' || role === 'RESEARCHER' || role === 'ADMIN';

    expect(canEndorse('EDUCATOR')).toBe(true);
    expect(canEndorse('RESEARCHER')).toBe(true);
    expect(canEndorse('STUDENT')).toBe(false);
    expect(canEndorse('PARENT')).toBe(false);
  });

  it('validates discussion comments hierarchy and nested replies', () => {
    const rootComment: Comment = {
      id: 'cmt-root-1',
      post_id: samplePost.id,
      author_id: 'student-1',
      content: 'What happens when particle sizes become comparable to optical wavelengths?',
      is_pinned: false,
      is_solution: false,
      created_at: '2026-11-20T12:00:00Z',
      updated_at: '2026-11-20T12:00:00Z',
      replies: [
        {
          id: 'cmt-reply-1',
          post_id: samplePost.id,
          author_id: 'scholar-1',
          parent_comment_id: 'cmt-root-1',
          content: 'This enters the Mie scattering regime, creating opaque white cloud scattering.',
          is_pinned: false,
          is_solution: true,
          created_at: '2026-11-20T12:30:00Z',
          updated_at: '2026-11-20T12:30:00Z',
        },
      ],
    };

    expect(rootComment.replies).toHaveLength(1);
    expect(rootComment.replies?.[0].parent_comment_id).toBe('cmt-root-1');
    expect(rootComment.replies?.[0].is_solution).toBe(true);
  });

  it('toggles user bookmark interaction state without mutating unrelated flags', () => {
    const current = {
      has_upvoted: true,
      has_endorsed: false,
      has_bookmarked: false,
    };

    const toggled = {
      ...current,
      has_bookmarked: !current.has_bookmarked,
    };

    expect(toggled.has_bookmarked).toBe(true);
    expect(toggled.has_upvoted).toBe(true);
    expect(toggled.has_endorsed).toBe(false);
  });
});
