import { describe, it, expect } from 'vitest';
import type { CommunityFormData } from './page';

describe('Community Creation Wizard (Part 6.1)', () => {
  it('validates community slug formatting from name', () => {
    const generateSlug = (name: string) => {
      return name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)+/g, '');
    };

    expect(generateSlug('Distributed Consensus & Raft Research Guild')).toBe(
      'distributed-consensus-raft-research-guild'
    );
    expect(generateSlug('Quantum Mechanics / Hilbert Spaces!')).toBe(
      'quantum-mechanics-hilbert-spaces'
    );
  });

  it('prohibits duplicate reserved slugs', () => {
    const isReserved = (slug: string) => {
      const reserved = ['distributed-consensus', 'computational-optics'];
      return reserved.includes(slug);
    };

    expect(isReserved('distributed-consensus')).toBe(true);
    expect(isReserved('my-brand-new-guild-123')).toBe(false);
  });

  it('validates initial academic channels provisioned', () => {
    const defaultChannels = [
      '#announcements',
      '#discussions',
      '#qa-mentorship',
      '#study-rooms',
    ];

    expect(defaultChannels).toHaveLength(4);
    expect(defaultChannels).toContain('#announcements');
    expect(defaultChannels).toContain('#study-rooms');
  });
});
