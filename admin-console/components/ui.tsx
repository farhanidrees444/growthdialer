/**
 * Server-safe presentational primitives for the console (no hooks).
 */
import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type Tone = 'ok' | 'warn' | 'bad' | 'info' | 'accent' | 'neutral';

export const TONE_TEXT: Record<Tone, string> = {
  ok: 'text-ok',
  warn: 'text-warn',
  bad: 'text-bad',
  info: 'text-info',
  accent: 'text-accent-text',
  neutral: 'text-muted',
};

export const TONE_DOT: Record<Tone, string> = {
  ok: 'bg-ok',
  warn: 'bg-warn',
  bad: 'bg-bad',
  info: 'bg-info',
  accent: 'bg-accent',
  neutral: 'bg-subtle',
};

const TONE_BADGE: Record<Tone, string> = {
  ok: 'border-ok/25 bg-ok-soft text-ok',
  warn: 'border-warn/25 bg-warn-soft text-warn',
  bad: 'border-bad/25 bg-bad-soft text-bad',
  info: 'border-info/25 bg-info-soft text-info',
  accent: 'border-accent-line bg-accent-soft text-accent-text',
  neutral: 'border-line bg-raised text-muted',
};

/** Map the older 5-name tones (success/danger/…) onto console tones. */
export function toneOf(t: string | null | undefined): Tone {
  switch (t) {
    case 'success':
    case 'ok':
      return 'ok';
    case 'warn':
      return 'warn';
    case 'danger':
    case 'bad':
      return 'bad';
    case 'info':
      return 'info';
    case 'accent':
      return 'accent';
    default:
      return 'neutral';
  }
}

export function Dot({ tone, className }: { tone: Tone; className?: string }) {
  return <span aria-hidden className={cn('inline-block h-1.5 w-1.5 shrink-0 rounded-full', TONE_DOT[tone], className)} />;
}

export function Badge({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex h-5 items-center gap-1 whitespace-nowrap rounded-full border px-2 text-[11px] font-medium leading-none',
        TONE_BADGE[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  eyebrow?: string;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3 pb-3">
      <div className="min-w-0">
        {eyebrow && <p className="mb-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-subtle">{eyebrow}</p>}
        <h1 className="text-[20px] font-semibold leading-tight tracking-[-0.015em] text-fg">{title}</h1>
        {description && <p className="mt-0.5 max-w-3xl text-[12.5px] text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Panel({
  title,
  description,
  actions,
  children,
  className,
  bodyClassName,
  id,
}: {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  id?: string;
}) {
  return (
    <section id={id} className={cn('scroll-mt-24 rounded-lg border border-line bg-panel shadow-panel', className)}>
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-2.5">
          <div className="min-w-0">
            {title && <h2 className="text-[13px] font-semibold text-fg">{title}</h2>}
            {description && <p className="mt-0.5 text-[11.5px] text-subtle">{description}</p>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={cn('p-4', bodyClassName)}>{children}</div>
    </section>
  );
}

export function Stat({
  label,
  value,
  hint,
  tone,
  href,
  spark,
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: Tone;
  href?: string;
  spark?: (number | null)[] | null;
  className?: string;
}) {
  const body = (
    <>
      <div className="flex items-center gap-1.5">
        {tone && <Dot tone={tone} />}
        <p className="truncate text-[11px] font-medium uppercase tracking-[0.04em] text-subtle">{label}</p>
      </div>
      <div className="mt-1.5 flex items-end justify-between gap-3">
        <p className="text-[20px] font-semibold leading-none tracking-[-0.015em] text-fg tnum">{value}</p>
        {spark && spark.some((v) => v != null && v > 0) && <Sparkline values={spark} className="h-7 w-20 shrink-0" />}
      </div>
      {hint && <p className="mt-1.5 truncate text-[11.5px] text-subtle">{hint}</p>}
    </>
  );
  const cls = cn('block min-w-0 rounded-lg border border-line bg-panel px-3.5 py-3 shadow-panel', className);
  return href ? (
    <Link href={href} className={cn(cls, 'transition-colors hover:border-accent-line')}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** Tiny line chart; nulls break the line. Decorative (values are always shown in text too). */
export function Sparkline({
  values,
  className,
  stroke = 'var(--color-accent-text)',
}: {
  values: readonly (number | null)[];
  className?: string;
  stroke?: string;
}) {
  const w = 100;
  const h = 28;
  const nums = values.filter((v): v is number => v != null && Number.isFinite(v));
  const max = Math.max(1, ...nums);
  const min = Math.min(0, ...nums);
  const step = values.length > 1 ? w / (values.length - 1) : w;
  let d = '';
  let pen = false;
  values.forEach((v, i) => {
    if (v == null || !Number.isFinite(v)) {
      pen = false;
      return;
    }
    const x = i * step;
    const y = h - 2 - ((v - min) / (max - min || 1)) * (h - 4);
    d += `${pen ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)} `;
    pen = true;
  });
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className={className} aria-hidden>
      <path d={d} fill="none" stroke={stroke} strokeWidth={1.6} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

/** Daily bars with an accessible summary. */
export function BarSeries({
  values,
  labels,
  className,
  tone = 'accent',
  label,
}: {
  values: readonly number[];
  labels?: readonly string[];
  className?: string;
  tone?: Tone;
  label: string;
}) {
  const max = Math.max(1, ...values);
  const total = values.reduce((a, b) => a + b, 0);
  return (
    <figure className={className}>
      <div className="flex h-24 items-end gap-[3px]" role="img" aria-label={`${label}: ${total} in ${values.length} days`}>
        {values.map((v, i) => (
          <div
            key={i}
            title={`${labels?.[i] ?? ''} ${v}`}
            className={cn('min-w-0 flex-1 rounded-t-[2px] transition-opacity hover:opacity-80', v > 0 ? TONE_DOT[tone] : 'bg-line')}
            style={{ height: `${v > 0 ? Math.max(4, (v / max) * 100) : 3}%`, opacity: v > 0 ? 0.85 : 1 }}
          />
        ))}
      </div>
      {labels && labels.length > 0 && (
        <figcaption className="mt-1.5 flex justify-between font-mono text-[10px] text-subtle">
          <span>{labels[0]?.slice(5)}</span>
          <span>{labels[labels.length - 1]?.slice(5)}</span>
        </figcaption>
      )}
    </figure>
  );
}

/** Horizontal meter with limit/goal ticks (0–max %). */
export function Meter({
  value,
  max,
  marks = [],
  tone = 'accent',
  label,
}: {
  value: number | null;
  max: number;
  marks?: { at: number; label: string }[];
  tone?: Tone;
  label: string;
}) {
  const pct = value == null ? 0 : Math.min(100, (value / max) * 100);
  return (
    <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value ?? undefined}>
      <div className="relative h-2 rounded-full bg-raised">
        <div className={cn('absolute inset-y-0 left-0 rounded-full', TONE_DOT[tone])} style={{ width: `${pct}%` }} />
        {marks.map((m) => (
          <div key={m.label} className="absolute -top-1 h-4 w-px bg-line-strong" style={{ left: `${Math.min(100, (m.at / max) * 100)}%` }} />
        ))}
      </div>
      {marks.length > 0 && (
        <div className="relative mt-1 h-4 font-mono text-[10px] text-subtle">
          {marks.map((m) => (
            <span key={m.label} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${Math.min(100, (m.at / max) * 100)}%` }}>
              {m.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export function Empty({ title, children, icon }: { title: string; children?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1.5 rounded-md border border-dashed border-line px-6 py-10 text-center">
      {icon && <div className="mb-1 text-subtle">{icon}</div>}
      <p className="text-[13px] font-medium text-fg">{title}</p>
      {children && <div className="max-w-md text-[12.5px] text-subtle">{children}</div>}
    </div>
  );
}

export function Notice({ tone = 'warn', children }: { tone?: Tone; children: ReactNode }) {
  return (
    <div className={cn('flex items-start gap-2 rounded-md border px-3 py-2 text-[12.5px]', TONE_BADGE[tone])}>
      <Dot tone={tone} className="mt-1.5" />
      <div className="min-w-0 text-fg/90">{children}</div>
    </div>
  );
}

/** Dense data tables: sticky header, zebra rows, tabular numbers. */
export const th =
  'sticky top-0 z-[1] border-b border-line bg-thead px-3 py-1.5 text-left text-[11px] font-semibold uppercase tracking-[0.05em] text-subtle whitespace-nowrap';
export const td = 'border-b border-line px-3 py-1.5 text-[12.5px] leading-5 text-fg align-top tnum';
export const tr = 'even:bg-zebra hover:bg-accent-soft transition-colors';

export function Table({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('-mx-4 -my-4 max-h-[72vh] overflow-auto rounded-b-lg', className)}>
      <table className="w-full min-w-[560px] border-separate border-spacing-0">{children}</table>
    </div>
  );
}

export const btn = {
  base: 'inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3 text-[12.5px] font-medium outline-none transition-colors disabled:pointer-events-none disabled:opacity-50',
  primary: 'bg-accent text-white hover:bg-accent-hover shadow-sm',
  secondary: 'border border-line-strong bg-panel text-fg shadow-sm hover:bg-raised',
  ghost: 'text-muted hover:bg-hover hover:text-fg',
  danger: 'border border-bad/30 bg-bad-soft text-bad hover:border-bad/50',
  sm: 'h-7 px-2.5 text-[12px]',
};

export function ButtonLink({
  href,
  children,
  variant = 'secondary',
  external,
  className,
}: {
  href: string;
  children: ReactNode;
  variant?: 'primary' | 'secondary' | 'ghost';
  external?: boolean;
  className?: string;
}) {
  const cls = cn(btn.base, btn[variant], className);
  if (external) {
    return (
      <a href={href} target="_blank" rel="noreferrer noopener" className={cls}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={cls}>
      {children}
    </Link>
  );
}

export const inputCls =
  'h-9 w-full rounded-md border border-line-strong bg-sunken px-3 text-[13px] text-fg placeholder:text-subtle outline-none transition-colors focus:border-accent-line focus:shadow-[0_0_0_3px_rgb(37_99_235/0.15)]';
export const labelCls = 'block text-[12px] font-medium text-muted';

/** Labelled share bars (count + % of total). */
export function ShareList({ rows, unit }: { rows: { label: string; count: number }[]; unit: string }) {
  const total = rows.reduce((a, r) => a + r.count, 0) || 1;
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <ul className="space-y-2" aria-label={`Share of ${unit}`}>
      {rows.map((r) => (
        <li key={r.label}>
          <div className="flex items-baseline justify-between gap-3 text-[12.5px]">
            <span className="truncate text-fg">{r.label}</span>
            <span className="shrink-0 font-mono text-[11.5px] text-muted tnum">
              {r.count} <span className="text-subtle">{Math.round((r.count / total) * 100)}%</span>
            </span>
          </div>
          <div className="mt-1 h-1.5 rounded-full bg-raised">
            <div className="h-full rounded-full bg-accent/80" style={{ width: `${(r.count / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
