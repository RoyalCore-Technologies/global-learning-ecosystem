import React from 'react';
import { cn } from '../../lib/utils';

export interface CircularProgressProps extends React.HTMLAttributes<HTMLDivElement> {
  value: number;
  max?: number;
  size?: 'sm' | 'md' | 'lg' | 'xl' | number;
  strokeWidth?: number;
  colorScheme?: 'indigo' | 'emerald' | 'cyan' | 'amber' | 'violet';
  showLabel?: boolean;
  label?: string;
  labelClassName?: string;
}

export function CircularProgress({
  value,
  max = 100,
  size = 'md',
  strokeWidth: customStrokeWidth,
  colorScheme = 'indigo',
  showLabel = false,
  label,
  labelClassName,
  className,
  ...props
}: CircularProgressProps) {
  // Safe number clamping: handles NaN, null, negative, overflow
  const numericValue = typeof value === 'number' && !isNaN(value) ? value : 0;
  const safeMax = typeof max === 'number' && !isNaN(max) && max > 0 ? max : 100;
  const percentage = Math.min(Math.max(Math.round((numericValue / safeMax) * 100), 0), 100);

  const dimension = typeof size === 'number'
    ? size
    : { sm: 32, md: 48, lg: 64, xl: 96 }[size] || 48;

  const strokeWidth = customStrokeWidth ?? Math.max(Math.round(dimension / 10), 3);
  const radius = (dimension - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (percentage / 100) * circumference;

  const strokeColors = {
    indigo: 'text-brand-indigo-500',
    emerald: 'text-emerald-500',
    cyan: 'text-brand-cyan-400',
    amber: 'text-amber-400',
    violet: 'text-brand-violet-500',
  }[colorScheme];

  return (
    <div
      role="progressbar"
      aria-valuenow={percentage}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label || `Progress: ${percentage}%`}
      className={cn('relative inline-flex items-center justify-center select-none', className)}
      style={{ width: dimension, height: dimension }}
      {...props}
    >
      <svg
        width={dimension}
        height={dimension}
        viewBox={`0 0 ${dimension} ${dimension}`}
        className="rotate-[-90deg] overflow-visible"
        aria-hidden="true"
      >
        {/* Background track */}
        <circle
          cx={dimension / 2}
          cy={dimension / 2}
          r={radius}
          strokeWidth={strokeWidth}
          className="stroke-surface-border text-surface-subtle"
          fill="none"
        />
        {/* Active progress indicator */}
        <circle
          cx={dimension / 2}
          cy={dimension / 2}
          r={radius}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          className={cn(
            'fill-none transition-[stroke-dashoffset] duration-500 ease-out motion-reduce:transition-none stroke-current',
            strokeColors
          )}
        />
      </svg>

      {showLabel && (
        <span
          className={cn(
            'absolute inset-0 flex items-center justify-center font-bold tracking-tight text-white',
            dimension <= 36 ? 'text-[9px]' : dimension <= 52 ? 'text-xs' : 'text-sm',
            labelClassName
          )}
          aria-hidden="true"
        >
          {percentage}%
        </span>
      )}
    </div>
  );
}
