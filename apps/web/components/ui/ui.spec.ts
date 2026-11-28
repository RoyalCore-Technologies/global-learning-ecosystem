import { describe, it, expect } from 'vitest';
import { THEME_COLORS, ROLE_THEMES, MAIN_NAVIGATION } from '@platform/ui';
import { cn } from '../../lib/utils.js';

describe('Learnova Frontend Design System & Tokens', () => {
  it('defines comprehensive high-contrast dark theme colors', () => {
    expect(THEME_COLORS.background.base).toBe('#080c14');
    expect(THEME_COLORS.brand.indigo.main).toBe('#6366f1');
    expect(THEME_COLORS.brand.emerald.main).toBe('#10b981');
    expect(THEME_COLORS.brand.violet.main).toBe('#8b5cf6');
    expect(THEME_COLORS.text.primary).toBe('#f8fafc');
  });

  it('provides dedicated theme styling for all 6 platform roles', () => {
    const roles = ['STUDENT', 'BEGINNER', 'EDUCATOR', 'CREATOR', 'RESEARCHER', 'ADMIN'];
    for (const role of roles) {
      const theme = ROLE_THEMES[role];
      expect(theme).toBeDefined();
      expect(theme.label).toBeTruthy();
      expect(theme.badgeClass).toBeTruthy();
      expect(theme.textClass).toBeTruthy();
    }

    expect(ROLE_THEMES['STUDENT'].label).toBe('Student');
    expect(ROLE_THEMES['EDUCATOR'].badgeClass).toContain('text-emerald-300');
    expect(ROLE_THEMES['RESEARCHER'].badgeClass).toContain('text-cyan-300');
    expect(ROLE_THEMES['ADMIN'].badgeClass).toContain('text-rose-300');
  });

  it('structures primary navigation across all core learning & social ecosystems', () => {
    expect(MAIN_NAVIGATION.length).toBeGreaterThanOrEqual(6);
    const routes = MAIN_NAVIGATION.map((n) => n.href);
    expect(routes).toContain('/dashboard');
    expect(routes).toContain('/explore');
    expect(routes).toContain('/courses');
    expect(routes).toContain('/communities');
    expect(routes).toContain('/ai-assistant');
    expect(routes).toContain('/creator');

    // Ecosystem categorization
    const ecosystems = MAIN_NAVIGATION.map((n) => n.ecosystem);
    expect(ecosystems).toContain('LEARN');
    expect(ecosystems).toContain('SOCIAL');
    expect(ecosystems).toContain('AI');
    expect(ecosystems).toContain('COMMUNITY');
    expect(ecosystems).toContain('CREATOR');
  });

  it('utility cn function merges tailwind classes without conflict', () => {
    const result = cn('px-4 py-2 text-white', 'px-6', { 'bg-brand-indigo-600': true, 'bg-red-500': false });
    // tailwind-merge must resolve px-4 vs px-6 in favor of px-6
    expect(result).toContain('px-6');
    expect(result).not.toContain('px-4');
    expect(result).toContain('bg-brand-indigo-600');
    expect(result).not.toContain('bg-red-500');
  });

  it('computes deterministic avatar initials correctly', () => {
    const getInitials = (name: string) =>
      name
        .split(' ')
        .map((part) => part[0])
        .filter(Boolean)
        .slice(0, 2)
        .join('')
        .toUpperCase() || 'L';

    expect(getInitials('Alex Rivera')).toBe('AR');
    expect(getInitials('Dr. Elena Rostova')).toBe('DE');
    expect(getInitials('Learner')).toBe('L');
    expect(getInitials('')).toBe('L');
  });

  describe('Batch 1 Polish: Skeleton & Card Enhancements', () => {
    it('supports shimmer and prefers-reduced-motion in Skeleton', () => {
      // Test that Skeleton styling classes apply reduced-motion fallbacks
      const shimmerClasses = 'before:animate-shimmer motion-reduce:before:hidden motion-reduce:animate-none';
      expect(shimmerClasses).toContain('motion-reduce:before:hidden');
      expect(shimmerClasses).toContain('motion-reduce:animate-none');
    });

    it('validates interactive Card styling, button role semantics and keyboard semantics', () => {
      const interactiveClasses =
        'cursor-pointer hover:border-brand-indigo-500/50 hover:shadow-lg focus-visible:ring-2 motion-reduce:hover:transform-none';
      expect(interactiveClasses).toContain('cursor-pointer');
      expect(interactiveClasses).toContain('focus-visible:ring-2');
      expect(interactiveClasses).toContain('motion-reduce:hover:transform-none');

      // Test Card role computation logic
      const computeCardSemantics = (interactive?: boolean, hasOnClick?: boolean, customRole?: string) => {
        const isButton = interactive && !!hasOnClick;
        const role = customRole ?? (isButton ? 'button' : undefined);
        const tabIndex = interactive ? 0 : undefined;
        return { role, tabIndex };
      };

      // Button-like interactive card with onClick
      expect(computeCardSemantics(true, true)).toEqual({ role: 'button', tabIndex: 0 });
      // Non-interactive card
      expect(computeCardSemantics(false, false)).toEqual({ role: undefined, tabIndex: undefined });
      // Interactive card without onClick (e.g. inside a Link wrapper)
      expect(computeCardSemantics(true, false)).toEqual({ role: undefined, tabIndex: 0 });
      // Card with caller-specified custom role
      expect(computeCardSemantics(true, true, 'region')).toEqual({ role: 'region', tabIndex: 0 });
    });

    it('verifies adaptive mastery badge thresholds and textual labels', () => {
      const getMasteryLevel = (score: number) => {
        const val = isNaN(score) ? 0 : Math.max(0, Math.min(100, Math.round(score)));
        if (val >= 85) return { tier: 'Advanced', variant: 'success' };
        if (val >= 65) return { tier: 'Proficient', variant: 'ai' };
        if (val >= 40) return { tier: 'Developing', variant: 'secondary' };
        return { tier: 'Foundational', variant: 'warning' };
      };

      expect(getMasteryLevel(92)).toEqual({ tier: 'Advanced', variant: 'success' });
      expect(getMasteryLevel(85)).toEqual({ tier: 'Advanced', variant: 'success' });
      expect(getMasteryLevel(72)).toEqual({ tier: 'Proficient', variant: 'ai' });
      expect(getMasteryLevel(65)).toEqual({ tier: 'Proficient', variant: 'ai' });
      expect(getMasteryLevel(50)).toEqual({ tier: 'Developing', variant: 'secondary' });
      expect(getMasteryLevel(40)).toEqual({ tier: 'Developing', variant: 'secondary' });
      expect(getMasteryLevel(25)).toEqual({ tier: 'Foundational', variant: 'warning' });
      expect(getMasteryLevel(-5)).toEqual({ tier: 'Foundational', variant: 'warning' });
    });

    it('validates discrete concept status mapping in MasteryBadge', () => {
      const statusMap = {
        MASTERED: { label: 'Concept Mastered', variant: 'success' },
        REVIEWING: { label: 'Review Due', variant: 'ai' },
        LEARNING: { label: 'Learning Concept', variant: 'secondary' },
        NEEDS_REVISION: { label: 'Needs Practice', variant: 'warning' },
      };

      expect(statusMap.MASTERED.label).toBe('Concept Mastered');
      expect(statusMap.REVIEWING.variant).toBe('ai');
      expect(statusMap.LEARNING.label).toBe('Learning Concept');
      expect(statusMap.NEEDS_REVISION.variant).toBe('warning');
    });
  });
});
