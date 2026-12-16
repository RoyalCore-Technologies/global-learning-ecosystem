import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const createBrowserClientMock = vi.fn((url: string, key: string) => ({
  __mockClient: true,
  url,
  key,
  auth: {
    getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
  },
}));

vi.mock('@supabase/ssr', () => ({
  createBrowserClient: createBrowserClientMock,
}));

describe('Supabase Browser Client Fail-Closed Guarantees', () => {
  const originalEnv = { ...process.env };
  const originalWindow = globalThis.window;

  beforeEach(() => {
    vi.resetModules();
    createBrowserClientMock.mockClear();
    process.env = { ...originalEnv };
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      globalThis.window = originalWindow;
    }
    vi.restoreAllMocks();
  });

  it('rejects missing, blank, invalid, or placeholder browser configuration', async () => {
    const { isSupabaseBrowserConfigured, getSupabaseBrowserClient, SupabaseConfigurationError } =
      await import('./client');

    expect(isSupabaseBrowserConfigured()).toBe(false);
    expect(() => getSupabaseBrowserClient()).toThrow(SupabaseConfigurationError);

    process.env.NEXT_PUBLIC_SUPABASE_URL = '   ';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key-value';
    expect(isSupabaseBrowserConfigured()).toBe(false);

    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://placeholder-project.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'placeholder-anon-key';
    expect(isSupabaseBrowserConfigured()).toBe(false);
    expect(() => getSupabaseBrowserClient()).toThrow(
      /Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY/
    );

    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://your-project-id.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'your-supabase-anon-key';
    expect(isSupabaseBrowserConfigured()).toBe(false);

    process.env.NEXT_PUBLIC_SUPABASE_URL = 'not-a-valid-url';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'valid-looking-anon-key';
    expect(isSupabaseBrowserConfigured()).toBe(false);

    expect(createBrowserClientMock).not.toHaveBeenCalled();
  });

  it('creates a singleton client using only public URL and anon key when configured', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = '  https://learnova-test.supabase.co  ';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = '  sb_anon_public_key_12345  ';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'should-never-be-read-in-browser';

    const { isSupabaseBrowserConfigured, getSupabaseBrowserClient } = await import('./client');

    expect(isSupabaseBrowserConfigured()).toBe(true);

    const first = getSupabaseBrowserClient();
    const second = getSupabaseBrowserClient();

    expect(first).toBe(second);
    expect(createBrowserClientMock).toHaveBeenCalledTimes(1);
    expect(createBrowserClientMock).toHaveBeenCalledWith(
      'https://learnova-test.supabase.co',
      'sb_anon_public_key_12345'
    );
  });

  it('recreates browser client if public configuration changes', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://project-a.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-a';

    const { getSupabaseBrowserClient } = await import('./client');
    const clientA = getSupabaseBrowserClient();

    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://project-b.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-b';

    const clientB = getSupabaseBrowserClient();

    expect(clientB).not.toBe(clientA);
    expect(createBrowserClientMock).toHaveBeenCalledTimes(2);
  });

  it('allows apiClient guest requests in browser runtime when Supabase is unconfigured without warnings or rejections', async () => {
    (globalThis as { window?: unknown }).window = {
      location: { pathname: '/explore', search: '', href: '' },
      sessionStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    };
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ items: [] }),
    });
    globalThis.fetch = fetchMock;

    const { apiClient } = await import('../api-client');
    const result = await apiClient<{ items: unknown[] }>('posts?limit=10');

    expect(result.success).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(createBrowserClientMock).not.toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalled();
  });
});
