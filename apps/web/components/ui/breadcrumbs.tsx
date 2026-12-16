import React, { useState } from 'react';
import Link from 'next/link';
import { cn } from '../../lib/utils';
import { ChevronRight, MoreHorizontal } from 'lucide-react';

export interface BreadcrumbItem {
  label: string;
  href?: string;
  icon?: React.ElementType;
}

export interface BreadcrumbsProps extends React.HTMLAttributes<HTMLElement> {
  items: BreadcrumbItem[];
  maxItems?: number;
  separator?: React.ReactNode;
}

export function Breadcrumbs({
  items,
  maxItems = 4,
  separator,
  className,
  ...props
}: BreadcrumbsProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  if (!items || items.length === 0) return null;

  const shouldCollapse = items.length > maxItems && !isExpanded;

  let displayedItems = items;
  if (shouldCollapse) {
    displayedItems = [
      items[0],
      { label: '...', href: undefined },
      ...items.slice(-2),
    ];
  }

  const defaultSeparator = (
    <ChevronRight className="w-3.5 h-3.5 text-muted-foreground shrink-0 rtl:rotate-180" aria-hidden="true" />
  );

  return (
    <nav
      aria-label="Breadcrumb"
      className={cn('flex items-center text-xs text-muted-foreground select-none overflow-x-auto py-1', className)}
      {...props}
    >
      <ol className="flex items-center gap-1.5 flex-nowrap min-w-0">
        {displayedItems.map((item, index) => {
          const isLast = index === displayedItems.length - 1;
          const isEllipsis = item.label === '...';
          const Icon = item.icon;

          if (isEllipsis) {
            return (
              <li key={`ellipsis-${index}`} className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsExpanded(true)}
                  aria-label="Show collapsed breadcrumbs"
                  className="p-1 rounded hover:bg-surface-subtle text-muted-foreground hover:text-foreground transition-colors focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <MoreHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                {separator || defaultSeparator}
              </li>
            );
          }

          return (
            <li key={`${item.label}-${index}`} className="flex items-center gap-1.5 min-w-0">
              {item.href && !isLast ? (
                <Link
                  href={item.href}
                  className="flex items-center gap-1 hover:text-foreground transition-colors truncate max-w-[140px] sm:max-w-[200px] focus:outline-none focus:underline"
                >
                  {Icon && <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                  <span className="truncate">{item.label}</span>
                </Link>
              ) : (
                <span
                  aria-current={isLast ? 'page' : undefined}
                  className={cn(
                    'flex items-center gap-1 truncate max-w-[160px] sm:max-w-[260px]',
                    isLast ? 'font-semibold text-foreground' : 'text-muted-foreground'
                  )}
                >
                  {Icon && <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                  <span className="truncate">{item.label}</span>
                </span>
              )}

              {!isLast && (separator || defaultSeparator)}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
