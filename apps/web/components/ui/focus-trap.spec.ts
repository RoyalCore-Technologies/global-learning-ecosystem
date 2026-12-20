import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect, vi } from 'vitest';
import { getFocusableElements, handleModalKeyDown } from './focus-trap';

describe('Phase 10 Accessibility Focus Trap & Public Legal Links', () => {
  it('wraps Tab and Shift+Tab inside the topmost modal and closes only the topmost dialog on Escape', () => {
    const createMockButton = () =>
      ({
        focus: vi.fn(),
        hasAttribute: () => false,
        getAttribute: () => null,
      }) as unknown as HTMLElement;

    const btn1 = createMockButton();
    const btn2 = createMockButton();

    const outerDialog = {
      focus: vi.fn(),
      contains: () => false,
      querySelectorAll: () => [],
    } as unknown as HTMLElement;

    const innerDialog = {
      focus: vi.fn(),
      contains: (el: Node | null) => el === btn1 || el === btn2,
      querySelectorAll: () => [btn1, btn2],
    } as unknown as HTMLElement;

    const globalScope = globalThis as unknown as { document?: Document };
    const origDoc = globalScope.document;
    try {
      const mockDoc = {
        activeElement: btn2,
        querySelectorAll: () => [outerDialog, innerDialog],
      };
      globalScope.document = mockDoc as unknown as Document;

      expect(getFocusableElements(innerDialog)).toEqual([btn1, btn2]);

      const tabEvent = {
        key: 'Tab',
        shiftKey: false,
        preventDefault: vi.fn(),
      } as unknown as KeyboardEvent;
      handleModalKeyDown(tabEvent, innerDialog, vi.fn());
      expect(tabEvent.preventDefault).toHaveBeenCalled();
      expect(btn1.focus).toHaveBeenCalled();

      mockDoc.activeElement = btn1;
      const shiftTabEvent = {
        key: 'Tab',
        shiftKey: true,
        preventDefault: vi.fn(),
      } as unknown as KeyboardEvent;
      handleModalKeyDown(shiftTabEvent, innerDialog, vi.fn());
      expect(shiftTabEvent.preventDefault).toHaveBeenCalled();
      expect(btn2.focus).toHaveBeenCalled();

      const outerClose = vi.fn();
      const innerClose = vi.fn();
      const escEvent = {
        key: 'Escape',
        preventDefault: vi.fn(),
        stopPropagation: vi.fn(),
      } as unknown as KeyboardEvent;
      handleModalKeyDown(escEvent, outerDialog, outerClose);
      expect(outerClose).not.toHaveBeenCalled();

      handleModalKeyDown(escEvent, innerDialog, innerClose);
      expect(innerClose).toHaveBeenCalledTimes(1);
    } finally {
      globalScope.document = origDoc;
    }
  });

  it('includes /privacy and /terms links in homepage footer and public header', () => {
    const pageSrc = readFileSync(resolve(process.cwd(), 'app/page.tsx'), 'utf8');
    const headerSrc = readFileSync(resolve(process.cwd(), 'components/layout/public-header.tsx'), 'utf8');

    expect(pageSrc).toContain('href="/privacy"');
    expect(pageSrc).toContain('href="/terms"');
    expect(headerSrc).toContain('href="/privacy"');
    expect(headerSrc).toContain('href="/terms"');
  });
});
