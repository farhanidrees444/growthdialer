import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface StatTileProps {
  label: string;
  value: React.ReactNode;
  icon?: LucideIcon;
  /** Signed change vs. the comparison period, e.g. +12 or -3.5. */
  delta?: number | null;
  /** Suffix for the delta, e.g. "%" or " pts". */
  deltaSuffix?: string;
  /** Text after the delta, e.g. "vs yesterday". */
  hint?: React.ReactNode;
  /** When lower is better (e.g. spam score), invert the delta colouring. */
  invertDelta?: boolean;
  /** Optional sparkline/visual under the value. */
  footer?: React.ReactNode;
  href?: string;
  loading?: boolean;
  className?: string;
}

/** KPI tile: small label, large tabular value, optional delta. */
export function StatTile({
  label,
  value,
  icon: Icon,
  delta,
  deltaSuffix = '',
  hint,
  invertDelta = false,
  footer,
  href,
  loading = false,
  className,
}: StatTileProps) {
  const hasDelta = typeof delta === 'number' && Number.isFinite(delta) && delta !== 0;
  const positive = hasDelta && (invertDelta ? delta! < 0 : delta! > 0);
  const DeltaIcon = hasDelta && delta! > 0 ? ArrowUpRight : ArrowDownRight;

  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-[12.5px] font-medium text-gd-fg-muted">{label}</p>
        {Icon && <Icon className="h-4 w-4 shrink-0 text-gd-fg-subtle" aria-hidden />}
      </div>
      {loading ? (
        <div className="mt-2.5 h-7 w-20 rounded-gd-sm dash-skeleton" aria-hidden />
      ) : (
        <p className="mt-2 font-display text-[26px] font-semibold leading-none tracking-[-0.02em] tabular-nums text-gd-fg">
          {value}
        </p>
      )}
      {(hasDelta || hint) && !loading && (
        <p className="mt-2 flex items-center gap-1.5 text-[12px] text-gd-fg-subtle">
          {hasDelta && (
            <span
              className={cn(
                'inline-flex items-center gap-0.5 font-medium tabular-nums',
                positive ? 'text-gd-success' : 'text-gd-danger',
              )}
            >
              <DeltaIcon className="h-3 w-3" aria-hidden />
              {delta! > 0 ? '+' : ''}
              {delta}
              {deltaSuffix}
            </span>
          )}
          {hint && <span className="truncate">{hint}</span>}
        </p>
      )}
      {footer && <div className="mt-3">{footer}</div>}
    </>
  );

  const base = cn(
    'block rounded-gd-lg border border-gd-line bg-gd-panel p-4 shadow-gd-1',
    href && 'outline-none transition-colors hover:border-gd-line-strong focus-visible:shadow-[var(--gd-ring)]',
    className,
  );

  if (href) {
    return (
      <Link href={href} className={base}>
        {body}
      </Link>
    );
  }
  return <div className={base}>{body}</div>;
}
