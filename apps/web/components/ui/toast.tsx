'use client';

import React, { createContext, useContext, useState, useCallback, useMemo } from 'react';
import { cn } from '../../lib/utils';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastOptions {
  title?: string;
  duration?: number;
  type?: ToastType;
}

export interface ToastItem {
  id: string;
  message: string;
  title?: string;
  type: ToastType;
  duration: number;
}

export interface ToastContextValue {
  toasts: ToastItem[];
  showToast: (message: string, options?: ToastOptions) => string;
  dismissToast: (id: string) => void;
  success: (message: string, options?: Omit<ToastOptions, 'type'>) => string;
  error: (message: string, options?: Omit<ToastOptions, 'type'>) => string;
  warning: (message: string, options?: Omit<ToastOptions, 'type'>) => string;
  info: (message: string, options?: Omit<ToastOptions, 'type'>) => string;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, options?: ToastOptions): string => {
      const type: ToastType = options?.type || 'info';
      const duration = options?.duration ?? (type === 'error' ? 6000 : 4000);
      const title = options?.title;

      // Duplicate suppression: if an identical message and type is already visible, suppress
      let isDuplicate = false;
      setToasts((prev) => {
        if (prev.some((t) => t.message === message && t.type === type)) {
          isDuplicate = true;
          return prev;
        }
        const id = `toast-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
        return [...prev, { id, message, title, type, duration }];
      });

      if (isDuplicate) {
        return '';
      }

      return message;
    },
    []
  );

  const success = useCallback(
    (message: string, options?: Omit<ToastOptions, 'type'>) =>
      showToast(message, { ...options, type: 'success' }),
    [showToast]
  );

  const error = useCallback(
    (message: string, options?: Omit<ToastOptions, 'type'>) =>
      showToast(message, { ...options, type: 'error' }),
    [showToast]
  );

  const warning = useCallback(
    (message: string, options?: Omit<ToastOptions, 'type'>) =>
      showToast(message, { ...options, type: 'warning' }),
    [showToast]
  );

  const info = useCallback(
    (message: string, options?: Omit<ToastOptions, 'type'>) =>
      showToast(message, { ...options, type: 'info' }),
    [showToast]
  );

  const contextValue = useMemo(
    () => ({
      toasts,
      showToast,
      dismissToast,
      success,
      error,
      warning,
      info,
    }),
    [toasts, showToast, dismissToast, success, error, warning, info]
  );

  return (
    <ToastContext.Provider value={contextValue}>
      {children}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) {
    // Provide safe no-op fallback so components won't crash if rendered outside provider in tests
    return {
      toasts: [],
      showToast: () => '',
      dismissToast: () => {},
      success: () => '',
      error: () => '',
      warning: () => '',
      info: () => '',
    };
  }
  return context;
}

function ToastContainer({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;

  return (
    <aside
      aria-label="Notifications"
      className="fixed bottom-20 md:bottom-6 end-4 sm:end-6 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none"
    >
      {toasts.map((toast) => (
        <ToastCard key={toast.id} toast={toast} onDismiss={() => onDismiss(toast.id)} />
      ))}
    </aside>
  );
}

function ToastCard({
  toast,
  onDismiss,
}: {
  toast: ToastItem;
  onDismiss: () => void;
}) {
  React.useEffect(() => {
    if (toast.duration <= 0) return;
    const timer = setTimeout(() => {
      onDismiss();
    }, toast.duration);
    return () => clearTimeout(timer);
  }, [toast.duration, onDismiss]);

  const typeConfig = {
    success: {
      icon: CheckCircle2,
      iconClass: 'text-emerald-400',
      borderClass: 'border-emerald-500/30',
      bgClass: 'bg-surface-card/95',
      badgeClass: 'text-emerald-300',
    },
    error: {
      icon: AlertCircle,
      iconClass: 'text-rose-400',
      borderClass: 'border-rose-500/30',
      bgClass: 'bg-surface-card/95',
      badgeClass: 'text-rose-300',
    },
    warning: {
      icon: AlertTriangle,
      iconClass: 'text-amber-400',
      borderClass: 'border-amber-500/30',
      bgClass: 'bg-surface-card/95',
      badgeClass: 'text-amber-300',
    },
    info: {
      icon: Info,
      iconClass: 'text-brand-indigo-400',
      borderClass: 'border-brand-indigo-500/30',
      bgClass: 'bg-surface-card/95',
      badgeClass: 'text-brand-indigo-300',
    },
  }[toast.type];

  const Icon = typeConfig.icon;
  const isAlert = toast.type === 'error';

  return (
    <div
      role={isAlert ? 'alert' : 'status'}
      aria-live={isAlert ? 'assertive' : 'polite'}
      className={cn(
        'pointer-events-auto flex items-start gap-3 p-3.5 rounded-2xl border shadow-xl backdrop-blur-md text-xs transition-all duration-300',
        typeConfig.bgClass,
        typeConfig.borderClass,
        'animate-in slide-in-from-bottom-2 fade-in motion-reduce:animate-none'
      )}
    >
      <Icon className={cn('w-4 h-4 mt-0.5 shrink-0', typeConfig.iconClass)} aria-hidden="true" />
      <div className="flex-1 min-w-0 pr-1">
        {toast.title && (
          <h4 className="font-semibold text-white tracking-tight leading-snug mb-0.5">
            {toast.title}
          </h4>
        )}
        <p className="text-slate-300 leading-relaxed break-words">{toast.message}</p>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-surface-elevated transition-colors focus:outline-none focus:ring-1 focus:ring-brand-indigo-400 shrink-0"
      >
        <X className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}
