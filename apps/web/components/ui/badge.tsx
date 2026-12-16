import React from 'react';
import { cn } from '@/lib/utils';
import { ROLE_THEMES } from '@platform/ui';
import { CheckCircle2, Sparkles } from 'lucide-react';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'default' | 'secondary' | 'outline' | 'success' | 'warning' | 'danger' | 'ai' | 'tier';
  roleType?: 'STUDENT' | 'BEGINNER' | 'EDUCATOR' | 'CREATOR' | 'RESEARCHER' | 'ADMIN' | 'FOUNDER';
  isVerified?: boolean;
}

export function Badge({
  className,
  variant = 'default',
  roleType,
  isVerified = false,
  children,
  ...props
}: BadgeProps) {
  if (roleType && ROLE_THEMES[roleType]) {
    const roleConfig = ROLE_THEMES[roleType];
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border tracking-wide uppercase',
          roleConfig.badgeClass,
          className
        )}
        {...props}
      >
        {roleConfig.label}
        {isVerified && <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />}
      </span>
    );
  }

  const baseStyles =
    'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium tracking-wide';

  const variants = {
    default:
      'bg-blue-50 text-blue-700 border border-blue-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-500/30',
    secondary:
      'bg-surface-subtle text-foreground-secondary border border-surface-border',
    outline:
      'border border-surface-border text-foreground-secondary bg-surface-card',
    success:
      'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-500/30',
    warning:
      'bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-500/30',
    danger:
      'bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-500/30',
    ai:
      'bg-violet-50 text-violet-700 border border-violet-200 dark:bg-gradient-to-r dark:from-brand-indigo-950/80 dark:to-brand-violet-950/80 dark:text-violet-300 dark:border-violet-500/30',
    tier:
      'bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:border-amber-500/30 font-semibold',
  };

  return (
    <span className={cn(baseStyles, variants[variant], className)} {...props}>
      {variant === 'ai' && <Sparkles className="w-3 h-3 text-violet-600 dark:text-violet-400 shrink-0" />}
      {children}
    </span>
  );
}

/**
 * Transparent, documented mastery level thresholds mapping
 * authoritative adaptive recommendation percentages to textual labels.
 */
export function getMasteryLevelLabel(masteryPercentage: number): {
  label: string;
  variant: 'success' | 'ai' | 'secondary' | 'warning';
} {
  const score = isNaN(masteryPercentage) ? 0 : Math.max(0, Math.min(100, Math.round(masteryPercentage)));
  if (score >= 85) {
    return { label: `Mastery: Advanced (${score}%)`, variant: 'success' };
  }
  if (score >= 65) {
    return { label: `Mastery: Proficient (${score}%)`, variant: 'ai' };
  }
  if (score >= 40) {
    return { label: `Mastery: Developing (${score}%)`, variant: 'secondary' };
  }
  return { label: `Mastery: Foundational (${score}%)`, variant: 'warning' };
}

export function MasteryBadge({
  masteryPercentage,
  conceptStatus,
  className,
  ...props
}: {
  masteryPercentage?: number;
  conceptStatus?: 'LEARNING' | 'REVIEWING' | 'MASTERED' | 'NEEDS_REVISION';
  className?: string;
} & React.HTMLAttributes<HTMLSpanElement>) {
  if (conceptStatus) {
    const statusMap = {
      MASTERED: { label: 'Concept Mastered', variant: 'success' as const },
      REVIEWING: { label: 'Review Due', variant: 'ai' as const },
      LEARNING: { label: 'Learning Concept', variant: 'secondary' as const },
      NEEDS_REVISION: { label: 'Needs Practice', variant: 'warning' as const },
    }[conceptStatus] || { label: conceptStatus, variant: 'secondary' as const };

    return (
      <Badge variant={statusMap.variant} className={className} {...props}>
        {statusMap.label}
      </Badge>
    );
  }

  const { label, variant } = getMasteryLevelLabel(masteryPercentage ?? 0);
  return (
    <Badge variant={variant} className={className} {...props}>
      {label}
    </Badge>
  );
}
