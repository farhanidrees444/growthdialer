'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BookOpen, CornerDownLeft, Inbox, LayoutGrid, Loader2, Search, User } from 'lucide-react';
import { SECTIONS } from '@/lib/logic/sections';
import { cn } from '@/lib/cn';

export interface SearchResult {
  users: { id: string; email: string; createdAt: string }[];
  leads: { id: string; name: string; email: string; company: string; status: string | null }[];
  docs: { id: string; title: string; updatedAt: string }[];
  notes: string[];
}

const EMPTY: SearchResult = { users: [], leads: [], docs: [], notes: [] };

interface Item {
  key: string;
  group: string;
  label: string;
  sub?: string;
  href: string;
  icon: typeof Search;
}

/** ⌘K / Ctrl+K: jump to a section, or find a customer, website lead or KB doc. */
export function GlobalSearch() {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [result, setResult] = useState<SearchResult>(EMPTY);
  const [loading, setLoading] = useState(false);
  const [cursor, setCursor] = useState(0);
  const reqId = useRef(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      input.current?.focus();
    }
    if (!open && d.open) d.close();
  }, [open]);

  useEffect(() => {
    const term = q.trim();
    const id = ++reqId.current;
    if (term.length < 2) {
      queueMicrotask(() => {
        if (id !== reqId.current) return;
        setResult(EMPTY);
        setLoading(false);
      });
      return;
    }
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(term)}`, { cache: 'no-store' });
        const json = res.ok ? ((await res.json()) as SearchResult) : EMPTY;
        if (id === reqId.current) setResult(json);
      } catch {
        if (id === reqId.current) setResult(EMPTY);
      } finally {
        if (id === reqId.current) setLoading(false);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [q]);

  const items = useMemo<Item[]>(() => {
    const term = q.trim().toLowerCase();
    const sections = (term ? SECTIONS.filter((s) => `${s.label} ${s.keywords ?? ''}`.toLowerCase().includes(term)) : SECTIONS).map(
      (s) => ({ key: `s:${s.href}`, group: 'Sections', label: s.label, href: s.href, icon: LayoutGrid }),
    );
    return [
      ...sections,
      ...result.users.map((u) => ({ key: `u:${u.id}`, group: 'Customers', label: u.email, href: `/customers/${u.id}`, icon: User })),
      ...result.leads.map((l) => ({
        key: `l:${l.id}`,
        group: 'Website leads',
        label: `${l.name} · ${l.company}`,
        sub: l.email,
        href: `/acquisition?lead=${l.id}#leads`,
        icon: Inbox,
      })),
      ...result.docs.map((d) => ({ key: `d:${d.id}`, group: 'Knowledge base', label: d.title, href: `/knowledge/${d.id}`, icon: BookOpen })),
    ];
  }, [q, result]);

  const active = Math.min(cursor, Math.max(0, items.length - 1));

  const go = (href: string) => {
    setOpen(false);
    setQ('');
    router.push(href);
  };

  let lastGroup = '';
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-7 w-full max-w-sm items-center gap-2 rounded-md border border-bar-line bg-bar-2 px-2.5 text-[12.5px] text-bar-muted transition-colors hover:border-white/25 hover:text-bar-fg"
        aria-label="Search (Command K)"
      >
        <Search className="h-3.5 w-3.5" aria-hidden />
        <span className="truncate">Search customers, leads, docs…</span>
        <kbd className="ml-auto rounded border border-bar-line bg-bar px-1.5 font-mono text-[10.5px] text-bar-muted">⌘K</kbd>
      </button>
      <dialog
        ref={dialog}
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === dialog.current) setOpen(false);
        }}
        aria-label="Search the console"
        className="mx-auto mt-[12vh] w-[min(92vw,38rem)] overflow-hidden rounded-xl border border-line-strong bg-overlay p-0 text-fg shadow-pop backdrop:bg-black/60 backdrop:backdrop-blur-[2px]"
      >
        <div className="flex items-center gap-2 border-b border-line px-3.5">
          {loading ? <Loader2 className="h-4 w-4 animate-spin text-subtle" aria-hidden /> : <Search className="h-4 w-4 text-subtle" aria-hidden />}
          <input
            ref={input}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setCursor(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setCursor((c) => Math.min(items.length - 1, c + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setCursor((c) => Math.max(0, c - 1));
              } else if (e.key === 'Enter' && items[active]) {
                e.preventDefault();
                go(items[active].href);
              }
            }}
            placeholder="Search customers by email, leads, docs, sections…"
            aria-label="Search"
            className="h-12 w-full bg-transparent text-[14px] text-fg placeholder:text-subtle outline-none"
            style={{ boxShadow: 'none' }}
          />
        </div>
        <ul role="listbox" aria-label="Results" className="max-h-[56vh] overflow-y-auto p-1.5">
          {items.length === 0 && !loading && <li className="px-3 py-6 text-center text-[13px] text-subtle">No matches.</li>}
          {items.map((it, i) => {
            const header = it.group !== lastGroup ? it.group : null;
            lastGroup = it.group;
            const Icon = it.icon;
            return (
              <li key={it.key} role="presentation">
                {header && <p className="px-2.5 pb-1 pt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-subtle">{header}</p>}
                <button
                  type="button"
                  role="option"
                  aria-selected={i === active}
                  onMouseEnter={() => setCursor(i)}
                  onClick={() => go(it.href)}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-[13px]',
                    i === active ? 'bg-accent-soft text-fg' : 'text-muted',
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0 text-subtle" aria-hidden />
                  <span className="truncate">{it.label}</span>
                  {it.sub && <span className="ml-auto truncate text-[11.5px] text-subtle">{it.sub}</span>}
                </button>
              </li>
            );
          })}
          {result.notes.length > 0 && <li className="px-3 py-2 text-[11.5px] text-subtle">{result.notes.join(' ')}</li>}
        </ul>
        <div className="flex items-center justify-end gap-3 border-t border-line px-3 py-1.5 font-mono text-[10.5px] text-subtle">
          <span>↑↓ move</span>
          <span className="inline-flex items-center gap-1">
            <CornerDownLeft className="h-3 w-3" aria-hidden /> open
          </span>
          <span>esc close</span>
        </div>
      </dialog>
    </>
  );
}
