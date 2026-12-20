'use client';

import { motion, useReducedMotion } from 'framer-motion';
import type { ReactNode } from 'react';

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
    <div role="tablist" aria-label={label} className="flex flex-wrap overflow-hidden rounded-lg border border-[var(--line)] bg-white">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={`min-h-11 px-4 text-sm ${value === o.value ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent)]' : 'font-medium text-[var(--ink)] hover:bg-[var(--bg)]'}`}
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
      <div className="text-base font-semibold">{title}</div>
      <div className="max-w-md text-sm text-[var(--mute)]">{text}</div>
      {children}
    </div>
  );
}
