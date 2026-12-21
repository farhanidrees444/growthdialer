'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { useEffect, useState, type ReactNode } from 'react';

export const RESULT_STYLE: Record<string, { label: string; color: string }> = {
  connected: { label: 'Connected', color: 'var(--ok)' },
  missed: { label: 'Missed', color: 'var(--bad)' },
  voicemail: { label: 'Voicemail', color: 'var(--wait)' },
  no_answer: { label: 'No answer', color: 'var(--mute)' },
};

const DISPOSITION: Record<string, string> = {
  interested: 'Interested', callback: 'Callback', meeting_booked: 'Meeting booked',
  not_interested: 'Not interested', wrong_number: 'Wrong number', gatekeeper: 'Gatekeeper', dnc: 'Do not call',
};
export function dispositionLabel(value: string | null): string | null {
  return value ? DISPOSITION[value] ?? null : null;
}

export function dayTime(iso: string): string {
  const d = new Date(iso);
  const sameDay = d.toDateString() === new Date().toDateString();
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return sameDay ? time : `${d.toLocaleDateString([], { day: 'numeric', month: 'short' })}, ${time}`;
}

export function ago(iso: string): string {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (min < 1) return 'Just now';
  if (min < 60) return `${min} min ago`;
  const hr = Math.round(min / 60);
  return hr < 24 ? `${hr} hr ago` : `${Math.round(hr / 24)} d ago`;
}

/** A number that counts up once when it appears. Shows the final value at once if motion is reduced. */
export function CountUp({ value }: { value: number }) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce ? value : 0);
  useEffect(() => {
    if (reduce) return undefined;
    const from = 0;
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 700);
      const eased = 1 - (1 - t) ** 3;
      setShown(Math.round(from + (value - from) * eased));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, reduce]);
  return <>{(reduce ? value : shown).toLocaleString()}</>;
}

/** One headline number. A numeric value counts up; text (like a duration) is shown as is. */
export function StatCard({ label, value, sub, index = 0, tone }: { label: string; value: number | string | null; sub: string; index?: number; tone?: 'ok' }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className="card relative flex flex-col gap-2 overflow-hidden px-5 py-5"
      initial={reduce ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: index * 0.07, ease: [0.16, 1, 0.3, 1] }}
    >
      <span aria-hidden="true" className="absolute inset-x-5 top-0 h-px" style={{ background: 'linear-gradient(90deg, transparent, var(--accent-line), transparent)' }} />
      <div className="text-[12px] font-semibold uppercase tracking-[.08em] text-[var(--sub)]">{label}</div>
      <div className="stat text-[38px] font-bold leading-none text-white">
        {value === null ? <span className="skel inline-block h-8 w-20 align-middle" /> : typeof value === 'number' ? <CountUp value={value} /> : value}
      </div>
      <div className="text-[13px]" style={{ color: tone === 'ok' ? 'var(--ok)' : 'var(--mute)' }}>{sub}</div>
    </motion.div>
  );
}

/** Placeholder rows while a table or list loads. */
export function Skeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Loading" className="flex flex-col gap-3 px-5 py-5">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skel h-9" style={{ width: `${100 - (i % 3) * 12}%`, animationDelay: `${i * 90}ms` }} />
      ))}
    </div>
  );
}

export function PageHeader({ title, sub, children }: { title: string; sub: string; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center gap-4">
      <div className="min-w-0 flex-1 basis-72">
        <h1 className="m-0 text-2xl font-bold">{title}</h1>
        <div className="mt-1 text-sm text-[var(--mute)]">{sub}</div>
      </div>
      {children}
    </header>
  );
}

export function Card({ children, className = '', delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const reduce = useReducedMotion();
  return (
    <motion.section
      className={`card ${className}`}
      initial={reduce ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay, ease: [0.2, 0.7, 0.2, 1] }}
    >
      {children}
    </motion.section>
  );
}

export function Tabs<T extends string>({ value, onChange, options, label }: {
  value: T; onChange: (v: T) => void; options: Array<{ value: T; label: string; count?: number }>; label: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="flex flex-wrap overflow-hidden rounded-lg border border-[var(--line)] bg-[var(--card)]">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={`min-h-11 px-4 text-sm ${value === o.value ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)]' : 'font-medium text-[var(--mute)] hover:bg-white/5 hover:text-white'}`}
        >
          {o.label}{typeof o.count === 'number' ? <span className="num ml-1.5 text-[var(--mute)]">{o.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function LoadError({ retry }: { retry: () => void }) {
  return (
    <div role="alert" className="card flex flex-wrap items-center gap-3 px-5 py-4 text-sm">
      <span className="flex-1">We could not load this page. Check your connection and try again.</span>
      <button type="button" className="btn" onClick={retry}>Try again</button>
    </div>
  );
}

export function EmptyState({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
      <div aria-hidden="true" className="mb-2 flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--line-strong)]" style={{ background: 'var(--accent-soft)', boxShadow: '0 0 30px -8px rgba(106,90,240,.8)' }}>
        <span className="h-2 w-2 rounded-full" style={{ background: 'var(--accent-text)' }} />
      </div>
      <div className="text-base font-semibold" style={{ fontFamily: 'var(--display)' }}>{title}</div>
      <div className="max-w-md text-sm text-[var(--mute)]">{text}</div>
      {children}
    </div>
  );
}
