'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Command } from 'cmdk';
import { Keyboard, Phone, Upload, Hash, User } from 'lucide-react';
import { PLACES, pagesFor, type Role } from '@/lib/nav';
import { useNav } from '@/components/v2/nav-context';

interface Lead { id: string; name: string | null; company: string | null; phone: string | null }

const ACTIONS = [
  { label: 'Start dialing', href: '/v2/dialer', icon: Phone, words: 'call power dial' },
  { label: 'Import leads', href: '/v2/leads/import', icon: Upload, words: 'csv upload add' },
  { label: 'Get a phone number', href: '/v2/numbers', icon: Hash, words: 'buy number caller id' },
];

/** Ctrl/Cmd+K: find any page, lead or action. Pages come from the registry. */
export function CommandMenu({ open, onClose, role, showKeys }: { open: boolean; onClose: () => void; role: Role; showKeys: () => void }) {
  const router = useRouter();
  const { features } = useNav();
  const [query, setQuery] = useState('');
  const [leads, setLeads] = useState<Lead[]>([]);

  useEffect(() => {
    if (!open) return undefined;
    const q = query.trim();
    if (q.length < 2) { queueMicrotask(() => setLeads([])); return undefined; }
    let alive = true;
    const timer = window.setTimeout(() => {
      void fetch(`/api/v2/leads?page=0&q=${encodeURIComponent(q)}`, { credentials: 'same-origin' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { leads?: Lead[] } | null) => { if (alive) setLeads((data?.leads ?? []).filter((l) => l.phone).slice(0, 6)); })
        .catch(() => undefined);
    }, 220);
    return () => { alive = false; window.clearTimeout(timer); };
  }, [open, query]);

  if (!open) return null;
  const go = (href: string) => { onClose(); setQuery(''); router.push(href); };

  return (
    <div className="v2-overlay" data-v2-modal onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <Command className="v2-pop" label="Search" loop onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); onClose(); } }}>
        <Command.Input autoFocus value={query} onValueChange={setQuery} placeholder="Find a page, a lead or an action" />
        <Command.List>
          <Command.Empty>Nothing matches. Try a name, a number or a page.</Command.Empty>
          {leads.length > 0 && (
            <Command.Group heading="Leads">
              {leads.map((l) => (
                <Command.Item key={l.id} value={`lead ${l.name ?? ''} ${l.company ?? ''} ${l.phone ?? ''} ${l.id}`} onSelect={() => go(`/v2/dialer?lead=${l.id}`)}>
                  <User size={16} aria-hidden="true" />
                  <span className="truncate">{l.name ?? l.phone}</span>
                  <span className="hint">{l.name ? l.phone : ''} Call</span>
                </Command.Item>
              ))}
            </Command.Group>
          )}
          <Command.Group heading="Do">
            {ACTIONS.map((a) => (
              <Command.Item key={a.label} value={`${a.label} ${a.words}`} onSelect={() => go(a.href)}>
                <a.icon size={16} aria-hidden="true" />{a.label}
              </Command.Item>
            ))}
            <Command.Item value="Keyboard shortcuts keys help" onSelect={() => { onClose(); showKeys(); }}>
              <Keyboard size={16} aria-hidden="true" />Keyboard shortcuts<span className="hint"><kbd>?</kbd></span>
            </Command.Item>
          </Command.Group>
          <Command.Group heading="Go to">
            {pagesFor(role, features).map((p) => {
              const place = PLACES.find((pl) => pl.id === p.place)!;
              const name = place.label === p.label ? p.label : `${place.label}, ${p.label}`;
              return (
                <Command.Item key={p.href} value={`${name} ${p.keywords ?? ''}`} onSelect={() => go(p.href)}>
                  <p.icon size={16} aria-hidden="true" />{name}
                  {p.shortcut && <span className="hint"><kbd>{p.shortcut[0].toUpperCase()}</kbd><kbd>{p.shortcut[1].toUpperCase()}</kbd></span>}
                </Command.Item>
              );
            })}
          </Command.Group>
        </Command.List>
      </Command>
    </div>
  );
}

const DIALER_KEYS: Array<[string, string[]]> = [
  ['Start dialing your list', ['P']], ['Mute', ['M']], ['Hold', ['O']], ['Keypad', ['K']], ['Leave your voicemail message', ['V']], ['End call', ['Space']],
  ['Write notes', ['N']], ['Pick a call result', ['1', '8']], ['Save the result', ['Enter']],
];

/** "?" shows every shortcut. Page shortcuts are read from the registry. */
export function ShortcutSheet({ open, onClose, role }: { open: boolean; onClose: () => void; role: Role }) {
  const { features } = useNav();
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="v2-overlay" data-v2-modal onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="v2-pop" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" style={{ maxWidth: 440 }}>
        <div style={{ padding: '16px 18px 0', fontWeight: 600, fontSize: 17 }}>Keyboard shortcuts</div>
        <div className="v2-keys">
          <h3>Anywhere</h3>
          <div className="k"><span>Find a page, a lead or an action</span><span><kbd>Ctrl</kbd><kbd>K</kbd></span></div>
          <div className="k"><span>Fold or open the menu</span><span><kbd>[</kbd></span></div>
          <div className="k"><span>Show this list</span><span><kbd>?</kbd></span></div>
          <h3>Go to a page</h3>
          {pagesFor(role, features).filter((p) => p.shortcut).map((p) => (
            <div className="k" key={p.href}><span>{p.label}</span><span><kbd>{p.shortcut![0].toUpperCase()}</kbd>then<kbd>{p.shortcut![1].toUpperCase()}</kbd></span></div>
          ))}
          <h3>On the Dialer</h3>
          {DIALER_KEYS.map(([label, keys]) => (
            <div className="k" key={label}><span>{label}</span><span>{keys.map((k, i) => <span key={k} style={{ display: 'contents' }}>{i > 0 && 'to'}<kbd>{k}</kbd></span>)}</span></div>
          ))}
        </div>
      </div>
    </div>
  );
}
