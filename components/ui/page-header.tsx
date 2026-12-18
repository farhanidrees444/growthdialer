'use client';

import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface PageHeaderProps {
  title: string;
  description?: string;
  icon?: LucideIcon;
  badge?: string;
  children?: React.ReactNode;
  className?: string;
}

/**
 * Page title row. One per page, directly inside the page container.
 * Actions (children) align right on desktop and wrap under the title on mobile.
 */
export function PageHeader({
  title,
  description,
  icon: Icon,
  badge,
  children,
  className,
}: PageHeaderProps) {
  return (
    <header className={cn('mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between', className)}>
      <div className="flex min-w-0 items-start gap-3">
        {Icon && (
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-gd-md border border-gd-line bg-gd-panel text-gd-fg-muted shadow-gd-1">
            <Icon className="h-4 w-4" aria-hidden />
          </span>
        )}
        <div className="min-w-0">
          <h1 className="flex flex-wrap items-center gap-2 font-display text-[22px] font-semibold leading-tight tracking-[-0.015em] text-gd-fg">
            {title}
            {badge && (
              <span className="inline-flex h-5 items-center rounded-full border border-gd-line bg-gd-raised px-2 font-sans text-[11px] font-medium tracking-normal text-gd-fg-muted">
                {badge}
              </span>
            )}
          </h1>
          {description && (
            <p className="mt-1 max-w-2xl text-[13.5px] leading-relaxed text-gd-fg-muted">{description}</p>
          )}
        </div>
      </div>
      {children && <div className="flex shrink-0 flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

interface PeriodToggleProps {
  value: number;
  onChange: (days: number) => void;
  periods: readonly { days: number; label: string }[];
  className?: string;
}

export function PeriodToggle({ value, onChange, periods, className }: PeriodToggleProps) {
  return (
    <div
      role="radiogroup"
      aria-label="Time period"
      className={cn('inline-flex gap-0.5 rounded-gd-md border border-gd-line bg-gd-sunken p-0.5', className)}
    >
      {periods.map((p) => {
        const active = value === p.days;
        return (
          <button
            key={p.days}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(p.days)}
            className={cn(
              'h-7 rounded-[6px] px-2.5 text-xs font-medium outline-none transition-colors focus-visible:shadow-[var(--gd-ring)]',
              active ? 'bg-gd-panel text-gd-fg shadow-gd-1' : 'text-gd-fg-subtle hover:text-gd-fg',
            )}
          >
            {p.label}
          </button>
        );
      })}
    </div>
  );
}
