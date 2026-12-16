import React from 'react';
import { cn } from '@/lib/utils';
import { AlertCircle, FolderSearch, RefreshCw } from 'lucide-react';
import { Button } from './button';

export function LoadingSpinner({
  size = 'md',
  className,
}: {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const sizeClasses = {
    sm: 'w-4 h-4',
    md: 'w-6 h-6',
    lg: 'w-10 h-10',
  }[size];

  return (
    <div
      role="status"
      aria-label="Loading"
      className={cn('inline-flex items-center justify-center animate-spin text-primary', sizeClasses, className)}
    >
      <svg viewBox="0 0 24 24" fill="none" className="w-full h-full">
        <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" className="opacity-20" />
        <path
          d="M12 2a10 10 0 0 1 10 10"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          className="opacity-90"
        />
      </svg>
    </div>
  );
}

export interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  shimmer?: boolean;
}

export function Skeleton({
  className,
  shimmer = true,
  ...props
}: SkeletonProps) {
  return (
    <div
      role="status"
      aria-label="Loading..."
      className={cn(
        'relative overflow-hidden rounded-xl bg-surface-subtle',
        shimmer
          ? 'before:absolute before:inset-0 before:-translate-x-full before:animate-shimmer before:bg-gradient-to-r before:from-transparent before:via-white/40 dark:before:via-white/10 before:to-transparent motion-reduce:before:hidden motion-reduce:animate-none'
          : 'animate-pulse motion-reduce:animate-none',
        className
      )}
      {...props}
    />
  );
}

export function EmptyState({
  icon: Icon = FolderSearch,
  title,
  description,
  actionLabel,
  onAction,
  className,
}: {
  icon?: React.ElementType;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center p-8 sm:p-12 text-center rounded-2xl border border-dashed border-surface-border bg-surface-card',
        className
      )}
    >
      <div className="flex items-center justify-center w-14 h-14 rounded-2xl bg-surface-subtle text-primary mb-4 border border-surface-border">
        <Icon className="w-7 h-7" />
      </div>
      <h3 className="text-base font-semibold text-foreground tracking-tight">{title}</h3>
      <p className="mt-1 text-xs text-muted-foreground max-w-sm leading-relaxed">{description}</p>
      {actionLabel && onAction && (
        <div className="mt-6">
          <Button size="sm" onClick={onAction}>
            {actionLabel}
          </Button>
        </div>
      )}
    </div>
  );
}

export function ErrorState({
  title = 'Something went wrong',
  message = 'An unexpected error occurred while fetching knowledge data.',
  onRetry,
  retryLabel = 'Retry Request',
  className,
}: {
  title?: string;
  message?: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center p-8 text-center rounded-2xl border border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-500/20 dark:bg-rose-950/20 dark:text-rose-200',
        className
      )}
    >
      <div className="flex items-center justify-center w-12 h-12 rounded-full bg-rose-100 text-rose-600 dark:bg-rose-900/40 dark:text-rose-400 mb-3 border border-rose-200 dark:border-rose-500/30">
        <AlertCircle className="w-6 h-6" />
      </div>
      <h3 className="text-base font-semibold text-rose-900 dark:text-rose-100">{title}</h3>
      <p className="mt-1 text-xs text-rose-700 dark:text-rose-300/80 max-w-sm">{message}</p>
      {onRetry && (
        <div className="mt-5">
          <Button
            size="sm"
            variant="outline"
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            onClick={onRetry}
            className="border-rose-300 text-rose-800 hover:bg-rose-100 dark:border-rose-500/40 dark:hover:bg-rose-950/50 dark:text-rose-200"
          >
            {retryLabel}
          </Button>
        </div>
      )}
    </div>
  );
}
