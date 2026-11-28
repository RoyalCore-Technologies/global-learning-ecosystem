import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('DEFECT-P4C-05: Language Switcher Dropdown Accessibility (ARIA & Keyboard Navigation)', () => {
  const topNavSource = fs.readFileSync(path.join(__dirname, 'top-navbar.tsx'), 'utf8');

  it('declares WAI-ARIA listbox and popup semantics on the trigger button', () => {
    expect(topNavSource).toContain('aria-haspopup="listbox"');
    expect(topNavSource).toContain('aria-expanded={langMenuOpen}');
    expect(topNavSource).toContain('aria-controls="language-dropdown-menu"');
    expect(topNavSource).toContain("aria-label={t('topNav.switchLanguage')}");
  });

  it('declares role="listbox" and matching id on the dropdown menu container', () => {
    expect(topNavSource).toContain('id="language-dropdown-menu"');
    expect(topNavSource).toContain('role="listbox"');
    expect(topNavSource).toContain("aria-label={t('topNav.switchLanguage')}");
  });

  it('declares role="option" and aria-selected on all language options', () => {
    expect(topNavSource).toContain('role="option"');
    expect(topNavSource).toContain('aria-selected={isSelected}');
    expect(topNavSource).toContain('tabIndex={focusedIndex === index ? 0 : -1}');
  });

  it('implements comprehensive keyboard navigation for ArrowDown, ArrowUp, Escape, Home, End, Tab, Enter, and Space', () => {
    expect(topNavSource).toContain("e.key === 'ArrowDown'");
    expect(topNavSource).toContain("e.key === 'ArrowUp'");
    expect(topNavSource).toContain("e.key === 'Escape'");
    expect(topNavSource).toContain("e.key === 'Home'");
    expect(topNavSource).toContain("e.key === 'End'");
    expect(topNavSource).toContain("e.key === 'Tab'");
    expect(topNavSource).toContain("e.key === 'Enter'");
    expect(topNavSource).toContain("e.key === ' '");
  });

  it('restores focus to the trigger button when the menu is closed via Escape or selection', () => {
    expect(topNavSource).toContain('triggerButtonRef.current?.focus()');
  });
});
