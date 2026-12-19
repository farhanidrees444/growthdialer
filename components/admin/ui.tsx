import type { LucideIcon } from 'lucide-react';
import { Database, Info } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { cn } from '@/lib/utils';

/** Table header / cell classes shared by every admin table. */
export const th = 'px-4 py-2 text-left text-[11.5px] font-medium uppercase tracking-wide text-gd-fg-subtle whitespace-nowrap';
export const td = 'px-4 py-2.5 text-[13px] text-gd-fg-muted align-top';

/** Standard admin page frame: max width, header, spacing. */
export function AdminPage({
  title,
  description,
  icon,
  actions,
  children,
  wide = false,
}: {
  title: string;
  description?: string;
  icon?: LucideIcon;
  actions?: React.ReactNode;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <main className="px-4 pb-16 pt-5 lg:px-8">
      <div className={cn('mx-auto space-y-5', wide ? 'max-w-[1400px]' : 'max-w-6xl')}>
        <PageHeader title={title} description={description} icon={icon} className="mb-2">
          {actions}
        </PageHeader>
        {children}
      </div>
    </main>
  );
}

/** "Nothing here yet" with what is needed to fill it. */
export function EmptyState({
  icon: Icon = Info,
  title,
  children,
  action,
  className,
}: {
  icon?: LucideIcon;
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-start gap-2 rounded-gd-md border border-dashed border-gd-line-strong bg-gd-sunken/50 px-4 py-4',
        className,
      )}
    >
      <div className="flex items-center gap-2 text-[13px] font-medium text-gd-fg">
        <Icon className="h-4 w-4 text-gd-fg-subtle" aria-hidden />
        {title}
      </div>
      {children && <div className="text-[12.5px] leading-relaxed text-gd-fg-subtle">{children}</div>}
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}

/** Shown in place of data when an admin table cannot be read. */
export function TableNotice({ message, className }: { message: string; className?: string }) {
  return (
    <EmptyState icon={Database} title="Data not available yet" className={className}>
      {message}
    </EmptyState>
  );
}

/**
 * Inline sparkline. Values are drawn relative to the series max; null gaps
 * break the line. Purely decorative next to a real number, so aria-hidden
 * with a title for hover.
 */
export function Sparkline({
  values,
  label,
  className,
  height = 28,
}: {
  values: readonly (number | null)[];
  label?: string;
  className?: string;
  height?: number;
}) {
  const w = 120;
  const h = height;
  const nums = values.filter((v): v is number => v != null && Number.isFinite(v));
  if (values.length < 2 || nums.length === 0) return null;
  const max = Math.max(...nums, 0);
  const min = Math.min(...nums, 0);
  const span = max - min || 1;
  const step = w / (values.length - 1);
  const segments: string[] = [];
  let current = '';
  values.forEach((v, i) => {
    if (v == null || !Number.isFinite(v)) {
      if (current) segments.push(current);
      current = '';
      return;
    }
    const x = (i * step).toFixed(1);
    const y = (h - 2 - ((v - min) / span) * (h - 4)).toFixed(1);
    current += `${current ? 'L' : 'M'}${x} ${y} `;
  });
  if (current) segments.push(current);
  const lastIdx = values.length - 1;
  const last = values[lastIdx];
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      className={cn('h-7 w-full overflow-visible text-gd-accent', className)}
      aria-hidden
    >
      {label && <title>{label}</title>}
      {segments.map((d, i) => (
        <path key={i} d={d} fill="none" stroke="currentColor" strokeWidth={1.5} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
      ))}
      {last != null && Number.isFinite(last) && (
        <circle cx={lastIdx * step} cy={h - 2 - ((last - min) / span) * (h - 4)} r={2.2} fill="currentColor" />
      )}
    </svg>
  );
}

/** Daily bar chart (e.g. signups per day). Each bar has a hover title with date and value. */
export function DayBars({
  values,
  labels,
  unit,
  className,
}: {
  values: readonly number[];
  labels: readonly string[];
  unit: string;
  className?: string;
}) {
  const max = Math.max(1, ...values);
  const total = values.reduce((a, b) => a + b, 0);
  return (
    <div className={cn('space-y-2', className)}>
      <div className="flex h-28 items-end gap-[3px]" role="img" aria-label={`${total} ${unit} over ${values.length} days`}>
        {values.map((v, i) => (
          <div key={labels[i] ?? i} className="group relative flex h-full min-w-0 flex-1 items-end">
            <div
              className={cn(
                'w-full rounded-t-[3px] transition-colors',
                v > 0 ? 'bg-gd-accent/70 group-hover:bg-gd-accent' : 'bg-gd-line',
              )}
              style={{ height: v > 0 ? `${Math.max(4, (v / max) * 100)}%` : '2px' }}
            />
            <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-gd-sm border border-gd-line bg-gd-overlay px-1.5 py-0.5 text-[11px] text-gd-fg shadow-gd-2 group-hover:block">
              {labels[i]}: {v} {unit}
            </span>
          </div>
        ))}
      </div>
      <div className="flex justify-between text-[11px] tabular-nums text-gd-fg-subtle">
        <span>{labels[0]}</span>
        <span>{labels[labels.length - 1]}</span>
      </div>
    </div>
  );
}

/** Horizontal share bars for a ranked list (sources, statuses). */
export function ShareList({ rows, unit }: { rows: { label: string; count: number }[]; unit: string }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <ul className="space-y-2">
      {rows.map((r) => (
        <li key={r.label} className="space-y-1">
          <div className="flex items-center justify-between gap-3 text-[12.5px]">
            <span className="truncate text-gd-fg">{r.label}</span>
            <span className="shrink-0 tabular-nums text-gd-fg-muted">
              {r.count} {unit}
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-gd-sunken" aria-hidden>
            <div className="h-full rounded-full bg-gd-accent/80" style={{ width: `${(r.count / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
