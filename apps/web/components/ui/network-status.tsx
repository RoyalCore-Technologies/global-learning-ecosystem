'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { cn } from '../../lib/utils';
import { WifiOff, Wifi, X } from 'lucide-react';

export const OFFLINE_MESSAGE =
  'You are currently offline. Please reconnect to resume streaming and save progress.';

export const ONLINE_MESSAGE = 'Connection restored. You are back online.';

export interface NetworkStatusProps extends React.HTMLAttributes<HTMLDivElement> {
  autoDismissOnlineDelay?: number;
}

export function NetworkStatus({
  autoDismissOnlineDelay = 4000,
  className,
  ...props
}: NetworkStatusProps) {
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [hasInteracted, setHasInteracted] = useState<boolean>(false);
  const [isDismissed, setIsDismissed] = useState<boolean>(false);

  const handleOnline = useCallback(() => {
    setIsOnline(true);
    setHasInteracted(true);
    setIsDismissed(false);
  }, []);

  const handleOffline = useCallback(() => {
    setIsOnline(false);
    setHasInteracted(true);
    setIsDismissed(false);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setIsOnline(false);
      setHasInteracted(true);
    }

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [handleOnline, handleOffline]);

  useEffect(() => {
    if (isOnline && hasInteracted && !isDismissed) {
      const timer = setTimeout(() => {
        setIsDismissed(true);
      }, autoDismissOnlineDelay);
      return () => clearTimeout(timer);
    }
  }, [isOnline, hasInteracted, isDismissed, autoDismissOnlineDelay]);

  if (isOnline && (!hasInteracted || isDismissed)) {
    return null;
  }

  if (!isOnline && isDismissed) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed bottom-20 md:bottom-6 start-4 sm:start-6 z-50 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 border border-amber-300 text-amber-900 dark:bg-amber-950/90 dark:border-amber-500/40 dark:text-amber-300 text-[11px] font-semibold backdrop-blur shadow-lg select-none"
      >
        <WifiOff className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
        <span>Offline</span>
      </div>
    );
  }

  return (
    <div
      role={isOnline ? 'status' : 'alert'}
      aria-live={isOnline ? 'polite' : 'assertive'}
      className={cn(
        'fixed top-3 start-1/2 -translate-x-1/2 z-50 w-full max-w-md px-4 select-none animate-fade-in motion-reduce:animate-none',
        className
      )}
      {...props}
    >
      <div
        className={cn(
          'flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl border shadow-xl backdrop-blur-md text-xs font-medium',
          isOnline
            ? 'bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/95 dark:border-emerald-500/40 dark:text-emerald-200'
            : 'bg-amber-50 border-amber-300 text-amber-950 dark:bg-amber-950/95 dark:border-amber-500/40 dark:text-amber-200'
        )}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {isOnline ? (
            <Wifi className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
          ) : (
            <WifiOff className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
          )}
          <span className="leading-snug">
            {isOnline ? ONLINE_MESSAGE : OFFLINE_MESSAGE}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setIsDismissed(true)}
          aria-label="Dismiss network banner"
          className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 transition-colors focus:outline-none focus:ring-2 focus:ring-primary shrink-0"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
