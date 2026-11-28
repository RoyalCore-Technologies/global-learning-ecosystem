import { describe, it, expect } from 'vitest';
import { GLOBAL_SEARCH_INDEX, type SearchItem } from './command-palette';

describe('Unified Command Palette & Global Search (Workstream K)', () => {
  it('indexes multiple academic domains (Courses, Communities, Insights, Actions)', () => {
    expect(GLOBAL_SEARCH_INDEX.length).toBeGreaterThanOrEqual(10);
    const categories = new Set(GLOBAL_SEARCH_INDEX.map((i) => i.category));
    expect(categories.has('COURSE')).toBe(true);
    expect(categories.has('COMMUNITY')).toBe(true);
    expect(categories.has('INSIGHT')).toBe(true);
    expect(categories.has('ACTION')).toBe(true);
  });

  it('filters search index cleanly by query string across title and description', () => {
    const search = (q: string, filter: string = 'ALL') => {
      const lower = q.toLowerCase();
      return GLOBAL_SEARCH_INDEX.filter((item) => {
        if (filter !== 'ALL' && item.category !== filter) return false;
        if (!q.trim()) return true;
        return (
          item.title.toLowerCase().includes(lower) ||
          item.description.toLowerCase().includes(lower) ||
          (item.badge || '').toLowerCase().includes(lower)
        );
      });
    };

    const raftResults = search('Raft');
    expect(raftResults.length).toBeGreaterThan(0);
    expect(raftResults.some((r) => r.category === 'COURSE')).toBe(true);
    expect(raftResults.some((r) => r.category === 'INSIGHT')).toBe(true);

    const opticsResults = search('Optics', 'COMMUNITY');
    expect(opticsResults).toHaveLength(1);
    expect(opticsResults[0].title).toContain('Computational Optics');

    const emptyResults = search('nonexistent_quantum_gizmo_query_123');
    expect(emptyResults).toHaveLength(0);
  });

  it('validates navigation URLs and accessibility badges for search items', () => {
    for (const item of GLOBAL_SEARCH_INDEX) {
      expect(item.id).toBeTruthy();
      expect(item.title).toBeTruthy();
      expect(item.url).toMatch(/^\/[a-z0-9_-]+/);
      expect(item.description).toBeTruthy();
      if (item.badge) {
        expect(typeof item.badge).toBe('string');
      }
    }
  });
});
