'use client';

import { Pic } from '@/components/v2/pic';
import { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { ChevronDown, ChevronUp, NotebookPen, Phone } from 'lucide-react';
import { Avatar, dayTime } from '@/components/v2/ui';
import { Flag, PhoneNumber } from '@/components/v2/phone-number';
import { LeadName, Result } from '@/components/v2/lead';
import { phoneInfo, timeThere } from '@/lib/v2/phone-info';
import { whyCall } from '@/lib/v2/queue-view';

export interface QueueLead {
  id: string; name: string | null; company: string | null; title: string | null; phone: string | null; status: string;
  notes?: string | null; email?: string | null;
  callbackAt: string | null; tries: number; lastAt: string | null; lastResult: string | null;
  /** They answered at least one of our calls. Older answers may not send it. */
  pickedUp?: boolean;
  /** The longest talk with them, and when it was. */
  talk?: number; talkAt?: string | null;
}
interface Group { count: number; leads: QueueLead[] }
export interface QueueData {
  counts: { all: number; callbacks: number; new: number; tried: number };
  areas: Array<{ code: string; label: string; count: number }>;
  lists?: Array<{ name: string; count: number }>;
  groups: { due: Group; ready: Group; booked: Group; later: Group; blocked?: Group };
}

export type ColumnId = 'place' | 'time' | 'tries' | 'last';
export const COLUMNS: Array<{ id: ColumnId; label: string; width: number }> = [
  { id: 'place', label: 'Location', width: 150 }, { id: 'time', label: 'Their time', width: 112 }, { id: 'tries', label: 'Calls', width: 76 }, { id: 'last', label: 'Last result', width: 210 },
];

const shortDay = (iso: string) => {
  const d = new Date(iso);
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 86_400_000);
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

/** On a narrow window the place gives way, so names and numbers stay whole. */
const NARROW = '(max-width: 1360px)';
const watchWidth = (changed: () => void) => { const m = window.matchMedia(NARROW); m.addEventListener('change', changed); return () => m.removeEventListener('change', changed); };

const WIDE = '(min-width: 1024px)';
const watchWide = (changed: () => void) => { const m = window.matchMedia(WIDE); m.addEventListener('change', changed); return () => m.removeEventListener('change', changed); };
/** Room for the script under the notes, beside the lead. */
export const useWide = () => useSyncExternalStore(watchWide, () => window.matchMedia(WIDE).matches, () => true);
export const useNarrow = () => useSyncExternalStore(watchWidth, () => window.matchMedia(NARROW).matches, () => false);

/** The queue as one full-width table: promised calls first, then everyone inside calling hours, then who waits. */
export function QueueTable({ data, failed, retry, hidden, filtered, clear, picked, toggle, setAll, cursorId, open, call, canCall, compact = false, grouped = false }: {
  data: QueueData | null; failed: boolean; retry: () => void; hidden: Set<ColumnId>; filtered: boolean; clear: () => void;
  picked: Set<string>; toggle: (id: string) => void; setAll: (ids: string[]) => void; cursorId: string | null;
  open: (lead: QueueLead) => void; call: (lead: QueueLead) => void; canCall: boolean;
  /** Lower rows, so more people fit. */
  compact?: boolean;
  /** Put a line above people who share a company. */
  grouped?: boolean;
}) {
  const [showLater, setShowLater] = useState(false);
  const [showBooked, setShowBooked] = useState(false);
  const [showBlocked, setShowBlocked] = useState(false);
  useEffect(() => { document.querySelector('.q [data-cursor=true]')?.scrollIntoView({ block: 'nearest' }); }, [cursorId]);

  const narrow = useNarrow();
  const cols = (COLUMNS.filter((c) => !hidden.has(c.id))).filter((c) => !(narrow && c.id === 'place'));
  const span = cols.length + 4;
  const callableIds = data ? [...data.groups.due.leads, ...data.groups.ready.leads].map((l) => l.id) : [];
  const all = callableIds.length > 0 && callableIds.every((id) => picked.has(id));

  const row = (l: QueueLead, wait = false) => {
    const info = phoneInfo(l.phone);
    const time = timeThere(info.timeZone);
    // People you promised a call already sit under their own heading, so they need no tag.
    const found = wait || l.status === 'callback' ? null : whyCall({ status: l.status, callbackAt: l.callbackAt, tries: l.tries, pickedUp: l.pickedUp === true });
    // The last column already says when they picked up last time; a tag on every row would say nothing.
    const why = found?.label === 'Picked up before' && l.lastResult === 'connected' ? null : found;
    return (
      <tr key={l.id} data-lead data-on={picked.has(l.id)} data-cursor={l.id === cursorId} data-wait={wait} onClick={() => open(l)}>
        <td className="c-pick">{!wait && <input type="checkbox" aria-label={`Select ${l.name ?? info.text}`} checked={picked.has(l.id)} onClick={(e) => e.stopPropagation()} onChange={() => toggle(l.id)} />}</td>
        <th scope="row" className="c-who">
          <div className="who">
            <Avatar name={l.name} />
            <div className="min-w-0">
              {l.notes ? <span className="who-noted"><LeadName name={l.name} place={info.place} /><span title="Has notes"><NotebookPen size={12} aria-label="Has notes" /></span></span> : <LeadName name={l.name} place={info.place} />}
              {(why || l.company || l.title) && <small className="who-line">{why && <span className={`tag tag-${why.tone} why`}>{why.label}</span>}{(l.company || l.title) && !(why && narrow) && <span className="truncate">{[l.title, l.company].filter(Boolean).join(', ')}</span>}</small>}
              <small className="c-mobile"><Flag code={info.country} width={16} />{l.name ? [info.place, time].filter(Boolean).join(', ') : info.text}</small>
            </div>
          </div>
        </th>
        <td className="c-phone"><PhoneNumber value={l.phone} /></td>
        {cols.map((c) => (
          <td key={c.id} className={`c-${c.id}`}>
            {c.id === 'place' ? info.place
              : c.id === 'time' ? (time && <span className="num">{time}</span>)
                : c.id === 'tries' ? (l.tries > 0 ? <span className="num">{l.tries}</span> : null)
                  : <Result value={l.lastResult} note={l.lastAt ? shortDay(l.lastAt) : undefined} />}
          </td>
        ))}
        <td><button type="button" className="call-dot" aria-label={`Call ${l.name ?? info.text}`} title="Call now" hidden={l.status === 'invalid_phone' || !/^\+\d{8,15}$/.test(l.phone ?? '')} disabled={!canCall} onClick={(e) => { e.stopPropagation(); call(l); }}><Phone size={15} aria-hidden="true" /></button></td>
      </tr>
    );
  };
  const group = (color: string, title: string, count: number, why: string, shown?: boolean, flip?: () => void) => (
    <tr className="grp"><td colSpan={span}><div>
      <i style={{ background: color }} aria-hidden="true" />{title}<span className="num">{count.toLocaleString()}</span><span className="why">{why}</span>
      {flip && <button type="button" className="btn btn-sm btn-ghost" style={{ marginLeft: 'auto' }} aria-expanded={shown} onClick={flip}>{shown ? 'Hide' : 'Show'}{shown ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}</button>}
    </div></td></tr>
  );
  const company = (l: QueueLead) => l.company?.trim().toLowerCase() ?? '';
  const withCompanies = (leads: QueueLead[]) => leads.flatMap((l, i) => {
    const key = company(l);
    if (!key || (i > 0 && company(leads[i - 1]) === key)) return [row(l)];
    const same = leads.filter((x) => company(x) === key);
    if (same.length < 2) return [row(l)];
    const ids = same.map((x) => x.id), all = ids.every((id) => picked.has(id));
    return [
      <tr key={`co-${key}`} className="co"><td className="c-pick"><input type="checkbox" aria-label={`Select everyone at ${l.company}`} checked={all} onChange={() => setAll(all ? [...picked].filter((id) => !ids.includes(id)) : [...new Set([...picked, ...ids])])} /></td><td colSpan={span - 1}>{l.company}<span className="num">{same.length} people</span></td></tr>,
      row(l),
    ];
  });
  const more = (g: Group) => g.count > g.leads.length && (
    <tr><td /><td colSpan={span - 1} style={{ textAlign: 'left' }} className="mute">{(g.count - g.leads.length).toLocaleString()} more. They come up as you call.</td></tr>
  );

  if (failed && !data) {
    return <div className="q-scroll bleed bleed-pad"><div role="alert" className="flex flex-wrap items-center gap-3 py-5"><span>We could not load your leads.</span><button type="button" className="btn" onClick={retry}>Try again</button></div></div>;
  }
  const nothing = data && data.groups.due.count + data.groups.ready.count + data.groups.booked.count + data.groups.later.count + (data.groups.blocked?.count ?? 0) === 0;
  if (nothing) {
    return (
      <div className="q-scroll bleed empty">
        <Pic name={filtered ? 'search' : 'leads'} />
        <h2>{filtered ? 'Nobody matches' : 'Nobody to call yet'}</h2>
        <p>{filtered ? 'Try another word, place or tab.' : 'Upload a spreadsheet of people to call. A name and a phone number is enough.'}</p>
        {filtered ? <button type="button" className="btn btn-lg" onClick={clear}>Clear filters</button> : <Link href="/v2/leads/import" className="btn btn-lg btn-primary no-underline">Import leads</Link>}
      </div>
    );
  }

  return (
    <div className="q-scroll bleed">
      <table className="q" data-compact={compact}>
        <thead>
          <tr>
            <th scope="col" className="c-pick" style={{ width: 48 }}><input type="checkbox" aria-label="Select everyone who can be called now" checked={all} onChange={() => setAll(all ? [] : callableIds)} /></th>
            <th scope="col" className="c-who" >Lead</th>
            <th scope="col" className="c-phone" style={{ width: 196 }}>Phone</th>
            {cols.map((c) => <th key={c.id} scope="col" className={`c-${c.id}`} style={{ width: c.width }}>{c.label}</th>)}
            <th scope="col" style={{ width: 68 }}><span className="sr-only">Call</span></th>
          </tr>
        </thead>
        <tbody>
          {!data ? Array.from({ length: 12 }, (_, i) => (
            <tr key={i} aria-hidden="true">
              <td className="c-pick"><span className="skel" style={{ width: 17, height: 17 }} /></td>
              <th className="c-who"><div className="who"><span className="skel" style={{ width: 30, height: 30, borderRadius: '50%' }} /><span className="skel" style={{ width: 90 + ((i * 37) % 60), height: 12 }} /></div></th>
              <td className="c-phone"><span className="skel" style={{ width: 128, height: 12 }} /></td>
              {cols.map((c) => <td key={c.id} className={`c-${c.id}`}><span className="skel" style={{ width: `${45 + ((i * 17) % 30)}%`, height: 12 }} /></td>)}
              <td />
            </tr>
          )) : (
            <>
              {data.groups.due.count > 0 && <>{group('var(--wait)', 'Call back now', data.groups.due.count, 'You promised these people a call')}{data.groups.due.leads.map((l) => row(l))}{more(data.groups.due)}</>}
              {data.groups.ready.count > 0 && <>{group('var(--ok)', 'Ready', data.groups.ready.count, 'Inside calling hours where they are')}{grouped ? withCompanies(data.groups.ready.leads) : data.groups.ready.leads.map((l) => row(l))}{more(data.groups.ready)}</>}
              {data.groups.booked.count > 0 && <>{group('#8a8a98', 'Call back later', data.groups.booked.count, `Next one ${data.groups.booked.leads[0]?.callbackAt ? dayTime(data.groups.booked.leads[0].callbackAt) : 'soon'}`, showBooked, () => setShowBooked((v) => !v))}{showBooked && <>{data.groups.booked.leads.map((l) => row(l, true))}{more(data.groups.booked)}</>}</>}
              {data.groups.later.count > 0 && <>{group('#8a8a98', 'Opens later', data.groups.later.count, 'Outside calling hours where they are. They join by themselves.', showLater, () => setShowLater((v) => !v))}{showLater && <>{data.groups.later.leads.map((l) => row(l, true))}{more(data.groups.later)}</>}</>}
              {(data.groups.blocked?.count ?? 0) > 0 && <>{group('var(--bad)', 'Cannot be called', data.groups.blocked!.count, 'The number is not complete. Open one to fix it.', showBlocked, () => setShowBlocked((v) => !v))}{showBlocked && <>{data.groups.blocked!.leads.map((l) => row(l, true))}{more(data.groups.blocked!)}</>}</>}
            </>
          )}
        </tbody>
      </table>
    </div>
  );
}
