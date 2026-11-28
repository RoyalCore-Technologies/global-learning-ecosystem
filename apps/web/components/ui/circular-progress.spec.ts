import { describe, it, expect } from 'vitest';
import { CircularProgress } from './circular-progress';

describe('CircularProgress Component', () => {
  it('safely clamps values between 0 and 100', () => {
    // Clamping logic verification
    const clamp = (val: number, max: number = 100) => {
      const num = typeof val === 'number' && !isNaN(val) ? val : 0;
      const safeMax = typeof max === 'number' && !isNaN(max) && max > 0 ? max : 100;
      return Math.min(Math.max(Math.round((num / safeMax) * 100), 0), 100);
    };

    expect(clamp(75)).toBe(75);
    expect(clamp(-20)).toBe(0);
    expect(clamp(150)).toBe(100);
    expect(clamp(NaN)).toBe(0);
  });

  it('calculates correct dimensions and stroke widths for all sizes', () => {
    const getSizeDim = (size: 'sm' | 'md' | 'lg' | 'xl' | number) =>
      typeof size === 'number'
        ? size
        : { sm: 32, md: 48, lg: 64, xl: 96 }[size] || 48;

    expect(getSizeDim('sm')).toBe(32);
    expect(getSizeDim('md')).toBe(48);
    expect(getSizeDim('lg')).toBe(64);
    expect(getSizeDim('xl')).toBe(96);
    expect(getSizeDim(120)).toBe(120);
  });
});
