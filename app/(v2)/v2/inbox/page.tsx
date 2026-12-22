'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Phone, Play, PhoneMissed, Voicemail } from 'lucide-react';
import { useCalls, type CallItem } from '@/components/v2/use-calls';
import { inboxThreads } from '@/lib/v2/inbox-view';
import { Avatar, Badge, LoadError, PageHeader, SearchField, Tabs, ago } from '@/components/v2/ui';
import { ListPage, NextStep } from '@/components/v2/templates';
import { isTyping, keysBlocked } from '@/components/v2/nav-context';

type Filter = 'waiting' | 'all' | 'missed' | 'voicemail' | 'done';
type Sort = 'newest' | 'oldest' | 'attempts';

export default function InboxPage() {
  const router = useRouter();
  const { calls, failed, reload } = useCalls(14);
  const [filter, setFilter] = useState<Filter>('waiting');
  const [sort, setSort] = useState<Sort>('newest');
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState<{ id: string; url: string } | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);

  // One line per caller: their latest missed call or voicemail, and whether
  // a connected call with them happened afterwards.
  const threads = useMemo(() => inboxThreads(calls ?? []), [calls]);
  const waiting = threads.filter((t) => !t.returned).length;

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = threads.filter((t) => {
      if (filter === 'waiting' && t.returned) return false;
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

  const play = async (call: CallItem) => {
    setAudioError(null);
    try {
      const res = await fetch(`/api/recordings/${call.id}/playback`, { credentials: 'same-origin' });
      const data = (await res.json()) as { playback_url?: string };
      if (!res.ok || !data.playback_url) throw new Error('no audio');
      setPlaying({ id: call.id, url: data.playback_url });
    } catch {
      setAudioError(call.id);
    }
  };
  const callBack = (call: CallItem) => {
    if (call.contact === 'Hidden number' || !call.number) return;
    try { sessionStorage.setItem('gd_v2_dial_number', call.number); } catch { /* the Dialer opens empty */ }
    router.push('/v2/dialer');
  };
  const first = shown.find((t) => t.latest.contact !== 'Hidden number' && t.latest.number)?.latest ?? null;

  // Keys: / search, J and K move, C or Enter calls back, P plays the voicemail.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target) || keysBlocked()) return;
      const k = e.key.toLowerCase();
      const row = shown[cursor]?.latest;
      if (k === '/') { e.preventDefault(); document.getElementById('inbox-search')?.focus(); }
      else if (k === 'j' || k === 'arrowdown') { e.preventDefault(); setCursor((c) => Math.min(shown.length - 1, c + 1)); }
      else if (k === 'k' || k === 'arrowup') { e.preventDefault(); setCursor((c) => Math.max(0, c - 1)); }
      else if ((k === 'c' || k === 'enter') && row) { e.preventDefault(); callBack(row); }
      else if (k === 'p' && row?.hasRecording) { e.preventDefault(); void play(row); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  useEffect(() => { document.querySelector('[data-cursor=true]')?.scrollIntoView({ block: 'nearest' }); }, [cursor]);

  const header = (
    <PageHeader title="Inbox" sub={calls ? `${waiting} ${waiting === 1 ? 'caller is' : 'callers are'} waiting for a call back` : ''}>
      {first && <button type="button" className="btn btn-primary" onClick={() => callBack(first)}><Phone size={15} aria-hidden="true" />Call back the first</button>}
    </PageHeader>
  );
  const toolbar = (
    <>
      <Tabs
        label="Filter inbox" value={filter} onChange={(v) => { setFilter(v); setCursor(0); }}
        options={[
          { value: 'waiting', label: 'Waiting', count: waiting },
          { value: 'missed', label: 'Missed', count: threads.filter((t) => t.latest.result === 'missed').length },
          { value: 'voicemail', label: 'Voicemail', count: threads.filter((t) => t.latest.result === 'voicemail').length },
          { value: 'done', label: 'Called back', count: threads.length - waiting },
          { value: 'all', label: 'All', count: threads.length },
        ]}
      />
      <div className="flex-1" />
      <SearchField id="inbox-search" label="Search inbox" value={query} onChange={setQuery} placeholder="Search name or number" />
      <label className="sr-only" htmlFor="inbox-sort">Sort inbox</label>
      <select id="inbox-sort" className="field" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
        <option value="newest">Newest first</option>
        <option value="oldest">Oldest first</option>
        <option value="attempts">Most attempts</option>
      </select>
    </>
  );

  return (
    <ListPage header={header} toolbar={toolbar}>
      {failed && !calls ? <div className="bleed-pad py-4"><LoadError retry={() => void reload()} /></div> : (
        <>
          <div className="grow-row grow-head inbox-cols" role="row">
            <span>From</span><span className="c-type">Type</span><span className="c-when">When</span><span className="c-status">Status</span><span />
          </div>
          {!calls ? Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="grow-row inbox-cols"><span className="skel" style={{ height: 14, width: `${45 + (i % 3) * 15}%` }} /><span className="skel c-type" style={{ height: 14, width: '70%' }} /><span className="c-when" /><span className="c-status" /><span /></div>
          )) : shown.length === 0 ? (
            <div className="bleed-pad">
              <NextStep text={query ? 'Nothing matches. Try another name or number.' : filter === 'waiting' ? 'Nobody is waiting. Missed calls and voicemail show here until you call back.' : 'Nothing here in the last 14 days.'}>
                {query ? <button type="button" className="btn" onClick={() => setQuery('')}>Clear search</button> : null}
              </NextStep>
            </div>
          ) : shown.map((t, i) => {
            const c = t.latest;
            const reachable = c.contact !== 'Hidden number' && Boolean(c.number);
            return (
              <div key={t.key} role="row" className="grow-row grow-item inbox-cols" data-cursor={i === cursor} onClick={() => setCursor(i)} style={{ cursor: 'default' }}>
                <div className="flex min-w-0 items-center gap-3 py-2">
                  <Avatar name={c.contact} />
                  <div className="min-w-0">
                    <div className="cell font-semibold">{c.contact}</div>
                    <div className="cell text-[13px] text-[var(--mute)]">
                      <span className="only-narrow">{c.result === 'voicemail' ? 'Voicemail' : 'Missed call'}, {ago(c.at).toLowerCase()}{t.count > 1 ? ', ' : ''}</span>
                      {t.count > 1 ? `${t.count} attempts` : <span className="only-wide">First attempt</span>}
                    </div>
                  </div>
                </div>
                <div className="c-type cell">
                  <span className="inline-flex items-center gap-2" style={{ color: c.result === 'voicemail' ? 'var(--wait)' : 'var(--bad)' }}>
                    {c.result === 'voicemail' ? <Voicemail size={16} aria-hidden="true" /> : <PhoneMissed size={16} aria-hidden="true" />}
                    {c.result === 'voicemail' ? 'Voicemail' : 'Missed call'}
                  </span>
                </div>
                <div className="c-when cell text-[var(--mute)]">{ago(c.at)}</div>
                <div className="c-status">{t.returned ? <Badge tone="ok">Called back</Badge> : <Badge tone="wait">Waiting</Badge>}</div>
                <div>
                  <div className="row-actions">
                    {c.hasRecording && (
                      playing?.id === c.id
                        ? <audio controls autoPlay src={playing.url} aria-label={`Voicemail from ${c.contact}`} style={{ height: 34, maxWidth: 220 }} />
                        : <button type="button" className="btn btn-sm" aria-label={`Play the voicemail from ${c.contact}`} onClick={() => void play(c)}><Play size={14} aria-hidden="true" /><span className="only-wide">Play</span></button>
                    )}
                    {reachable && <button type="button" className="btn btn-sm" aria-label={`Call back ${c.contact}`} onClick={() => callBack(c)}><Phone size={14} aria-hidden="true" /><span className="only-wide">Call back</span></button>}
                  </div>
                  {audioError === c.id && <div className="mt-1 text-right text-[13px] text-[var(--bad)]">The voicemail could not be loaded.</div>}
                </div>
              </div>
            );
          })}
        </>
      )}
    </ListPage>
  );
}
