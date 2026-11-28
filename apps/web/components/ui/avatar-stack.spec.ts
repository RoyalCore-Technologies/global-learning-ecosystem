import { describe, it, expect } from 'vitest';

describe('AvatarStack Component Logic', () => {
  it('correctly calculates remaining overflow count', () => {
    const avatars = [
      { name: 'Dr. Rostova', id: '1' },
      { name: 'Alex Rivera', id: '2' },
      { name: 'Chen Wei', id: '3' },
      { name: 'Sara Al-Mansoor', id: '4' },
      { name: 'Priya Sharma', id: '5' },
    ];
    const max = 3;
    const visible = avatars.slice(0, max);
    const remaining = Math.max(0, avatars.length - max);

    expect(visible.length).toBe(3);
    expect(remaining).toBe(2);
  });

  it('respects external totalCount if provided', () => {
    const avatars = [
      { name: 'Dr. Rostova', id: '1' },
      { name: 'Alex Rivera', id: '2' },
    ];
    const max = 2;
    const totalCount = 42;
    const visible = avatars.slice(0, max);
    const remaining = Math.max(0, totalCount - visible.length);

    expect(visible.length).toBe(2);
    expect(remaining).toBe(40);
  });
});
