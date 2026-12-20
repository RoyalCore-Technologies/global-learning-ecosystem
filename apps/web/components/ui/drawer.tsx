'use client';

import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getFocusableElements, handleModalKeyDown } from './focus-trap';

export interface DrawerProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  side?: 'start' | 'end' | 'bottom';
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}

export function Drawer({
  isOpen,
  onClose,
  title,
  description,
  side = 'end',
  children,
  footer,
  className,
}: DrawerProps) {
  const titleId = useId();
  const descId = useId();
  const drawerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      handleModalKeyDown(e, drawerRef.current, onClose);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const previousFocus = document.activeElement as HTMLElement | null;
    const timer = setTimeout(() => {
      const container = drawerRef.current;
      if (!container) return;
      const focusable = getFocusableElements(container);
      (focusable[0] ?? container).focus();
    }, 10);

    return () => {
      clearTimeout(timer);
      document.body.style.overflow = prev;
      previousFocus?.focus?.();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const panelPosition = {
    start: 'inset-y-0 start-0 w-full max-w-sm border-e',
    end: 'inset-y-0 end-0 w-full max-w-sm border-s',
    bottom: 'inset-x-0 bottom-0 max-h-[85vh] rounded-t-2xl border-t',
  }[side];

  return (
    <div className="fixed inset-0 z-50 flex">
      <div
        className="fixed inset-0 bg-slate-900/40 dark:bg-slate-950/75 backdrop-blur-sm transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className={cn(
          'fixed z-10 flex flex-col bg-surface-card border-surface-border text-foreground shadow-2xl focus:outline-none',
          panelPosition,
          className
        )}
      >
        {(title || description) && (
          <div className="flex items-start justify-between gap-4 p-5 border-b border-surface-border">
            <div className="min-w-0">
              {title && (
                <h2 id={titleId} className="text-base font-bold text-foreground tracking-tight">
                  {title}
                </h2>
              )}
              {description && (
                <p id={descId} className="text-xs text-muted-foreground mt-1">
                  {description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close drawer"
              className="rounded-lg p-1.5 text-muted-foreground hover:text-foreground hover:bg-surface-subtle transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-5">{children}</div>

        {footer && (
          <div className="p-4 border-t border-surface-border bg-surface-elevated/60 flex items-center justify-end gap-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
