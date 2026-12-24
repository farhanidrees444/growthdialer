'use client';

import { SplitClose, SplitHandle } from '@/components/v2/split-handle';
import { useNarrow } from '@/components/v2/queue-table';
import { Fragment, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Download, ChevronLeft, Phone, PhoneIncoming, PhoneOutgoing, Play, ListFilter, X } from 'lucide-react';
import { formatDuration } from '@/lib/v2/call-view';
import { useCalls, type CallItem } from '@/components/v2/use-calls';
import { Avatar, LoadError, PageHeader, SearchField, Tabs, dayTime, dispositionLabel } from '@/components/v2/ui';
import { Pop, Select } from '@/components/v2/controls';
import { PhoneNumber } from '@/components/v2/phone-number';
import { Player } from '@/components/v2/player';
import { Result, listName, resultOf } from '@/components/v2/lead';
import { LeadTimeline } from '@/components/v2/timeline';
import { PersonCard } from '@/components/v2/person-card';
import { phoneInfo } from '@/lib/v2/phone-info';
import { useTeam, whoseOptions } from '@/components/v2/use-team';
import { Pic } from '@/components/v2/pic';
import { useSaved } from '@/components/v2/saved';
import { saveCsv } from '@/components/v2/save-csv';
import { isTyping, keysBlocked, useNav } from '@/components/v2/nav-context';
import { plansWith } from '@/lib/v2/plan';
import { theirTime } from '@/lib/v2/insights';

type Filter = 'all' | 'incoming' | 'outgoing' | 'connected' | 'recorded';
type Sort = 'newest' | 'oldest' | 'longest';
/** How long they talked. Ringing without an answer is not talking. */
const talked = (c: CallItem) => (c.seconds > 0 && (c.result === 'connected' || c.result === 'voicemail') ? formatDuration(c.seconds) : undefined);
const isNumber = (v: string) => /^\+\d{7,15}$/.test(v);

/** Filters behind the Filter button. Reports opens this page with some of them set. */
interface More { outcome: string; line: string; place: string; list: string; wd: string; hour: string; day: string; dir: string }
const NONE: More = { outcome: '', line: '', place: '', list: '', wd: '', hour: '', day: '', dir: '' };
type Days = '7' | '14' | '30' | '90';
const localToday = () => new Date().toLocaleDateString('en-CA');
const localDay = (iso: string | number) => new Date(iso).toLocaleDateString('en-CA');
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const OUTCOMES = ['interested', 'meeting_booked', 'callback', 'voicemail', 'gatekeeper', 'not_interested', 'wrong_number', 'dnc'];
const hourText = (h: number) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;

export default function CallsPage() {
  const [days, setDays] = useSaved<Days>('gd_v2_calls_days', '14', ['7', '14', '30', '90']);
  const { me } = useNav();
  const { others } = useTeam(me !== null && me.role !== 'rep');
  // Whose calls: yours, everyone's, or one colleague's. The Team page and Reports open this page on a person.
  const [person, setPerson] = useState('');
  const whose = whoseOptions(others);
  const { calls: read, failed, capped, reload } = useCalls(Number(days), person);
  // Whole days, counted the way Reports counts them, so both show the same calls.
  const calls = useMemo(() => { if (!read) return null; const first = localDay(new Date().setDate(new Date().getDate() - Number(days) + 1)); return read.filter((c) => localDay(c.at) >= first); }, [read, days]);
  const [more, setMore] = useState<More>(NONE);
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useSaved<Sort>('gd_v2_calls_sort', 'newest', ['newest', 'oldest', 'longest']);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  // The call beside the list can be closed, so the list has the whole page. It stays the way you left it.
  const [panel, setPanel] = useSaved<'open' | 'closed'>('gd_v2_calls_panel', 'open', ['open', 'closed']);
  const closed = panel === 'closed';
  const narrow = useNarrow();

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = (calls ?? []).filter((c) => {
      if (filter === 'incoming' && c.direction !== 'incoming') return false;
      if (filter === 'outgoing' && c.direction !== 'outgoing') return false;
      if (filter === 'connected' && c.result !== 'connected') return false;
      if (filter === 'recorded' && !c.hasRecording) return false;
      if (more.outcome && c.disposition !== more.outcome) return false;
      if (more.line && c.line !== more.line) return false;
      if (more.list && c.list !== more.list) return false;
      if (more.dir && c.direction !== more.dir) return false;
      if (more.day && localDay(c.at) !== more.day) return false;
      if (more.place && phoneInfo(c.number).place !== more.place) return false;
      // Reports counts hours on the clock of the person called.
      if (more.hour || more.wd) { const there = theirTime(c.at, phoneInfo(c.number).timeZone); if (!there || (more.hour && there.hour !== Number(more.hour)) || (more.wd && there.weekday !== Number(more.wd))) return false; }
      if (!q) return true;
      return `${c.contact} ${c.company ?? ''} ${c.number ?? ''} ${c.by ?? ''}`.toLowerCase().includes(q);
    });
    const time = (iso: string) => new Date(iso).getTime();
    return [...list].sort((a, b) =>
      sort === 'longest' ? b.seconds - a.seconds : sort === 'oldest' ? time(a.at) - time(b.at) : time(b.at) - time(a.at));
  }, [calls, filter, sort, query, more]);
  const lines = useMemo(() => [...new Set((calls ?? []).map((c) => c.line).filter((l): l is string => Boolean(l) && isNumber(l!)))], [calls]);
  const places = useMemo(() => [...new Set((calls ?? []).map((c) => phoneInfo(c.number).place).filter(Boolean))].sort(), [calls]);
  const extra = Object.values(more).filter(Boolean).length - (more.wd && more.hour ? 1 : 0);
  const filteredNow = Boolean(query || filter !== 'all' || extra);
  const change = (part: Partial<More>) => { setMore((m) => ({ ...m, ...part })); setOpen(null); };

  const [onPhone, setOnPhone] = useState(false);
  // Home and Reports open this page on one call, or on the calls behind a number.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const show = params.get('show'), id = params.get('call');
    queueMicrotask(() => {
      if (show && ['incoming', 'outgoing', 'connected', 'recorded'].includes(show)) setFilter(show as Filter);
      const asked = params.get('days');
      if (asked) setDays(Number(asked) > 30 ? '90' : Number(asked) > 14 ? '30' : Number(asked) > 7 ? '14' : '7');
      const part = Object.fromEntries(Object.keys(NONE).map((k) => [k, (params.get(k) ?? '').slice(0, 60)])) as unknown as More;
      if (Object.values(part).some(Boolean)) setMore(part);
      const who = params.get('person') ?? '';
      if (/^(team|[0-9a-f-]{36})$/i.test(who)) setPerson(who);
      if (id) { setOpen(id); setPanel('open'); setOnPhone(true); }
    });
  }, [setDays, setPanel]);

  const shownRows = shown.slice(0, 200);
  const current = (open ? shown.find((c) => c.id === open) : null) ?? shownRows.find((c) => c.hasRecording) ?? shownRows[0] ?? null;
  // Without a choice it opens on a call with something to hear. The keys move from the open call.
  const cursor = current ? shownRows.indexOf(current) : 0;

  // Keys: / search, J and K move, Enter opens the call.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target) || keysBlocked()) return;
      const k = e.key.toLowerCase();
      if (k === '/') { e.preventDefault(); document.getElementById('call-search')?.focus(); }
      else if (k === 'j' || k === 'arrowdown') { e.preventDefault(); const n = Math.min(Math.min(shown.length, 200) - 1, cursor + 1); setOpen(shown[n]?.id ?? null); }
      else if (k === 'k' || k === 'arrowup') { e.preventDefault(); const n = Math.max(0, cursor - 1); setOpen(shown[n]?.id ?? null); }
      else if (k === 'enter' && shown[cursor]) { e.preventDefault(); setOpen(shown[cursor].id); setPanel('open'); }
      else if (k === 'escape' && !closed) { e.preventDefault(); setPanel('closed'); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  useEffect(() => { document.querySelector('[data-cursor=true]')?.scrollIntoView({ block: 'nearest' }); }, [cursor]);

  const dayOf = (iso: string) => {
    const d = new Date(iso); const now = new Date();
    const gap = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 86_400_000);
    return gap <= 0 ? 'Today' : gap === 1 ? 'Yesterday' : d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
  };
  const perDay = new Map<string, number>();
  if (sort !== 'longest') for (const c of shown) perDay.set(dayOf(c.at), (perDay.get(dayOf(c.at)) ?? 0) + 1);
  const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

  return (
    <div className="fit">
      <PageHeader title="Calls" sub={calls ? (filteredNow ? `${shown.length.toLocaleString()} of ${calls.length.toLocaleString()}` : `${calls.length.toLocaleString()} in the last ${days} days`) : ''}>
        {whose.length > 0 && <Select label="Whose calls" value={person} onChange={(v) => { setPerson(v); setOpen(null); }} options={whose} />}
        <Select label="Period" value={days} onChange={(v) => setDays(v as Days)} options={[{ value: '7', label: 'Last 7 days' }, { value: '14', label: 'Last 14 days' }, { value: '30', label: 'Last 30 days' }, { value: '90', label: 'Last 90 days' }]} />
        {shown.length > 0 && <button type="button" className="btn" onClick={() => saveCsv('GrowthDialer calls', ['When', 'Who', 'Company', 'Number', 'Direction', 'Result', 'Outcome', 'Seconds', 'Summary', 'Notes'], shown.map((c) => [c.at, c.contact, c.company, c.number, c.direction, c.result.replace(/_/g, ' '), c.disposition?.replace(/_/g, ' '), c.seconds, c.summary, c.notes]))}><Download size={15} aria-hidden="true" />Export</button>}
      </PageHeader>
      {failed && !calls ? <div className="q-scroll bleed bleed-pad"><div className="py-4"><LoadError retry={() => void reload()} /></div></div> : (
        <div className="split split-wide bleed" data-open={onPhone} data-closed={closed}>
          <section className="split-list" aria-label="Calls">
            <div className="q-tools">
              <Tabs
                label="Filter calls" value={filter} onChange={(v) => { setFilter(v); setOpen(null); }}
                options={[
                  { value: 'all', label: 'All' }, { value: 'outgoing', label: 'Outgoing' }, { value: 'incoming', label: 'Incoming' },
                  { value: 'connected', label: 'Picked up' }, { value: 'recorded', label: 'Recorded' },
                ]}
              />
              <div className="min-w-[110px] flex-1 min-[1361px]:ml-auto min-[1361px]:max-w-[180px]"><SearchField id="call-search" label="Find a call" value={query} onChange={setQuery} placeholder="Find a call" /></div>
              <Pop label="Filter and sort" width={280} triggerClass="btn btn-icon36 filter-btn" trigger={<><ListFilter size={15} aria-hidden="true" />{extra > 0 && <i className="tool-dot" aria-hidden="true" />}</>}>
                <div className="flex flex-col gap-3.5 p-4">
                  <div className="formrow">Result you chose<Select label="Result you chose" value={more.outcome} onChange={(v) => change({ outcome: v })} className="btn-wide" options={[{ value: '', label: 'Any result' }, ...OUTCOMES.map((o) => ({ value: o, label: dispositionLabel(o) ?? o }))]} /></div>
                  {lines.length > 1 && <div className="formrow">Your number<Select label="Your number" value={more.line} onChange={(v) => change({ line: v })} className="btn-wide" options={[{ value: '', label: 'Any number' }, ...lines.map((l) => ({ value: l, label: phoneInfo(l).text }))]} /></div>}
                  <div className="formrow">Where they are<Select label="Where they are" value={more.place} onChange={(v) => change({ place: v })} className="btn-wide" options={[{ value: '', label: 'Anywhere' }, ...places.map((x) => ({ value: x, label: x }))]} /></div>
                  <div className="formrow">Order<Select label="Order" value={sort} onChange={(v) => setSort(v as Sort)} className="btn-wide" options={[{ value: 'newest', label: 'Newest' }, { value: 'oldest', label: 'Oldest' }, { value: 'longest', label: 'Longest' }]} /></div>
                  {extra > 0 && <button type="button" className="btn" onClick={() => change(NONE)}>Clear filters</button>}
                </div>
              </Pop>
            </div>
            {extra > 0 && (
              <div className="chips">
                {more.outcome && <button type="button" onClick={() => change({ outcome: '' })}>{dispositionLabel(more.outcome) ?? more.outcome}<X size={13} aria-label="Remove" /></button>}
                {more.line && <button type="button" onClick={() => change({ line: '' })}>From {phoneInfo(more.line).text}<X size={13} aria-label="Remove" /></button>}
                {more.place && <button type="button" onClick={() => change({ place: '' })}>{more.place}<X size={13} aria-label="Remove" /></button>}
                {more.list && <button type="button" onClick={() => change({ list: '' })}>{listName(more.list)}<X size={13} aria-label="Remove" /></button>}
                {more.dir && <button type="button" onClick={() => change({ dir: '' })}>{more.dir === 'outgoing' ? 'Calls you made' : 'Incoming'}<X size={13} aria-label="Remove" /></button>}
                {more.day && <button type="button" onClick={() => change({ day: '' })}>{more.day === localToday() ? 'Today' : more.day}<X size={13} aria-label="Remove" /></button>}
                {(more.wd || more.hour) && <button type="button" onClick={() => change({ wd: '', hour: '' })}>{[more.wd && `${WEEKDAYS[Number(more.wd)]}s`, more.hour && `at ${hourText(Number(more.hour))} their time`].filter(Boolean).join(' ')}<X size={13} aria-label="Remove" /></button>}
              </div>
            )}
            {capped && <p className="mute m-0 px-6 py-2 text-[13px]">Only your latest 3,000 calls are here. Choose a shorter period to be sure nothing is missing.</p>}
            <div className="split-scroll">
              {calls && shown.length === 0 ? (
                <div className="empty" style={{ padding: '64px 24px' }}>
                  <Pic name={filteredNow ? 'search' : 'phone'} />
                  <h2>{filteredNow ? 'No call matches' : person ? 'No calls in this period' : 'No calls yet'}</h2>
                  <p>{filteredNow ? 'Try another name, number or tab.' : person ? 'Choose a longer period, or someone else.' : 'They appear here as soon as a call ends.'}</p>
                  {filteredNow ? <button type="button" className="btn" onClick={() => { setQuery(''); setFilter('all'); setMore(NONE); }}>Show all calls</button> : !person && <Link href="/v2/dialer" className="btn btn-lg btn-primary no-underline">Open the Dialer</Link>}
                </div>
              ) : (
                <table className="q q-calls">
                  <thead><tr><th scope="col" className="c-who">Who</th><th scope="col" className="c-res" style={{ width: closed ? 160 : 196 }}>Result</th>{closed && <><th scope="col" className="c-len" style={{ width: 84 }}>Length</th>{!narrow && <th scope="col" style={{ width: 160 }}>Location</th>}<th scope="col" style={{ width: narrow ? '34%' : '30%' }}>What was said</th></>}<th scope="col" style={{ width: 118 }}>When</th></tr></thead>
                  <tbody>
                    {!calls ? Array.from({ length: 12 }, (_, i) => <tr key={i} aria-hidden="true"><th className="c-who"><div className="who"><span className="skel" style={{ width: 28, height: 28, borderRadius: '50%' }} /><span className="skel" style={{ width: 90 + ((i * 37) % 60), height: 12 }} /></div></th><td className="c-res"><span className="skel" style={{ width: '70%', height: 12 }} /></td>{closed && <><td className="c-len" />{!narrow && <td />}<td /></>}<td /></tr>)
                      : shownRows.map((c, i) => {
                        const day = dayOf(c.at);
                        const head = sort !== 'longest' && (i === 0 || dayOf(shownRows[i - 1].at) !== day);
                        const missed = c.result === 'missed';
                        const Way = c.direction === 'incoming' ? PhoneIncoming : PhoneOutgoing;
                        return (
                          <Fragment key={c.id}>
                            {head && <tr className="grp"><td colSpan={closed ? (narrow ? 5 : 6) : 3}><div>{day}<span className="num">{perDay.get(day)}</span></div></td></tr>}
                            <tr data-lead data-on={!closed && current?.id === c.id} data-cursor={i === cursor} onClick={() => { setOpen(c.id); setPanel('open'); setOnPhone(true); }}>
                              <th scope="row" className="c-who"><div className="who" data-number={isNumber(c.contact)} style={{ gap: 12 }}><Way size={15} color={missed ? 'var(--bad)' : '#7a7a88'} aria-label={c.direction === 'incoming' ? 'Incoming' : 'Outgoing'} /><Avatar name={c.contact} size={28} /><div className="min-w-0"><b className="block truncate">{isNumber(c.contact) ? <PhoneNumber value={c.contact} /> : c.contact}</b>{(c.company || (person === 'team' && c.by)) && <small className="keep-wide block truncate">{person === 'team' && c.by ? `${c.by}${c.company ? `, ${c.company}` : ''}` : c.company}</small>}<small className="c-mobile"><Result value={resultOf(c)} /></small></div></div></th>
                              <td className="c-res"><Result value={resultOf(c)} note={!closed ? talked(c) : undefined} /></td>
                              {closed && <><td className="c-len num">{talked(c)}</td>{!narrow && <td>{phoneInfo(c.number).place}</td>}<td><span className="block truncate mute" title={(c.notes || c.summary) ?? undefined}>{c.notes || c.summary}</span></td></>}
                              <td><span className="flex items-center gap-2 mute num">{time(c.at)}<span className="flex-1" />{c.hasRecording && <Play size={14} color="var(--violet)" aria-label="Has a recording" />}</span></td>
                            </tr>
                          </Fragment>
                        );
                      })}
                  </tbody>
                </table>
              )}
            </div>
          </section>
          <SplitHandle name="calls" label="Room for the list and the call" />
          <section className="split-detail" aria-label="Call details">
            {current && !closed && <CallDetail key={current.id} call={current} back={() => setOnPhone(false)} close={() => setPanel('closed')} />}
          </section>
        </div>
      )}
    </div>
  );
}

/** One call: listen, read what was said, see the notes. */
function CallDetail({ call, back, close }: { call: CallItem; back: () => void; close: () => void }) {
  const [find, setFind] = useState('');
  const lines = useMemo(() => (call.transcript ?? '').split(/\n+/).map((t) => t.trim()).filter(Boolean), [call.transcript]);
  const hits = find.trim() ? lines.filter((l) => l.toLowerCase().includes(find.trim().toLowerCase())) : lines;
  const value = resultOf(call);
  const { limits } = useNav();
  const hidden = call.contact === 'Hidden number' || !call.number;
  // A colleague's call is theirs: it can be heard and read here, not changed.
  const by = call.by ?? null;
  return (
    <>
      <button type="button" className="btn btn-ghost split-back" onClick={back}><ChevronLeft size={17} aria-hidden="true" />Calls</button>
      <div className="d-head">
        <Avatar name={call.contact} size={48} />
        <div className="grow">
          <h2>{isNumber(call.contact) ? phoneInfo(call.contact).text : call.contact}</h2>
          <div className="mute">{call.direction === 'incoming' ? `They called ${by ?? 'you'}` : `${by ?? 'You'} called`}, {dayTime(call.at)}{call.seconds > 0 ? `, ${formatDuration(call.seconds)} long` : ''}</div>
        </div>
        {!hidden && !by && <Link href="/v2/dialer" className="btn btn-lg no-underline" onClick={() => { try { sessionStorage.setItem('gd_v2_dial_number', call.number ?? ''); } catch { /* the Dialer opens empty */ } }}><Phone size={16} color="var(--violet)" aria-hidden="true" />Call</Link>}
        <SplitClose label="Close this call" onClose={close} />
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2"><Result value={value} />{!hidden && <PhoneNumber value={call.number} copy />}</div>
      {call.hasRecording ? <Player callId={call.id} seconds={call.seconds} label={`the call with ${call.contact}`} />
        : <p className="mute m-0">{call.result === 'connected' && !limits.callTools ? <>Calls are recorded when you are on a plan. <Link href="/v2/billing" className="link">See plans</Link></> : call.result === 'connected' ? <>This call was not recorded. Calls over 30 seconds are kept when recording is on. <Link href="/v2/settings" className="link">Recording settings</Link></> : value === 'message_taken' ? 'Your receptionist answered and took this message.' : 'Nobody spoke, so there is nothing to play.'}</p>}
      {call.hasRecording && !call.transcript && !limits.transcripts && <p className="mute m-0">Transcripts and summaries are part of the {plansWith('transcripts')} plans. <Link href="/v2/billing" className="link">See plans</Link></p>}
      {call.summary && <div><h3 className="h15">Summary</h3><p className="d-text">{call.summary}</p></div>}
      {call.notes && <div><h3 className="h15">{by ? `${by}’s notes` : 'Your notes'}</h3><p className="d-text whitespace-pre-line">{call.notes}</p></div>}
      {lines.length > 0 && (
        <div className="d-script">
          <div className="flex items-center gap-3"><h3 className="h15 flex-1">Transcript</h3><div className="w-[170px]"><SearchField id="script-search" label="Find in the transcript" value={find} onChange={setFind} placeholder="Find a word" /></div></div>
          {hits.length === 0 ? <p className="mute m-0">That word was not said.</p> : hits.map((l, i) => {
            const who = l.match(/^([^:]{1,30}):\s*(.*)$/);
            return <p key={i} className="d-text">{who ? <><b style={/^(you|rep|agent|me)$/i.test(who[1]) ? { color: 'var(--violet)' } : undefined}>{who[1]}</b> {who[2]}</> : l}</p>;
          })}
        </div>
      )}
      {!hidden && !by && <PersonCard number={call.number} />}
      {!hidden && !by && <div><h3 className="h15" style={{ marginBottom: 10 }}>History</h3><LeadTimeline number={call.number} skip={call.id} write empty="This is the only time you were in touch." /></div>}
    </>
  );
}
