'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { cn } from '../../lib/utils';
import { Keyboard, X } from 'lucide-react';
import { Dialog } from './dialog';

export interface ShortcutItem {
  key: string;
  description: string;
  category: 'Navigation' | 'Course Player' | 'System';
}

export interface KeyboardShortcutsContextValue {
  isGuideOpen: boolean;
  openGuide: () => void;
  closeGuide: () => void;
  shortcuts: ShortcutItem[];
  registerShortcut: (shortcut: ShortcutItem) => void;
}

const DEFAULT_SHORTCUTS: ShortcutItem[] = [
  { key: '?', description: 'Open Keyboard Shortcuts Guide', category: 'System' },
  { key: 'Esc', description: 'Close Dialog / Exit Focus Mode', category: 'System' },
  { key: 'Space', description: 'Play / Pause Video Lecture', category: 'Course Player' },
  { key: 'k', description: 'Toggle Play / Pause', category: 'Course Player' },
  { key: 'f', description: 'Toggle Course Focus Mode', category: 'Course Player' },
  { key: '←', description: 'Seek Backward 5 Seconds', category: 'Course Player' },
  { key: '→', description: 'Seek Forward 5 Seconds', category: 'Course Player' },
];

const KeyboardShortcutsContext = createContext<KeyboardShortcutsContextValue | null>(null);

export function KeyboardShortcutsProvider({ children }: { children: React.ReactNode }) {
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [shortcuts, setShortcuts] = useState<ShortcutItem[]>(DEFAULT_SHORTCUTS);

  const openGuide = useCallback(() => setIsGuideOpen(true), []);
  const closeGuide = useCallback(() => setIsGuideOpen(false), []);

  const registerShortcut = useCallback((item: ShortcutItem) => {
    setShortcuts((prev) => {
      if (prev.some((s) => s.key === item.key && s.category === item.category)) {
        return prev;
      }
      return [...prev, item];
    });
  }, []);

  // Global listener for '?' to open guide
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable ||
          target.closest('input, textarea, select'))
      ) {
        return;
      }

      if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setIsGuideOpen((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const contextValue = useMemo(
    () => ({
      isGuideOpen,
      openGuide,
      closeGuide,
      shortcuts,
      registerShortcut,
    }),
    [isGuideOpen, openGuide, closeGuide, shortcuts, registerShortcut]
  );

  return (
    <KeyboardShortcutsContext.Provider value={contextValue}>
      {children}
      <ShortcutsGuideDialog
        isOpen={isGuideOpen}
        onClose={closeGuide}
        shortcuts={shortcuts}
      />
    </KeyboardShortcutsContext.Provider>
  );
}

export function useKeyboardShortcuts(): KeyboardShortcutsContextValue {
  const context = useContext(KeyboardShortcutsContext);
  if (!context) {
    return {
      isGuideOpen: false,
      openGuide: () => {},
      closeGuide: () => {},
      shortcuts: DEFAULT_SHORTCUTS,
      registerShortcut: () => {},
    };
  }
  return context;
}

function ShortcutsGuideDialog({
  isOpen,
  onClose,
  shortcuts,
}: {
  isOpen: boolean;
  onClose: () => void;
  shortcuts: ShortcutItem[];
}) {
  const categories = ['Course Player', 'System', 'Navigation'] as const;

  return (
    <Dialog isOpen={isOpen} onClose={onClose} title="Keyboard Shortcuts">
      <div className="space-y-6 pt-2">
        <p className="text-xs text-slate-400">
          Use keyboard shortcuts to navigate lectures and interface controls efficiently.
        </p>

        {categories.map((category) => {
          const categoryShortcuts = shortcuts.filter((s) => s.category === category);
          if (categoryShortcuts.length === 0) return null;

          return (
            <div key={category} className="space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-brand-indigo-400">
                {category}
              </h4>
              <div className="rounded-xl border border-surface-border bg-surface-base/60 divide-y divide-surface-border/60">
                {categoryShortcuts.map((s) => (
                  <div
                    key={`${s.category}-${s.key}`}
                    className="flex items-center justify-between px-3.5 py-2 text-xs"
                  >
                    <span className="text-slate-300">{s.description}</span>
                    <kbd className="px-2 py-0.5 rounded bg-surface-elevated border border-surface-border font-mono text-[11px] font-semibold text-white shadow-sm">
                      {s.key}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          );
        })}

        <div className="pt-2 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-surface-elevated border border-surface-border text-xs font-semibold text-white hover:bg-surface-subtle transition-colors focus:outline-none focus:ring-1 focus:ring-brand-indigo-400"
          >
            Close Guide
          </button>
        </div>
      </div>
    </Dialog>
  );
}
