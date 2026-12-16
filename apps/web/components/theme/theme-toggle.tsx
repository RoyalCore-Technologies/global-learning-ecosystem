'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useTheme, type Theme } from '@/lib/theme';
import { Sun, Moon, Laptop, Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export function ThemeToggle({
  className,
  showLabel = false,
}: {
  className?: string;
  showLabel?: boolean;
}) {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const themeOptions: Array<{ id: Theme; label: string; icon: React.ReactNode }> = [
    { id: 'light', label: 'Light', icon: <Sun className="w-4 h-4 text-amber-500" /> },
    { id: 'dark', label: 'Dark', icon: <Moon className="w-4 h-4 text-brand-500 dark:text-brand-cyan-400" /> },
    { id: 'system', label: 'System', icon: <Laptop className="w-4 h-4 text-muted-foreground" /> },
  ];

  return (
    <div className={cn('relative inline-block text-start', className)} ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-label={`Toggle visual theme. Current theme is ${theme}`}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        className={cn(
          'inline-flex items-center gap-1.5 rounded-xl border border-surface-border bg-surface-card px-2.5 py-1.5 text-xs font-medium text-foreground-secondary hover:bg-surface-subtle hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
          !showLabel && 'h-9 w-9 justify-center p-0'
        )}
      >
        {resolvedTheme === 'dark' ? (
          <Moon className="w-4 h-4 text-brand-cyan-400" aria-hidden="true" />
        ) : (
          <Sun className="w-4 h-4 text-amber-500" aria-hidden="true" />
        )}
        {showLabel && <span className="capitalize">{theme}</span>}
      </button>

      {isOpen && (
        <div
          role="menu"
          aria-orientation="vertical"
          onKeyDown={(e) => {
            if (e.key === 'Escape') setIsOpen(false);
          }}
          className="absolute end-0 mt-2 w-36 rounded-xl bg-surface-card border border-surface-border shadow-xl z-50 py-1.5 focus:outline-none"
        >
          {themeOptions.map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="menuitem"
              onClick={() => {
                setTheme(opt.id);
                setIsOpen(false);
              }}
              className={cn(
                'w-full flex items-center justify-between px-3 py-2 text-xs font-medium transition-colors text-start',
                theme === opt.id
                  ? 'bg-primary/10 text-primary font-semibold'
                  : 'text-foreground-secondary hover:bg-surface-subtle hover:text-foreground'
              )}
            >
              <div className="flex items-center gap-2">
                {opt.icon}
                <span>{opt.label}</span>
              </div>
              {theme === opt.id && <Check className="w-3.5 h-3.5 text-primary" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
