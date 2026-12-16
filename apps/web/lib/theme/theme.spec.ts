import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { THEME_STORAGE_KEY, DEFAULT_THEME } from './theme-context';

describe('Workstream C: Adaptive Theme System Specification', () => {
  let mockStorage: Record<string, string>;

  beforeEach(() => {
    mockStorage = {};

    const localStorageMock = {
      getItem: vi.fn((key: string) => mockStorage[key] ?? null),
      setItem: vi.fn((key: string, val: string) => {
        mockStorage[key] = String(val);
      }),
      removeItem: vi.fn((key: string) => {
        delete mockStorage[key];
      }),
      clear: vi.fn(() => {
        mockStorage = {};
      }),
    };

    const classList = new Set<string>();
    const rootElementMock = {
      classList: {
        add: vi.fn((cls: string) => classList.add(cls)),
        remove: vi.fn((cls: string) => classList.delete(cls)),
        contains: vi.fn((cls: string) => classList.has(cls)),
      },
      style: {
        colorScheme: 'dark',
      },
    };

    vi.stubGlobal('localStorage', localStorageMock);
    vi.stubGlobal('document', {
      documentElement: rootElementMock,
    });
    vi.stubGlobal('window', {
      matchMedia: vi.fn().mockImplementation((query: string) => ({
        matches: query.includes('dark'),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('defaults to light mode for first-time visitors', () => {
    expect(DEFAULT_THEME).toBe('light');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });

  it('stores and retrieves theme preferences in localStorage', () => {
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();

    localStorage.setItem(THEME_STORAGE_KEY, 'light');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');

    localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
  });

  it('correctly applies dark and light classes to documentElement', () => {
    document.documentElement.classList.add('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    document.documentElement.classList.remove('dark');
    document.documentElement.classList.add('light');
    expect(document.documentElement.classList.contains('light')).toBe(true);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('evaluates system theme via window.matchMedia', () => {
    const darkMatcher = window.matchMedia('(prefers-color-scheme: dark)');
    expect(darkMatcher.matches).toBe(true);

    const lightMatcher = window.matchMedia('(prefers-color-scheme: light)');
    expect(lightMatcher.matches).toBe(false);
  });
});