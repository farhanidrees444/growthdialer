'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BookOpen, CornerDownLeft, Inbox, LayoutGrid, Loader2, Search, User } from 'lucide-react';
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { ADMIN_SECTIONS } from '@/lib/admin/sections';
import type { AdminSearchResult } from '@/app/api/admin/search/route';
import { cn } from '@/lib/utils';

const EMPTY: AdminSearchResult = { users: [], leads: [], docs: [], notes: [] };

/** ⌘K / Ctrl+K palette: jump to a section, or find a user, website lead or KB doc. */
export function CommandSearch({ className }: { className?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [result, setResult] = useState<AdminSearchResult>(EMPTY);
  const [loading, setLoading] = useState(false);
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
        const res = await fetch(`/api/admin/search?q=${encodeURIComponent(term)}`, { cache: 'no-store' });
        const json = res.ok ? ((await res.json()) as AdminSearchResult) : EMPTY;
        if (id === reqId.current) setResult(json);
      } catch {
        if (id === reqId.current) setResult(EMPTY);
      } finally {
        if (id === reqId.current) setLoading(false);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [q]);

  const sections = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return ADMIN_SECTIONS;
    return ADMIN_SECTIONS.filter((s) => `${s.label} ${s.keywords ?? ''}`.toLowerCase().includes(term));
  }, [q]);

  const go = (href: string) => {
    setOpen(false);
    setQ('');
    router.push(href);
  };

  const nothing =
    sections.length === 0 && result.users.length === 0 && result.leads.length === 0 && result.docs.length === 0;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          'inline-flex h-8 items-center gap-2 rounded-gd-md border border-gd-line bg-gd-sunken px-2.5 text-[13px] text-gd-fg-subtle outline-none transition-colors hover:border-gd-line-strong hover:text-gd-fg focus-visible:shadow-[var(--gd-ring)]',
          className,
        )}
        aria-label="Search (Command K)"
      >
        <Search className="h-3.5 w-3.5" aria-hidden />
        <span className="hidden md:inline">Search users, leads, docs…</span>
        <kbd className="ml-2 hidden rounded border border-gd-line bg-gd-panel px-1.5 font-mono text-[10.5px] text-gd-fg-subtle md:inline">
          ⌘K
        </kbd>
      </button>
      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        title="Search the admin panel"
        description="Find a section, user, website lead or knowledge base document"
        className="sm:max-w-xl"
      >
        <Command shouldFilter={false} className="bg-gd-overlay text-gd-fg">
          <CommandInput value={q} onValueChange={setQ} placeholder="Search users by email, leads, docs, sections…" />
          <CommandList className="max-h-[60vh]">
            {loading && (
              <div className="flex items-center gap-2 px-3 py-2 text-[12px] text-gd-fg-subtle">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Searching…
              </div>
            )}
            {nothing && !loading && <CommandEmpty>No matches.</CommandEmpty>}
            {sections.length > 0 && (
              <CommandGroup heading="Sections">
                {sections.map((s) => (
                  <CommandItem key={s.href} value={`section:${s.href}`} onSelect={() => go(s.href)}>
                    <LayoutGrid aria-hidden />
                    {s.label}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {result.users.length > 0 && (
              <CommandGroup heading="Users">
                {result.users.map((u) => (
                  <CommandItem key={u.id} value={`user:${u.id}`} onSelect={() => go(`/admin/customers/${u.id}`)}>
                    <User aria-hidden />
                    <span className="truncate">{u.email}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {result.leads.length > 0 && (
              <CommandGroup heading="Website leads">
                {result.leads.map((l) => (
                  <CommandItem key={l.id} value={`lead:${l.id}`} onSelect={() => go(`/admin/acquisition?lead=${l.id}#leads`)}>
                    <Inbox aria-hidden />
                    <span className="truncate">
                      {l.name} · {l.company}
                    </span>
                    <span className="ml-auto truncate text-[11px] text-gd-fg-subtle">{l.email}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {result.docs.length > 0 && (
              <CommandGroup heading="Knowledge base">
                {result.docs.map((d) => (
                  <CommandItem key={d.id} value={`doc:${d.id}`} onSelect={() => go(`/admin/knowledge/${d.id}`)}>
                    <BookOpen aria-hidden />
                    <span className="truncate">{d.title}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {result.notes.length > 0 && (
              <p className="px-3 py-2 text-[11.5px] text-gd-fg-subtle">{result.notes.join(' ')}</p>
            )}
          </CommandList>
          <div className="flex items-center justify-end gap-1.5 border-t border-gd-line px-3 py-1.5 text-[11px] text-gd-fg-subtle">
            <CornerDownLeft className="h-3 w-3" aria-hidden /> to open
          </div>
        </Command>
      </CommandDialog>
    </>
  );
}
