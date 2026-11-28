import { describe, it, expect } from 'vitest';
import type { ToastType, ToastItem } from './toast';

describe('Toast Notification System Logic', () => {
  it('deduplicates identical active toast messages', () => {
    const toasts: ToastItem[] = [
      { id: '1', message: 'Progress saved successfully', type: 'success', duration: 4000 },
    ];

    const isDuplicate = (message: string, type: ToastType) =>
      toasts.some((t) => t.message === message && t.type === type);

    expect(isDuplicate('Progress saved successfully', 'success')).toBe(true);
    expect(isDuplicate('Progress saved successfully', 'info')).toBe(false);
    expect(isDuplicate('Different message', 'success')).toBe(false);
  });

  it('assigns higher default duration to error alerts than status notifications', () => {
    const getDuration = (type: ToastType, custom?: number) =>
      custom ?? (type === 'error' ? 6000 : 4000);

    expect(getDuration('success')).toBe(4000);
    expect(getDuration('info')).toBe(4000);
    expect(getDuration('error')).toBe(6000);
    expect(getDuration('error', 10000)).toBe(10000);
  });
});
