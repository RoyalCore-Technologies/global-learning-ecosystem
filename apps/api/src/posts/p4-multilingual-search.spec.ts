import { describe, it, expect, beforeEach, vi } from 'vitest';
import { PostsService } from './posts.service.js';
import { CommunitiesService } from '../communities/communities.service.js';
import { DatabaseService } from '../database/database.service.js';

describe('P4 Multilingual Unicode Search Regression Suite', () => {
  let postsService: PostsService;
  let communitiesService: CommunitiesService;
  let orSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    orSpy = vi.fn();

    const makeChain = () => {
      const chain: Record<string, any> = {
        select: vi.fn(() => chain),
        eq: vi.fn(() => chain),
        in: vi.fn(() => chain),
        or: vi.fn((expr: string) => {
          orSpy(expr);
          return chain;
        }),
        order: vi.fn(() => chain),
        range: vi.fn(async () => ({ data: [], count: 0, error: null })),
      };
      return chain;
    };

    const mockSupabaseClient = {
      from: vi.fn(() => makeChain()),
    };

    const mockDatabaseService = {
      getClient: vi.fn().mockReturnValue(mockSupabaseClient),
      getAdminClient: vi.fn().mockReturnValue(mockSupabaseClient),
    } as unknown as DatabaseService;

    postsService = new PostsService(mockDatabaseService);
    communitiesService = new CommunitiesService(mockDatabaseService);
  });

  it.each([
    ['Arabic', 'الذكاء الاصطناعي'],
    ['Hindi (with Devanagari combining vowel marks)', 'गणित और हिन्दी'],
    ['Telugu (with Telugu vowel marks)', 'తెలుగు గణితం'],
    ['Chinese', '机器学习'],
    ['Japanese', '量子計算'],
    ['Spanish accented', 'Matemáticas avanzadas'],
    ['Portuguese hyphenated', 'cálculo-numérico'],
  ])('preserves %s Unicode script in PostsService.getFeed search query (%s)', async (_label, queryText) => {
    await postsService.getFeed({ search: queryText });

    expect(orSpy).toHaveBeenCalledTimes(1);
    const filterExpr = orSpy.mock.calls[0][0] as string;
    expect(filterExpr).toContain(`title.ilike.%${queryText}%`);
    expect(filterExpr).toContain(`summary.ilike.%${queryText}%`);
  });

  it.each([
    ['Arabic', 'الخوارزميات'],
    ['Hindi', 'भौतिकी विज्ञान'],
    ['Telugu', 'కంప్యూటర్ సైన్స్'],
    ['CJK', 'アルゴリズム'],
  ])('preserves %s Unicode script in CommunitiesService.getCommunities search (%s)', async (_label, queryText) => {
    await communitiesService.getCommunities({ search: queryText });

    expect(orSpy).toHaveBeenCalledTimes(1);
    const filterExpr = orSpy.mock.calls[0][0] as string;
    expect(filterExpr).toContain(`name.ilike.%${queryText}%`);
    expect(filterExpr).toContain(`description.ilike.%${queryText}%`);
  });

  it('strips PostgREST operator/punctuation injection characters while preserving Unicode words', async () => {
    await postsService.getFeed({ search: 'الفيزياء,id.eq.1;drop()' });

    expect(orSpy).toHaveBeenCalledTimes(1);
    const filterExpr = orSpy.mock.calls[0][0] as string;
    expect(filterExpr).toBe('title.ilike.%الفيزياءideq1drop%,summary.ilike.%الفيزياءideq1drop%');
  });
});
