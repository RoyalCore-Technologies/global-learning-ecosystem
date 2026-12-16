import React from 'react';
import { cn } from '../../lib/utils';
import { Avatar, type AvatarProps } from './avatar';

export interface AvatarStackItem {
  name: string;
  src?: string | null;
  id?: string;
  roleBadge?: string;
}

export interface AvatarStackProps extends React.HTMLAttributes<HTMLDivElement> {
  avatars: AvatarStackItem[];
  max?: number;
  size?: AvatarProps['size'];
  totalCount?: number;
  overflowLabel?: string;
}

export function AvatarStack({
  avatars,
  max = 4,
  size = 'sm',
  totalCount,
  overflowLabel,
  className,
  ...props
}: AvatarStackProps) {
  if (!avatars || avatars.length === 0) return null;

  const visibleAvatars = avatars.slice(0, max);
  const remainingCount =
    totalCount !== undefined
      ? Math.max(0, totalCount - visibleAvatars.length)
      : Math.max(0, avatars.length - max);

  const sizeClasses = {
    xs: 'w-6 h-6 text-[10px]',
    sm: 'w-8 h-8 text-xs',
    md: 'w-10 h-10 text-sm',
    lg: 'w-12 h-12 text-base',
    xl: 'w-16 h-16 text-xl',
  }[size || 'sm'];

  return (
    <div
      role="group"
      aria-label="Community members"
      className={cn('inline-flex items-center -space-x-2 rtl:space-x-reverse select-none', className)}
      {...props}
    >
      {visibleAvatars.map((item, index) => (
        <div
          key={item.id || `${item.name}-${index}`}
          className="relative rounded-full ring-2 ring-surface-base transition-transform hover:z-10 hover:scale-105 motion-reduce:hover:transform-none"
        >
          <Avatar
            name={item.name}
            src={item.src}
            size={size}
            roleBadge={item.roleBadge}
          />
        </div>
      ))}

      {remainingCount > 0 && (
        <div
          className={cn(
            'relative inline-flex items-center justify-center rounded-full border border-surface-border bg-surface-subtle font-semibold text-foreground-secondary ring-2 ring-surface-base shrink-0',
            sizeClasses
          )}
          title={overflowLabel || `+${remainingCount} more learners`}
          aria-label={overflowLabel || `+${remainingCount} more learners`}
        >
          +{remainingCount}
        </div>
      )}
    </div>
  );
}
