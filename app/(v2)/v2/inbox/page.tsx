'use client';

import { SplitClose, SplitHandle } from '@/components/v2/split-handle';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowUpDown, Check, ChevronLeft, MessageSquare, Phone, PhoneMissed, Voicemail } from 'lucide-react';
import { PersonCard } from '@/components/v2/person-card';
import { useCalls, type CallItem } from '@/components/v2/use-calls';
import { inboxThreads } from '@/lib/v2/inbox-view';
import { Avatar, LoadError, PageHeader, SearchField, Tabs, ago, dayTime } from '@/components/v2/ui';
import { Select } from '@/components/v2/controls';
import { PhoneNumber } from '@/components/v2/phone-number';
import { LeadTimeline } from '@/components/v2/timeline';
import { Pic } from '@/components/v2/pic';
import { Player } from '@/components/v2/player';
import { formatDuration } from '@/lib/v2/call-view';
import { phoneInfo, timeThere } from '@/lib/v2/phone-info';
import { isTyping, keysBlocked } from '@/components/v2/nav-context';
import { deskName, isDeskMessage } from '@/lib/v2/receptionist';
import { toast } from 'sonner';
import { useSaved } from '@/components/v2/saved';

type Filter = 'waiting' | 'all' | 'missed' | 'voicemail' | 'done';

const isNumber = (v: string) => /^\+\d{7,15}$/.test(v);
type Sort = 'newest' | 'oldest' | 'attempts';

export default function InboxPage() {
  const router = useRouter();
  const { calls, failed, reload } = useCalls(14);
  const [filter, setFilter] = useState<Filter>('waiting');
  const [panel, setPanel] = useSaved<'open' | 'closed'>('gd_v2_inbox_panel', 'open', ['open', 'closed']);
  const closed = panel === 'closed';
  const [sort, setSort] = useSaved<Sort>('gd_v2_inbox_sort', 'newest', ['newest', 'oldest', 'attempts']);
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const [openOnPhone, setOpenOnPhone] = useState(false);
  const player = useRef<(() => void) | null>(null);

  // One line per caller: their latest missed call or voicemail, and whether
  // a connected call with them happened afterwards.
  const threads = useMemo(() => inboxThreads(calls ?? []), [calls]);
  const waiting = threads.filter((t) => t.waiting).length;

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = threads.filter((t) => {
      if (filter === 'waiting' && !t.waiting) return false;
      if (filter === 'done' && !t.returned && !t.handled) return false;
      if ((filter === 'missed' || filter === 'voicemail') && t.latest.result !== filter) return false;
      if (!q) return true;
      return `${t.latest.contact} ${t.latest.company ?? ''} ${t.latest.number ?? ''}`.toLowerCase().includes(q);
    });
    const time = (iso: string) => new Date(iso).getTime();
    return [...list].sort((a, b) =>
      sort === 'attempts' ? b.count - a.count || time(b.latest.at) - time(a.latest.at)
        : sort === 'oldest' ? time(a.latest.at) - time(b.latest.at)
        : time(b.latest.at) - time(a.latest.at));
  }, [threads, filter, sort, query]);

  const callBack = (call: CallItem) => {
    if (call.contact === 'Hidden number' || !call.number) return;
    try { sessionStorage.setItem('gd_v2_dial_number', call.number); } catch { /* the Dialer opens empty */ }
    router.push('/v2/dialer');
  };
  /** Clear a caller from the waiting list without calling back, or put them back. */
  const markDone = async (id: string, done: boolean) => {
    try {
      const res = await fetch('/api/v2/inbox/done', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, done }) });
      if (!res.ok) throw new Error(String(res.status));
      toast(done ? 'Marked as done' : 'Back in waiting', done ? { action: { label: 'Undo', onClick: () => void markDone(id, false) } } : undefined);
      void reload();
    } catch {
      toast.error('We could not save this. Try again.');
    }
  };
  // Home and the notifications open the Inbox on one caller.
  const [asked, setAsked] = useState<string | null>(null);
  useEffect(() => {
    queueMicrotask(() => setAsked(new URLSearchParams(window.location.search).get('call')));
    const onAsk = (e: Event) => setAsked((e as CustomEvent<string>).detail);
    window.addEventListener('gd-inbox', onAsk);
    return () => window.removeEventListener('gd-inbox', onAsk);
  }, []);
  useEffect(() => {
    if (!asked || !calls) return;
    const thread = threads.find((t) => t.latest.id === asked);
    if (thread && filter !== 'all' && !thread.waiting) { queueMicrotask(() => setFilter('all')); return; }
    const at = shown.findIndex((t) => t.latest.id === asked);
    if (at < 0) return;
    queueMicrotask(() => { setAsked(null); setCursor(at); setOpenOnPhone(true); });
  }, [asked, calls, threads, shown, filter]);
  const first = shown.find((t) => t.latest.contact !== 'Hidden number' && t.latest.number)?.latest ?? null;

  // Keys: / search, J and K move, C calls back, Enter opens and Escape closes the person, Space plays the voicemail.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target) || keysBlocked()) return;
      const k = e.key.toLowerCase();
      const row = shown[cursor]?.latest;
      if (k === '/') { e.preventDefault(); document.getElementById('inbox-search')?.focus(); }
      else if (k === 'j' || k === 'arrowdown') { e.preventDefault(); setCursor((c) => Math.min(shown.length - 1, c + 1)); }
      else if (k === 'k' || k === 'arrowup') { e.preventDefault(); setCursor((c) => Math.max(0, c - 1)); }
      else if (k === 'c' && row) { e.preventDefault(); callBack(row); }
      else if (k === 'enter' && row) { e.preventDefault(); setPanel('open'); }
      else if (k === 'escape' && !closed) { e.preventDefault(); setPanel('closed'); }
      else if (k === 'e' && shown[cursor] && !shown[cursor].returned) { e.preventDefault(); void markDone(row!.id, !shown[cursor].handled); }
      else if (k === ' ' && row?.hasRecording && !(e.target instanceof HTMLElement && e.target.closest('button,a'))) { e.preventDefault(); player.current?.(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  useEffect(() => { document.querySelector('[data-cursor=true]')?.scrollIntoView({ block: 'nearest' }); }, [cursor]);

  const holdPlayer = useCallback((toggle: (() => void) | null) => { player.current = toggle; }, []);
  const current = shown[Math.min(cursor, shown.length - 1)] ?? null;
  const c = current?.latest ?? null;
  const reachable = Boolean(c && c.contact !== 'Hidden number' && c.number);
  const info = phoneInfo(c?.number);
  const place = [c?.company, info.place, timeThere(info.timeZone) && `${timeThere(info.timeZone)} there`].filter(Boolean).join(', ');

  return (
    <div className="fit">
      <PageHeader title="Inbox" sub={calls ? (waiting === 0 ? 'Nobody is waiting' : `${waiting} ${waiting === 1 ? 'person is' : 'people are'} waiting for a call back`) : ''}>
        {first && <button type="button" className="btn btn-lg btn-primary only-mobile" onClick={() => callBack(first)}><Phone size={16} aria-hidden="true" />Call back the first</button>}
      </PageHeader>
      {failed && !calls ? <div className="q-scroll bleed bleed-pad"><div className="py-4"><LoadError retry={() => void reload()} /></div></div> : (
        <div className="split bleed" data-open={openOnPhone} data-closed={closed}>
          <section className="split-list" aria-label="Callers">
            <div className="q-tools">
              <Tabs
                label="Filter inbox" value={filter} onChange={(v) => { setFilter(v); setCursor(0); }}
                options={[
                  { value: 'waiting', label: 'Waiting', count: waiting },
                  { value: 'voicemail', label: 'Voicemail' },
                  { value: 'missed', label: 'Missed' },
                  { value: 'done', label: 'Done' },
                  { value: 'all', label: 'All' },
                ]}
              />
              <div className="flex w-full gap-2">
                <div className="flex-1"><SearchField id="inbox-search" label="Search inbox" value={query} onChange={(v) => { setQuery(v); setCursor(0); }} placeholder="Find a caller" /></div>
                <Select label="Sort inbox" value={sort} onChange={(v) => setSort(v as Sort)} icon={<ArrowUpDown size={15} aria-hidden="true" />} className="no-chev" options={[{ value: 'newest', label: 'Newest first' }, { value: 'oldest', label: 'Oldest first' }, { value: 'attempts', label: 'Most tries' }]} />
              </div>
            </div>
            <div className="split-scroll">
              {!calls ? Array.from({ length: 8 }, (_, i) => <div key={i} className="irow"><span className="skel" style={{ width: 36, height: 36, borderRadius: '50%' }} /><span className="skel" style={{ height: 12, width: `${35 + (i % 3) * 12}%` }} /></div>)
                : shown.length === 0 ? (
                  <div className="empty" style={{ padding: '64px 24px' }}>
                    <Pic name={query ? 'search' : 'inbox'} />
                    <h2>{query ? 'Nobody matches' : filter === 'waiting' ? 'All caught up' : 'Nothing here'}</h2>
                    <p>{query ? 'Try another name or number.' : filter === 'waiting' ? 'Missed calls and voicemail show here until you call back.' : 'Nothing in the last 14 days.'}</p>
                    {query && <button type="button" className="btn" onClick={() => setQuery('')}>Clear search</button>}
                  </div>
                ) : shown.map((t, i) => (
                  <button key={t.key} type="button" className="irow" aria-current={!closed && current?.key === t.key ? 'true' : undefined} data-cursor={i === cursor} data-done={t.returned || t.handled} onClick={() => { setCursor(i); setPanel('open'); setOpenOnPhone(true); }}>
                    <Avatar name={t.latest.contact} size={36} />
                    <span className="grow">
                      <b>{isNumber(t.latest.contact) ? <PhoneNumber value={t.latest.contact} /> : (t.latest.contact === 'Hidden number' && deskName(t.latest.summary)) || t.latest.contact}</b>
                      <small>
                        {t.returned || t.handled ? <Check size={14} color="var(--ok)" aria-hidden="true" /> : t.latest.result === 'voicemail' ? <Voicemail size={14} color="var(--wait)" aria-hidden="true" /> : <PhoneMissed size={14} color="var(--bad)" aria-hidden="true" />}
                        {isDeskMessage(t.latest.transcript) ? 'Message taken' : t.latest.result === 'voicemail' ? `Voicemail${t.latest.seconds > 0 ? `, ${formatDuration(t.latest.seconds)}` : ''}` : 'Missed call'}{t.count > 1 ? `, ${t.count} tries` : ''}
                      </small>
                    </span>
                    <small>{ago(t.latest.at)}</small>
                  </button>
                ))}
            </div>
          </section>

          <SplitHandle name="inbox" label="Room for the list and the person" />
          <section className="split-detail" aria-label="Details">
            {c && current && !closed && (
              <>
                <button type="button" className="btn btn-ghost split-back" onClick={() => setOpenOnPhone(false)}><ChevronLeft size={17} aria-hidden="true" />Inbox</button>
                <div className="d-head">
                  <Avatar name={c.contact} size={56} />
                  <div className="grow">
                    <h2>{isNumber(c.contact) ? <PhoneNumber value={c.contact} copy={reachable} /> : (c.contact === 'Hidden number' && deskName(c.summary)) || c.contact}</h2>
                    {place && <div className="mute">{place}</div>}
                    {reachable && !isNumber(c.contact) && <PhoneNumber value={c.number} copy />}
                  </div>
                  <SplitClose label="Close" onClose={() => setPanel('closed')} />
                  <div className="flex gap-2 d-act">
                    {!current.returned && <button type="button" className="btn btn-lg" onClick={() => void markDone(c.id, !current.handled)}><Check size={16} aria-hidden="true" />{current.handled ? 'Back to waiting' : 'Mark as done'}</button>}
                    {reachable && (
                      <>
                      <button type="button" className="btn btn-lg" onClick={() => { try { sessionStorage.setItem('gd_v2_text_number', c.number ?? ''); } catch { /* Texts opens empty */ } router.push('/v2/texts'); }}><MessageSquare size={16} aria-hidden="true" />Text</button>
                      <button type="button" className="btn btn-lg btn-primary" onClick={() => callBack(c)}><Phone size={16} aria-hidden="true" />Call back</button>
                      </>
                    )}
                  </div>
                </div>
                <div className="boxed">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className={`tag ${c.result === 'voicemail' ? 'tag-amber' : 'tag-red'}`} style={{ gap: 6 }}>{c.result === 'voicemail' ? <Voicemail size={14} aria-hidden="true" /> : <PhoneMissed size={14} aria-hidden="true" />}{isDeskMessage(c.transcript) ? 'Message taken by your receptionist' : c.result === 'voicemail' ? 'Voicemail' : 'Missed call'}</span>
                    <span className="mute">{dayTime(c.at)}{current.count > 1 ? `, tried ${current.count} times` : ''}{current.returned ? '. You have spoken since.' : current.handled ? '. Marked as done.' : ''}</span>
                  </div>
                  {c.hasRecording ? <Player key={c.id} callId={c.id} seconds={c.seconds} label={`the voicemail from ${c.contact}`} onReady={holdPlayer} />
                    : isDeskMessage(c.transcript) ? (c.summary && <p className="m-0 font-semibold leading-relaxed">{c.summary}</p>)
                      : <p className="mute m-0">{c.result === 'voicemail' ? 'The recording is not ready yet.' : 'They did not leave a message.'}</p>}
                  {c.transcript && <p className="m-0 whitespace-pre-line leading-relaxed">{c.transcript}</p>}
                </div>
                {reachable && <PersonCard number={c.number} onChanged={() => void reload()} />}
                <div>
                  <h3 className="h15" style={{ marginBottom: 14 }}>{reachable ? 'History' : 'Who called'}</h3>
                  {reachable ? <LeadTimeline number={c.number} skip={c.id} write empty="This is the only time they were in touch." /> : <p className="mute m-0">This caller hides their number, so you cannot call back.</p>}
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
