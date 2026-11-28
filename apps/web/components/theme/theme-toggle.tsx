'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useTheme, type Theme } from '@/lib/theme';
import { Sun, Moon, Laptop, Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Options
  const themeOptions: Array<{ id: Theme; label: string; icon: React.ReactNode }> = [
    { id: 'light', label: 'Light', icon: <Sun className="w-4 h-4 text-amber-400" /> },
    { id: 'dark', label: 'Dark', icon: <Moon className="w-4 h-4 text-brand-cyan-400" /> },
    { id: 'system', label: 'System', icon: <Laptop className="w-4 h-4 text-slate-400" /> },
  ];

  return (
    <div className={cn('relative inline-block text-left', className)} ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-label={`Toggle visual theme. Current theme is ${theme}`}
        aria-expanded={isOpen}
        aria-haspopup="true"
        className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/60 transition-colors focus:outline-none focus:ring-2 focus:ring-brand-indigo-500"
      >
        {resolvedTheme === 'dark' ? (
          <Moon className="w-4 h-4 text-brand-cyan-400" />
        ) : (
          <Sun className="w-4 h-4 text-amber-500" />
        )}
      </button>

      {isOpen && (
        <div
          role="menu"
          aria-orientation="vertical"
          className="absolute right-0 mt-2 w-36 origin-top-right rounded-xl bg-surface-card border border-surface-border shadow-xl shadow-black/40 z-50 py-1.5 focus:outline-none"
        >
          {themeOptions.map((opt) => (
            <button
              key={opt.id}
              role="menuitem"
              onClick={() => {
                setTheme(opt.id);
                setIsOpen(false);
              }}
              className={cn(
                'w-full flex items-center justify-between px-3 py-2 text-xs font-medium transition-colors text-left',
                theme === opt.id
                  ? 'bg-brand-indigo-500/10 text-brand-cyan-300'
                  : 'text-slate-300 hover:bg-surface-elevated hover:text-white'
              )}
            >
              <div className="flex items-center gap-2">
                {opt.icon}
                <span>{opt.label}</span>
              </div>
              {theme === opt.id && <Check className="w-3.5 h-3.5 text-brand-cyan-400" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}