import React from 'react';
import { cn } from '../../lib/utils';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'elevated' | 'bordered';
  interactive?: boolean;
}

export function Card({
  className,
  variant = 'default',
  interactive = false,
  children,
  tabIndex,
  onKeyDown,
  ...props
}: CardProps) {
  const variantStyles = {
    default: 'bg-surface-card/70 border-surface-border',
    elevated: 'bg-surface-elevated/70 border-surface-border/80 shadow-md',
    bordered: 'bg-transparent border-surface-border',
  }[variant] || 'bg-surface-card/70 border-surface-border';

  const interactiveStyles = interactive
    ? 'cursor-pointer hover:border-brand-indigo-500/50 hover:shadow-lg hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-indigo-400 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-base transition-all duration-200 motion-reduce:hover:transform-none motion-reduce:transition-none'
    : '';

  const isButton = interactive && !!props.onClick;
  const computedRole = props.role ?? (isButton ? 'button' : undefined);
  const computedTabIndex = interactive ? (tabIndex ?? 0) : tabIndex;

  const handleKeyDown = interactive
    ? (e: React.KeyboardEvent<HTMLDivElement>) => {
        if ((e.key === 'Enter' || e.key === ' ') && props.onClick) {
          e.preventDefault();
          props.onClick(e as unknown as React.MouseEvent<HTMLDivElement>);
        }
        if (onKeyDown) {
          onKeyDown(e);
        }
      }
    : onKeyDown;

  return (
    <div
      role={computedRole}
      tabIndex={computedTabIndex}
      onKeyDown={handleKeyDown}
      className={cn(
        'rounded-2xl border backdrop-blur-md text-slate-100 shadow-sm transition-all',
        variantStyles,
        interactiveStyles,
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('flex flex-col space-y-1.5 p-6 border-b border-surface-border/60', className)}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardTitle({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      className={cn('text-lg font-semibold leading-none tracking-tight text-white', className)}
      {...props}
    >
      {children}
    </h3>
  );
}

export function CardDescription({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      className={cn('text-sm text-slate-400 leading-relaxed', className)}
      {...props}
    >
      {children}
    </p>
  );
}

export function CardContent({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('p-6', className)} {...props}>
      {children}
    </div>
  );
}

export function CardFooter({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('flex items-center p-6 pt-0 border-t border-surface-border/60 mt-4', className)}
      {...props}
    >
      {children}
    </div>
  );
}
