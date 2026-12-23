'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowUpDown, Check, ChevronLeft, Inbox, MessageSquare, Phone, PhoneMissed, Voicemail } from 'lucide-react';
import { useCalls, type CallItem } from '@/components/v2/use-calls';
import { inboxThreads } from '@/lib/v2/inbox-view';
import { Avatar, LoadError, PageHeader, SearchField, Tabs, ago, dayTime } from '@/components/v2/ui';
import { Select } from '@/components/v2/controls';
import { PhoneNumber } from '@/components/v2/phone-number';
import { CallTimeline, callsWith } from '@/components/v2/lead';
import { Player } from '@/components/v2/player';
import { formatDuration } from '@/lib/v2/call-view';
import { phoneInfo, timeThere } from '@/lib/v2/phone-info';
import { isTyping, keysBlocked } from '@/components/v2/nav-context';
import { Conversation, useTexts } from '@/components/v2/texts';
import type { TextThread } from '@/lib/v2/texting-rules';

type Filter = 'waiting' | 'all' | 'missed' | 'voicemail' | 'done';

const isNumber = (v: string) => /^\+\d{7,15}$/.test(v);
type Sort = 'newest' | 'oldest' | 'attempts';

export default function InboxPage() {
  const router = useRouter();
  const { calls, failed, reload } = useCalls(14);
  const [filter, setFilter] = useState<Filter>('waiting');
  const [sort, setSort] = useState<Sort>('newest');
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const [openOnPhone, setOpenOnPhone] = useState(false);
  const player = useRef<(() => void) | null>(null);
  const texts = useTexts();
  const [kind, setKind] = useState<'calls' | 'texts'>('calls');
  const [textWith, setTextWith] = useState<string | null>(null);
  // The Dialer hands over a number to text (kept out of the address bar).
  useEffect(() => {
    try {
      const handed = sessionStorage.getItem('gd_v2_text_number');
      if (handed && /^\+\d{8,15}$/.test(handed)) { sessionStorage.removeItem('gd_v2_text_number'); queueMicrotask(() => { setTextWith(handed); setKind('texts'); }); }
    } catch { /* open the Inbox as usual */ }
  }, []);

  // One line per caller: their latest missed call or voicemail, and whether
  // a connected call with them happened afterwards.
  const threads = useMemo(() => inboxThreads(calls ?? []), [calls]);
  const waiting = threads.filter((t) => t.waiting).length;

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = threads.filter((t) => {
      if (filter === 'waiting' && !t.waiting) return false;
      if (filter === 'done' && !t.returned) return false;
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
  const first = shown.find((t) => t.latest.contact !== 'Hidden number' && t.latest.number)?.latest ?? null;

  // Keys: / search, J and K move, C or Enter calls back, Space plays the voicemail.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target) || keysBlocked() || kind === 'texts') return;
      const k = e.key.toLowerCase();
      const row = shown[cursor]?.latest;
      if (k === '/') { e.preventDefault(); document.getElementById('inbox-search')?.focus(); }
      else if (k === 'j' || k === 'arrowdown') { e.preventDefault(); setCursor((c) => Math.min(shown.length - 1, c + 1)); }
      else if (k === 'k' || k === 'arrowup') { e.preventDefault(); setCursor((c) => Math.max(0, c - 1)); }
      else if ((k === 'c' || k === 'enter') && row) { e.preventDefault(); callBack(row); }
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
  const earlier = c ? callsWith(calls, c.number).filter((x) => x.id !== c.id).slice(0, 8) : [];
  const place = [c?.company, info.place, timeThere(info.timeZone) && `${timeThere(info.timeZone)} there`].filter(Boolean).join(', ');

  return (
    <div className="fit">
      <PageHeader title="Inbox" sub={kind === 'texts' ? (texts.unread === 0 ? 'No new texts' : `${texts.unread} new ${texts.unread === 1 ? 'text' : 'texts'}`) : calls ? (waiting === 0 ? 'Nobody is waiting' : `${waiting} ${waiting === 1 ? 'person is' : 'people are'} waiting for a call back`) : ''}>
        {texts.available && <Tabs label="Calls or texts" value={kind} onChange={setKind} options={[{ value: 'calls', label: 'Calls', count: waiting }, { value: 'texts', label: 'Texts', count: texts.unread }]} />}
        {first && kind === 'calls' && <button type="button" className="btn btn-lg btn-primary only-mobile" onClick={() => callBack(first)}><Phone size={16} aria-hidden="true" />Call back the first</button>}
      </PageHeader>
      {kind === 'texts' ? (
        <TextsPane
          threads={texts.threads} calls={calls} open={textWith} setOpen={setTextWith} reload={() => void texts.reload()}
          call={(number) => { try { sessionStorage.setItem('gd_v2_dial_number', number); } catch { /* the Dialer opens empty */ } router.push('/v2/dialer'); }}
        />
      ) : failed && !calls ? <div className="q-scroll bleed bleed-pad"><div className="py-4"><LoadError retry={() => void reload()} /></div></div> : (
        <div className="split bleed" data-open={openOnPhone}>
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
                    <span className="empty-pic"><Inbox size={26} aria-hidden="true" /></span>
                    <h2>{query ? 'Nobody matches' : filter === 'waiting' ? 'All caught up' : 'Nothing here'}</h2>
                    <p>{query ? 'Try another name or number.' : filter === 'waiting' ? 'Missed calls and voicemail show here until you call back.' : 'Nothing in the last 14 days.'}</p>
                    {query && <button type="button" className="btn" onClick={() => setQuery('')}>Clear search</button>}
                  </div>
                ) : shown.map((t, i) => (
                  <button key={t.key} type="button" className="irow" aria-current={current?.key === t.key ? 'true' : undefined} data-cursor={i === cursor} data-done={t.returned} onClick={() => { setCursor(i); setOpenOnPhone(true); }}>
                    <Avatar name={t.latest.contact} size={36} />
                    <span className="grow">
                      <b>{isNumber(t.latest.contact) ? <PhoneNumber value={t.latest.contact} /> : t.latest.contact}</b>
                      <small>
                        {t.returned ? <Check size={14} color="var(--ok)" aria-hidden="true" /> : t.latest.result === 'voicemail' ? <Voicemail size={14} color="var(--wait)" aria-hidden="true" /> : <PhoneMissed size={14} color="var(--bad)" aria-hidden="true" />}
                        {t.latest.result === 'voicemail' ? `Voicemail${t.latest.seconds > 0 ? `, ${formatDuration(t.latest.seconds)}` : ''}` : 'Missed call'}{t.count > 1 ? `, ${t.count} tries` : ''}
                      </small>
                    </span>
                    <small>{ago(t.latest.at)}</small>
                  </button>
                ))}
            </div>
          </section>

          <section className="split-detail" aria-label="Details">
            {c && current && (
              <>
                <button type="button" className="btn btn-ghost split-back" onClick={() => setOpenOnPhone(false)}><ChevronLeft size={17} aria-hidden="true" />Inbox</button>
                <div className="d-head">
                  <Avatar name={c.contact} size={56} />
                  <div className="grow">
                    <h2>{isNumber(c.contact) ? <PhoneNumber value={c.contact} copy={reachable} /> : c.contact}</h2>
                    {place && <div className="mute">{place}</div>}
                    {reachable && !isNumber(c.contact) && <PhoneNumber value={c.number} copy />}
                  </div>
                  {reachable && (
                    <div className="flex gap-2">
                      {texts.available && <button type="button" className="btn btn-lg" onClick={() => { setTextWith(c.number); setKind('texts'); }}><MessageSquare size={16} aria-hidden="true" />Text</button>}
                      <button type="button" className="btn btn-lg btn-primary" onClick={() => callBack(c)}><Phone size={16} aria-hidden="true" />Call back<kbd>C</kbd></button>
                    </div>
                  )}
                </div>
                <div className="boxed">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className={`tag ${c.result === 'voicemail' ? 'tag-amber' : 'tag-red'}`} style={{ gap: 6 }}>{c.result === 'voicemail' ? <Voicemail size={14} aria-hidden="true" /> : <PhoneMissed size={14} aria-hidden="true" />}{c.result === 'voicemail' ? 'Voicemail' : 'Missed call'}</span>
                    <span className="mute">{dayTime(c.at)}{current.count > 1 ? `, tried ${current.count} times` : ''}{current.returned ? '. You have spoken since.' : ''}</span>
                  </div>
                  {c.hasRecording ? <Player key={c.id} callId={c.id} seconds={c.seconds} label={`the voicemail from ${c.contact}`} onReady={holdPlayer} />
                    : <p className="mute m-0">{c.result === 'voicemail' ? 'The recording is not ready yet.' : 'They did not leave a message.'}</p>}
                  {c.transcript && <p className="m-0 whitespace-pre-line leading-relaxed">{c.transcript}</p>}
                </div>
                <div>
                  <h3 className="h15" style={{ marginBottom: 14 }}>{reachable ? 'Earlier with them' : 'Who called'}</h3>
                  {reachable ? <CallTimeline calls={earlier} empty="You have not spoken in the last 14 days." /> : <p className="mute m-0">This caller hides their number, so you cannot call back.</p>}
                </div>
                <div className="q-foot split-keys"><span><kbd>J</kbd><kbd>K</kbd>next person</span>{c.hasRecording && <span><kbd>Space</kbd>play</span>}{reachable && <span><kbd>C</kbd>call back</span>}</div>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

/** A typed number as +country…, or null. Ten digits are read as a US or Canadian number. */
function asNumber(typed: string): string | null {
  const d = typed.replace(/[^\d+]/g, '');
  const n = d.startsWith('+') ? d : d.length === 10 ? `+1${d}` : d.length === 11 && d.startsWith('1') ? `+${d}` : '';
  return /^\+\d{8,15}$/.test(n) ? n : null;
}

/** Texts: one line per person, and the conversation beside it. */
function TextsPane({ threads, calls, open, setOpen, reload, call }: {
  threads: TextThread[] | null; calls: CallItem[] | null; open: string | null;
  setOpen: (n: string | null) => void; reload: () => void; call: (number: string) => void;
}) {
  const [typed, setTyped] = useState('');
  const [bad, setBad] = useState(false);
  const [onPhone, setOnPhone] = useState(false);
  const nameOf = (number: string) => {
    const known = calls?.find((c) => c.number === number && !isNumber(c.contact) && c.contact !== 'Hidden number')?.contact;
    return known ?? phoneInfo(number).text;
  };
  const current = open ?? threads?.[0]?.number ?? null;
  const info = phoneInfo(current);
  const start = (e: React.FormEvent) => {
    e.preventDefault();
    const n = asNumber(typed);
    if (!n) { setBad(true); return; }
    setOpen(n); setTyped(''); setBad(false); setOnPhone(true);
  };
  return (
    <div className="split bleed" data-open={onPhone}>
      <section className="split-list" aria-label="People you text with">
        <form className="q-tools" onSubmit={start}>
          <div className="flex w-full gap-2">
            <div className="flex-1"><label htmlFor="text-new" className="sr-only">Number to text</label><input id="text-new" className="field w-full" inputMode="tel" autoComplete="off" value={typed} onChange={(e) => { setTyped(e.target.value); setBad(false); }} placeholder="Text a number" aria-invalid={bad} /></div>
            <button type="submit" className="btn" disabled={!typed.trim()}><MessageSquare size={15} aria-hidden="true" />New text</button>
          </div>
          {bad && <div role="alert" className="w-full text-[var(--bad)]">Type the full number with its area code.</div>}
        </form>
        <div className="split-scroll">
          {!threads ? Array.from({ length: 6 }, (_, i) => <div key={i} className="irow"><span className="skel" style={{ width: 36, height: 36, borderRadius: '50%' }} /><span className="skel" style={{ height: 12, width: `${35 + (i % 3) * 12}%` }} /></div>)
            : threads.length === 0 && !open ? (
              <div className="empty" style={{ padding: '64px 24px' }}>
                <span className="empty-pic"><MessageSquare size={26} aria-hidden="true" /></span>
                <h2>No texts yet</h2><p>Type a number above to send the first one. Replies show here.</p>
              </div>
            ) : (
              <>
                {open && !threads.some((t) => t.number === open) && (
                  <button type="button" className="irow" aria-current="true" onClick={() => setOnPhone(true)}><Avatar name={nameOf(open)} size={36} /><span className="grow"><b>{nameOf(open)}</b><small>New conversation</small></span></button>
                )}
                {threads.map((t) => (
                  <button key={t.number} type="button" className="irow" aria-current={current === t.number ? 'true' : undefined} onClick={() => { setOpen(t.number); setOnPhone(true); }}>
                    <Avatar name={nameOf(t.number)} size={36} />
                    <span className="grow"><b>{nameOf(t.number)}</b><small><span className="truncate">{t.last.direction === 'outgoing' ? 'You: ' : ''}{t.last.body}</span></small></span>
                    <small>{t.unread > 0 ? <span className="unread num" aria-label={`${t.unread} new`}>{t.unread}</span> : ago(t.last.created_at)}</small>
                  </button>
                ))}
              </>
            )}
        </div>
      </section>
      <section className="split-detail" aria-label="Conversation">
        {current && (
          <>
            <button type="button" className="btn btn-ghost split-back" onClick={() => setOnPhone(false)}><ChevronLeft size={17} aria-hidden="true" />Texts</button>
            <div className="d-head">
              <Avatar name={nameOf(current)} size={48} />
              <div className="grow"><h2>{nameOf(current)}</h2><div className="flex flex-wrap items-center gap-x-3 mute"><PhoneNumber value={current} copy />{info.place}</div></div>
              <button type="button" className="btn btn-lg" onClick={() => call(current)}><Phone size={16} color="var(--violet)" aria-hidden="true" />Call</button>
            </div>
            <Conversation key={current} number={current} name={nameOf(current)} calls={callsWith(calls, current)} onSent={reload} />
          </>
        )}
      </section>
    </div>
  );
}
