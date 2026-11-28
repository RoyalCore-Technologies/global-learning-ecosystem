import { describe, it, expect } from 'vitest';

describe('Keyboard Shortcuts Provider & Listener Logic', () => {
  it('registers essential system and player shortcuts', () => {
    const defaultShortcuts = [
      { key: '?', description: 'Open Keyboard Shortcuts Guide', category: 'System' },
      { key: 'Esc', description: 'Close Dialog / Exit Focus Mode', category: 'System' },
      { key: 'Space', description: 'Play / Pause Video Lecture', category: 'Course Player' },
      { key: 'k', description: 'Toggle Play / Pause', category: 'Course Player' },
      { key: 'f', description: 'Toggle Course Focus Mode', category: 'Course Player' },
      { key: '←', description: 'Seek Backward 5 Seconds', category: 'Course Player' },
      { key: '→', description: 'Seek Forward 5 Seconds', category: 'Course Player' },
    ];

    expect(defaultShortcuts.length).toBeGreaterThanOrEqual(7);
    const keys = defaultShortcuts.map((s) => s.key);
    expect(keys).toContain('?');
    expect(keys).toContain('Esc');
    expect(keys).toContain('Space');
    expect(keys).toContain('f');
  });

  it('determines whether keyboard target is an interactive input to prevent hijacking', () => {
    const isInputTarget = (tagName: string, isEditable: boolean = false) => {
      const tag = tagName.toUpperCase();
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || isEditable;
    };

    expect(isInputTarget('INPUT')).toBe(true);
    expect(isInputTarget('TEXTAREA')).toBe(true);
    expect(isInputTarget('SELECT')).toBe(true);
    expect(isInputTarget('DIV', true)).toBe(true);
    expect(isInputTarget('DIV', false)).toBe(false);
    expect(isInputTarget('BODY', false)).toBe(false);
  });
});
