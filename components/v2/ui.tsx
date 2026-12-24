'use client';

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Search, User, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { crumbsFor, tabsFor } from '@/lib/nav';
import { TopTools } from '@/components/v2/top-tools';
import { useNav } from '@/components/v2/nav-context';
import type { ReactNode } from 'react';

export const RESULT_STYLE: Record<string, { label: string; color: string }> = {
  connected: { label: 'Picked up', color: 'var(--ok)' },
  missed: { label: 'Missed', color: 'var(--bad)' },
  voicemail: { label: 'Voicemail', color: 'var(--wait)' },
  no_answer: { label: 'No answer', color: 'var(--mute)' },
};

const DISPOSITION: Record<string, string> = {
  interested: 'Interested', callback: 'Call back', voicemail: 'Left voicemail', meeting_booked: 'Meeting booked',
  not_interested: 'Not interested', wrong_number: 'Wrong number', gatekeeper: 'Gatekeeper', dnc: 'Do not call',
  got_voicemail: 'Voicemail', message_taken: 'Message taken',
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

/**
 * The bar at the top of the panel. The title, the breadcrumb and the tab row come from the
 * page registry (lib/nav.ts), so a page only gives its one line of context and its actions.
 */
export function PageHeader({ title, sub, children }: { title: string; sub: string; children?: ReactNode }) {
  const pathname = usePathname();
  const { role, features, openSearch } = useNav();
  const crumbs = crumbsFor(pathname);
  const tabs = crumbs && !crumbs.page.parent ? tabsFor(crumbs.place.id, role, features) : [];
  return (
    <header className="topbar">
      <div className="topbar-row">
        {crumbs ? (
          <div className="crumbs">
            {crumbs.parent ? (
              <><Link href={crumbs.parent.href}>{crumbs.place.label}</Link><span className="sep" aria-hidden="true">/</span><h1>{crumbs.page.label}</h1></>
            ) : <h1>{crumbs.place.label}</h1>}
          </div>
        ) : <h1>{title}</h1>}
        <div className="sub">{sub}</div>
        {children}
        <button type="button" className="btn btn-icon btn-ghost only-mobile" aria-label="Search" onClick={openSearch}><Search size={17} aria-hidden="true" /></button>
        <TopTools />
      </div>
      {tabs.length > 1 && (
        <nav className="tabs" aria-label={`${crumbs!.place.label} pages`}>
          {tabs.map((t) => <Link key={t.href} href={t.href} aria-current={t.href === crumbs!.page.href ? 'page' : undefined}>{t.label}</Link>)}
        </nav>
      )}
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
    <div role="tablist" aria-label={label} className="seg">
      {options.map((o) => (
        <button key={o.value} type="button" role="tab" aria-selected={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}{typeof o.count === 'number' ? <span className="num count">{o.count}</span> : null}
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


export type Tone = 'ok' | 'bad' | 'wait' | 'accent' | 'mute';
/** A small coloured pill for a status. */
export function Badge({ tone = 'mute', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`badge ${tone === 'mute' ? '' : `badge-${tone}`}`}>{children}</span>;
}

const AVATAR: Array<[string, string]> = [
  ['#e9e6fd', '#3a2bb0'], ['#e3eefb', '#1b4b85'], ['#e4f3ec', '#0a5a40'], ['#fbebdd', '#84420b'], ['#fbe6ea', '#8e1f3b'], ['#e9eaf0', '#3a3d4f'],
];
/** Initials in a soft colour that stays the same for the same name. Numbers get a neutral icon. */
export function Avatar({ name, size = 30, src }: { name: string | null | undefined; size?: number; src?: string | null }) {
  // A picture that does not load gives way to the initials.
  const [broken, setBroken] = useState<string | null>(null);
  if (src && broken !== src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" width={size} height={size} referrerPolicy="no-referrer" className="avatar" style={{ width: size, height: size, objectFit: 'cover' }} onError={() => setBroken(src)} />;
  }
  const clean = (name ?? '').trim();
  const named = clean && !/^[+\d\s().-]+$/.test(clean) && !/^(hidden|unknown|no name)/i.test(clean);
  const box = { width: size, height: size, fontSize: Math.round(size * 0.38 * 10) / 10 };
  if (!named) return <span className="avatar avatar-none" style={box} aria-hidden="true"><User size={Math.round(size / 2)} /></span>;
  const parts = clean.split(/\s+/);
  const initials = `${parts[0][0] ?? ''}${parts.length > 1 ? parts[parts.length - 1][0] : ''}`.toUpperCase();
  let sum = 0;
  for (const ch of clean) sum += ch.charCodeAt(0);
  const [background, color] = AVATAR[sum % AVATAR.length];
  return <span className="avatar" style={{ ...box, background, color }} aria-hidden="true">{initials}</span>;
}

export function SearchField({ id, value, onChange, placeholder, label }: { id: string; value: string; onChange: (v: string) => void; placeholder: string; label: string }) {
  return (
    <div className="search w-full max-w-xs">
      <label className="sr-only" htmlFor={id}>{label}</label>
      <Search size={16} aria-hidden="true" />
      <input id={id} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="field" />
    </div>
  );
}

/** Placeholder rows while a table loads. */
export function SkeletonRows({ rows = 6, cols }: { rows?: number; cols: number }) {
  return (
    <table aria-hidden="true">
      <tbody>
        {Array.from({ length: rows }, (_, r) => (
          <tr key={r}>
            {Array.from({ length: cols }, (_, c) => (
              <td key={c}><span className="skel" style={{ height: 14, width: `${c === 0 ? 70 : 40 + ((r + c) % 3) * 15}%` }} /></td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** A panel that slides in from the right for details, so the list stays in view. */
export function Drawer({ open, onClose, title, sub, avatar, wide = false, children }: { wide?: boolean; open: boolean; onClose: () => void; title: string; sub?: ReactNode; avatar?: ReactNode; children: ReactNode }) {
  const reduce = useReducedMotion();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.layer')) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-40 flex justify-end">
          <motion.div className="absolute inset-0" style={{ background: 'rgba(17,17,24,.4)' }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} onClick={onClose} />
          <motion.aside
            role="dialog" aria-modal="true" aria-label={title}
            className={`relative flex h-full w-full ${wide ? 'max-w-[900px]' : 'max-w-md'} flex-col border-l border-[var(--line)] bg-white shadow-2xl`}
            initial={reduce ? { opacity: 0 } : { x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={reduce ? { opacity: 0 } : { x: 40, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.2, 0.7, 0.2, 1] }}
          >
            <header className="flex items-center gap-3.5 px-6 pb-4 pt-5">{avatar}
              <div className="min-w-0 flex-1">
                <h2 className="m-0 truncate text-[19px] font-semibold">{title}</h2>
                {sub && <div className="mt-0.5 text-[13px] text-[var(--mute)]">{sub}</div>}
              </div>
              <button type="button" className="btn btn-icon btn-ghost" aria-label="Close" onClick={onClose}><X size={18} aria-hidden="true" /></button>
            </header>
            <div className={`min-h-0 flex-1 ${wide ? 'flex flex-col' : 'overflow-y-auto px-6 pb-4'}`}>{children}</div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
