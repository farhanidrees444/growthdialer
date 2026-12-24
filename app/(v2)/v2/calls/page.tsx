'use client';

import { Fragment, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Download, ArrowUpDown, ChevronLeft, History, Phone, PhoneIncoming, PhoneOutgoing, Play } from 'lucide-react';
import { formatDuration } from '@/lib/v2/call-view';
import { useCalls, type CallItem } from '@/components/v2/use-calls';
import { Avatar, LoadError, PageHeader, SearchField, Tabs, dayTime } from '@/components/v2/ui';
import { Select } from '@/components/v2/controls';
import { PhoneNumber } from '@/components/v2/phone-number';
import { Player } from '@/components/v2/player';
import { Result, resultOf } from '@/components/v2/lead';
import { phoneInfo } from '@/lib/v2/phone-info';
import { useSaved } from '@/components/v2/saved';
import { saveCsv } from '@/components/v2/save-csv';
import { isTyping, keysBlocked, useNav } from '@/components/v2/nav-context';
import { plansWith } from '@/lib/v2/plan';

type Filter = 'all' | 'incoming' | 'outgoing' | 'connected' | 'recorded';
type Sort = 'newest' | 'oldest' | 'longest';
const isNumber = (v: string) => /^\+\d{7,15}$/.test(v);

export default function CallsPage() {
  const [days, setDays] = useSaved<'14' | '30' | '90'>('gd_v2_calls_days', '14', ['14', '30', '90']);
  const { calls, failed, reload } = useCalls(Number(days));
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useSaved<Sort>('gd_v2_calls_sort', 'newest', ['newest', 'oldest', 'longest']);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [cursor, setCursor] = useState(0);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = (calls ?? []).filter((c) => {
      if (filter === 'incoming' && c.direction !== 'incoming') return false;
      if (filter === 'outgoing' && c.direction !== 'outgoing') return false;
      if (filter === 'connected' && c.result !== 'connected') return false;
      if (filter === 'recorded' && !c.hasRecording) return false;
      if (!q) return true;
      return `${c.contact} ${c.company ?? ''} ${c.number ?? ''}`.toLowerCase().includes(q);
    });
    const time = (iso: string) => new Date(iso).getTime();
    return [...list].sort((a, b) =>
      sort === 'longest' ? b.seconds - a.seconds : sort === 'oldest' ? time(a.at) - time(b.at) : time(b.at) - time(a.at));
  }, [calls, filter, sort, query]);

  const [onPhone, setOnPhone] = useState(false);
  // Home and Reports open this page on one call, or on the calls behind a number.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const show = params.get('show'), id = params.get('call');
    queueMicrotask(() => {
      if (show && ['incoming', 'outgoing', 'connected', 'recorded'].includes(show)) setFilter(show as Filter);
      if (id) { setOpen(id); setOnPhone(true); }
    });
  }, []);

  // Keys: / search, J and K move, Enter opens the call.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target) || keysBlocked()) return;
      const k = e.key.toLowerCase();
      if (k === '/') { e.preventDefault(); document.getElementById('call-search')?.focus(); }
      else if (k === 'j' || k === 'arrowdown') { e.preventDefault(); const n = Math.min(Math.min(shown.length, 200) - 1, cursor + 1); setCursor(n); setOpen(shown[n]?.id ?? null); }
      else if (k === 'k' || k === 'arrowup') { e.preventDefault(); const n = Math.max(0, cursor - 1); setCursor(n); setOpen(shown[n]?.id ?? null); }
      else if (k === 'enter' && shown[cursor]) { e.preventDefault(); setOpen(shown[cursor].id); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  useEffect(() => { document.querySelector('[data-cursor=true]')?.scrollIntoView({ block: 'nearest' }); }, [cursor]);

  const shownRows = shown.slice(0, 200);
  const current = (open ? shown.find((c) => c.id === open) : null) ?? shownRows[0] ?? null;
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
      <PageHeader title="Calls" sub={calls ? `${calls.length.toLocaleString()} in the last ${days} days` : ''}>
        <Select label="Period" value={days} onChange={(v) => setDays(v as '14' | '30' | '90')} options={[{ value: '14', label: 'Last 14 days' }, { value: '30', label: 'Last 30 days' }, { value: '90', label: 'Last 90 days' }]} />
        {shown.length > 0 && <button type="button" className="btn" onClick={() => saveCsv('GrowthDialer calls', ['When', 'Who', 'Company', 'Number', 'Direction', 'Result', 'Outcome', 'Seconds', 'Summary', 'Notes'], shown.map((c) => [c.at, c.contact, c.company, c.number, c.direction, c.result.replace(/_/g, ' '), c.disposition?.replace(/_/g, ' '), c.seconds, c.summary, c.notes]))}><Download size={15} aria-hidden="true" />Export</button>}
      </PageHeader>
      {failed && !calls ? <div className="q-scroll bleed bleed-pad"><div className="py-4"><LoadError retry={() => void reload()} /></div></div> : (
        <div className="split split-wide bleed" data-open={onPhone}>
          <section className="split-list" aria-label="Calls">
            <div className="q-tools">
              <Tabs
                label="Filter calls" value={filter} onChange={(v) => { setFilter(v); setCursor(0); setOpen(null); }}
                options={[
                  { value: 'all', label: 'All' }, { value: 'outgoing', label: 'Outgoing' }, { value: 'incoming', label: 'Incoming' },
                  { value: 'connected', label: 'Connected' }, { value: 'recorded', label: 'Recorded' },
                ]}
              />
              <div className="min-w-[110px] flex-1 lg:max-w-[180px] lg:ml-auto"><SearchField id="call-search" label="Find a call" value={query} onChange={setQuery} placeholder="Find a call" /></div>
              <Select label="Sort calls" value={sort} onChange={(v) => setSort(v as Sort)} icon={<ArrowUpDown size={15} aria-hidden="true" />} className="no-chev" options={[{ value: 'newest', label: 'Newest' }, { value: 'oldest', label: 'Oldest' }, { value: 'longest', label: 'Longest' }]} />
            </div>
            <div className="split-scroll">
              {calls && shown.length === 0 ? (
                <div className="empty" style={{ padding: '64px 24px' }}>
                  <span className="empty-pic"><History size={26} aria-hidden="true" /></span>
                  <h2>{query || filter !== 'all' ? 'No call matches' : 'No calls yet'}</h2>
                  <p>{query || filter !== 'all' ? 'Try another name, number or tab.' : 'They appear here as soon as a call ends.'}</p>
                  {query || filter !== 'all' ? <button type="button" className="btn" onClick={() => { setQuery(''); setFilter('all'); }}>Show all calls</button> : <Link href="/v2/dialer" className="btn btn-lg btn-primary no-underline">Open the Dialer</Link>}
                </div>
              ) : (
                <table className="q q-calls">
                  <thead><tr><th scope="col" className="c-who">Who</th><th scope="col" className="c-res" style={{ width: '26%' }}>Result</th><th scope="col" className="c-len" style={{ width: 70 }}>Length</th><th scope="col" style={{ width: 124 }}>When</th></tr></thead>
                  <tbody>
                    {!calls ? Array.from({ length: 12 }, (_, i) => <tr key={i} aria-hidden="true"><th className="c-who"><div className="who"><span className="skel" style={{ width: 28, height: 28, borderRadius: '50%' }} /><span className="skel" style={{ width: 90 + ((i * 37) % 60), height: 12 }} /></div></th><td className="c-res"><span className="skel" style={{ width: '70%', height: 12 }} /></td><td className="c-len" /><td /></tr>)
                      : shownRows.map((c, i) => {
                        const day = dayOf(c.at);
                        const head = sort !== 'longest' && (i === 0 || dayOf(shownRows[i - 1].at) !== day);
                        const missed = c.result === 'missed';
                        const Way = c.direction === 'incoming' ? PhoneIncoming : PhoneOutgoing;
                        return (
                          <Fragment key={c.id}>
                            {head && <tr className="grp"><td colSpan={4}><div>{day}<span className="num">{perDay.get(day)}</span></div></td></tr>}
                            <tr data-lead data-on={current?.id === c.id} data-cursor={i === cursor} onClick={() => { setCursor(i); setOpen(c.id); setOnPhone(true); }}>
                              <th scope="row" className="c-who"><div className="who" data-number={isNumber(c.contact)} style={{ gap: 12 }}><Way size={15} color={missed ? 'var(--bad)' : '#7a7a88'} aria-label={c.direction === 'incoming' ? 'Incoming' : 'Outgoing'} /><Avatar name={c.contact} size={28} /><div className="min-w-0"><b className="block truncate">{isNumber(c.contact) ? <PhoneNumber value={c.contact} /> : c.contact}</b><small className="c-mobile"><Result value={resultOf(c)} /></small></div></div></th>
                              <td className="c-res"><Result value={resultOf(c)} /></td>
                              <td className="c-len num">{c.seconds > 0 && !missed ? formatDuration(c.seconds) : ''}</td>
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
          <section className="split-detail" aria-label="Call details">
            {current && <CallDetail key={current.id} call={current} back={() => setOnPhone(false)} />}
          </section>
        </div>
      )}
    </div>
  );
}

/** One call: listen, read what was said, see the notes. */
function CallDetail({ call, back }: { call: CallItem; back: () => void }) {
  const [find, setFind] = useState('');
  const lines = useMemo(() => (call.transcript ?? '').split(/\n+/).map((t) => t.trim()).filter(Boolean), [call.transcript]);
  const hits = find.trim() ? lines.filter((l) => l.toLowerCase().includes(find.trim().toLowerCase())) : lines;
  const value = resultOf(call);
  const { limits } = useNav();
  const hidden = call.contact === 'Hidden number' || !call.number;
  return (
    <>
      <button type="button" className="btn btn-ghost split-back" onClick={back}><ChevronLeft size={17} aria-hidden="true" />Calls</button>
      <div className="d-head">
        <Avatar name={call.contact} size={48} />
        <div className="grow">
          <h2>{isNumber(call.contact) ? phoneInfo(call.contact).text : call.contact}</h2>
          <div className="mute">{call.direction === 'incoming' ? 'They called you' : 'You called'}, {dayTime(call.at)}{call.seconds > 0 ? `, ${formatDuration(call.seconds)} long` : ''}</div>
        </div>
        {!hidden && <Link href="/v2/dialer" className="btn btn-lg no-underline" onClick={() => { try { sessionStorage.setItem('gd_v2_dial_number', call.number ?? ''); } catch { /* the Dialer opens empty */ } }}><Phone size={16} color="var(--violet)" aria-hidden="true" />Call</Link>}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2"><Result value={value} />{!hidden && <PhoneNumber value={call.number} copy />}</div>
      {call.hasRecording ? <Player callId={call.id} seconds={call.seconds} label={`the call with ${call.contact}`} />
        : <p className="mute m-0">{call.result === 'connected' ? <>This call was not recorded. Calls over 30 seconds are kept when recording is on. <Link href="/v2/settings" className="link">Recording settings</Link></> : value === 'message_taken' ? 'Your receptionist answered and took this message.' : 'Nobody spoke, so there is nothing to play.'}</p>}
      {call.hasRecording && !call.transcript && !limits.transcripts && <p className="mute m-0">Transcripts and summaries are part of the {plansWith('transcripts')} plans. <Link href="/v2/billing" className="link">See plans</Link></p>}
      {call.summary && <div><h3 className="h15">Summary</h3><p className="d-text">{call.summary}</p></div>}
      {call.notes && <div><h3 className="h15">Your notes</h3><p className="d-text whitespace-pre-line">{call.notes}</p></div>}
      {lines.length > 0 && (
        <div className="d-script">
          <div className="flex items-center gap-3"><h3 className="h15 flex-1">Transcript</h3><div className="w-[170px]"><SearchField id="script-search" label="Find in the transcript" value={find} onChange={setFind} placeholder="Find a word" /></div></div>
          {hits.length === 0 ? <p className="mute m-0">That word was not said.</p> : hits.map((l, i) => {
            const who = l.match(/^([^:]{1,30}):\s*(.*)$/);
            return <p key={i} className="d-text">{who ? <><b style={/^(you|rep|agent|me)$/i.test(who[1]) ? { color: 'var(--violet)' } : undefined}>{who[1]}</b> {who[2]}</> : l}</p>;
          })}
        </div>
      )}
    </>
  );
}
