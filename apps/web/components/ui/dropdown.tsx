'use client';

import React, { useState, useRef, useEffect, useId } from 'react';
import { cn } from '@/lib/utils';

export interface DropdownMenuItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  description?: string;
  danger?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

export interface DropdownMenuProps {
  trigger: React.ReactNode;
  items: DropdownMenuItem[];
  align?: 'start' | 'end';
  ariaLabel?: string;
  className?: string;
  menuClassName?: string;
}

export function DropdownMenu({
  trigger,
  items,
  align = 'end',
  ariaLabel = 'Options menu',
  className,
  menuClassName,
}: DropdownMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const menuId = useId();

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (isOpen && itemRefs.current[focusedIndex]) {
      itemRefs.current[focusedIndex]?.focus();
    }
  }, [isOpen, focusedIndex]);

  const enabledIndices = items
    .map((item, idx) => (!item.disabled ? idx : -1))
    .filter((idx) => idx !== -1);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      setIsOpen(false);
    } else if (e.key === 'ArrowDown' && enabledIndices.length > 0) {
      e.preventDefault();
      const pos = enabledIndices.indexOf(focusedIndex);
      setFocusedIndex(enabledIndices[(pos + 1) % enabledIndices.length]);
    } else if (e.key === 'ArrowUp' && enabledIndices.length > 0) {
      e.preventDefault();
      const pos = enabledIndices.indexOf(focusedIndex);
      setFocusedIndex(enabledIndices[(pos - 1 + enabledIndices.length) % enabledIndices.length]);
    } else if (e.key === 'Home' && enabledIndices.length > 0) {
      e.preventDefault();
      setFocusedIndex(enabledIndices[0]);
    } else if (e.key === 'End' && enabledIndices.length > 0) {
      e.preventDefault();
      setFocusedIndex(enabledIndices[enabledIndices.length - 1]);
    } else if (e.key === 'Tab') {
      setIsOpen(false);
    }
  };

  return (
    <div ref={containerRef} className={cn('relative inline-block', className)}>
      <div
        onClick={() => {
          setIsOpen((prev) => !prev);
          if (!isOpen && enabledIndices.length > 0) {
            setFocusedIndex(enabledIndices[0]);
          }
        }}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={isOpen ? menuId : undefined}
      >
        {trigger}
      </div>

      {isOpen && (
        <div
          id={menuId}
          role="menu"
          aria-label={ariaLabel}
          onKeyDown={handleKeyDown}
          className={cn(
            'absolute z-50 mt-2 min-w-[200px] rounded-xl border border-surface-border bg-surface-card p-1.5 shadow-xl text-start animate-fade-in',
            align === 'end' ? 'end-0' : 'start-0',
            menuClassName
          )}
        >
          {items.map((item, idx) => (
            <button
              key={item.id}
              ref={(el) => {
                itemRefs.current[idx] = el;
              }}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              tabIndex={focusedIndex === idx ? 0 : -1}
              onClick={() => {
                if (item.disabled) return;
                item.onSelect();
                setIsOpen(false);
              }}
              className={cn(
                'w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors text-start',
                'focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                item.disabled && 'opacity-50 cursor-not-allowed',
                item.danger
                  ? 'text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                  : 'text-foreground hover:bg-surface-subtle'
              )}
            >
              {item.icon && <span className="shrink-0 text-muted-foreground">{item.icon}</span>}
              <div className="min-w-0 flex-1">
                <div className="truncate">{item.label}</div>
                {item.description && (
                  <div className="text-[10px] text-muted-foreground truncate">{item.description}</div>
                )}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
