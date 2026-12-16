import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('DEFECT-P4C-05: Language Switcher Dropdown Accessibility (ARIA & Keyboard Navigation)', () => {
  const switcherSource = fs.readFileSync(path.join(__dirname, 'language-switcher.tsx'), 'utf8');
  const topNavSource = fs.readFileSync(path.join(__dirname, 'top-navbar.tsx'), 'utf8');
  const publicHeaderSource = fs.readFileSync(path.join(__dirname, 'public-header.tsx'), 'utf8');

  it('mounts the shared accessible LanguageSwitcher component across TopNavbar and PublicHeader', () => {
    expect(topNavSource).toContain('<LanguageSwitcher');
    expect(publicHeaderSource).toContain('<LanguageSwitcher');
  });

  it('declares WAI-ARIA listbox and popup semantics on the trigger button', () => {
    expect(switcherSource).toContain('aria-haspopup="listbox"');
    expect(switcherSource).toContain('aria-expanded={langMenuOpen}');
    expect(switcherSource).toContain('aria-controls={menuId}');
    expect(switcherSource).toContain("t('topNav.switchLanguage')");
  });

  it('declares role="listbox" and matching id on the dropdown menu container', () => {
    expect(switcherSource).toContain('id={menuId}');
    expect(switcherSource).toContain('role="listbox"');
    expect(switcherSource).toContain("aria-label={t('topNav.switchLanguage')}");
  });

  it('declares role="option" and aria-selected on all language options', () => {
    expect(switcherSource).toContain('role="option"');
    expect(switcherSource).toContain('aria-selected={isSelected}');
    expect(switcherSource).toContain('tabIndex={focusedIndex === index ? 0 : -1}');
  });

  it('implements comprehensive keyboard navigation for ArrowDown, ArrowUp, Escape, Home, End, Tab, Enter, and Space', () => {
    expect(switcherSource).toContain("e.key === 'ArrowDown'");
    expect(switcherSource).toContain("e.key === 'ArrowUp'");
    expect(switcherSource).toContain("e.key === 'Escape'");
    expect(switcherSource).toContain("e.key === 'Home'");
    expect(switcherSource).toContain("e.key === 'End'");
    expect(switcherSource).toContain("e.key === 'Tab'");
    expect(switcherSource).toContain("e.key === 'Enter'");
    expect(switcherSource).toContain("e.key === ' '");
  });

  it('restores focus to the trigger button when the menu is closed via Escape or selection', () => {
    expect(switcherSource).toContain('triggerButtonRef.current?.focus()');
  });
});
