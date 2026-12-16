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
  const variantStyles =
    {
      default: 'bg-surface-card border-surface-border shadow-soft-card',
      elevated: 'bg-surface-elevated border-surface-border shadow-md',
      bordered: 'bg-surface-base border-surface-border',
    }[variant] || 'bg-surface-card border-surface-border shadow-soft-card';

  const interactiveStyles = interactive
    ? 'cursor-pointer hover:border-primary/40 hover:shadow-md hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface-base transition-all duration-200 motion-reduce:hover:transform-none motion-reduce:transition-none'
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
        'rounded-2xl border text-foreground transition-all',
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
      className={cn('flex flex-col space-y-1.5 p-5 sm:p-6 border-b border-surface-border/80', className)}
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
      className={cn('text-lg font-semibold leading-snug tracking-tight text-foreground', className)}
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
      className={cn('text-sm text-muted-foreground leading-relaxed', className)}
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
    <div className={cn('p-5 sm:p-6', className)} {...props}>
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
      className={cn('flex items-center p-5 sm:p-6 pt-4 border-t border-surface-border/80', className)}
      {...props}
    >
      {children}
    </div>
  );
}
