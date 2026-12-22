'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Phone, PhoneIncoming, PhoneOutgoing, Play } from 'lucide-react';
import { formatDuration } from '@/lib/v2/call-view';
import { useCalls, type CallItem } from '@/components/v2/use-calls';
import {
  Avatar, Badge, Drawer, LoadError, PageHeader, RESULT_STYLE, SearchField, Tabs, dayTime, dispositionLabel, type Tone,
} from '@/components/v2/ui';
import { ListPage, NextStep } from '@/components/v2/templates';
import { isTyping, keysBlocked } from '@/components/v2/nav-context';

type Filter = 'all' | 'incoming' | 'outgoing' | 'connected' | 'recorded';
type Sort = 'newest' | 'oldest' | 'longest';
const RESULT_TONE: Record<string, Tone> = { connected: 'ok', missed: 'bad', voicemail: 'wait', no_answer: 'mute' };

function Detail({ call }: { call: CallItem }) {
  const [url, setUrl] = useState<string | null>(null);
  const [audioState, setAudioState] = useState<'idle' | 'loading' | 'failed'>('idle');

  const loadAudio = async () => {
    setAudioState('loading');
    try {
      const res = await fetch(`/api/recordings/${call.id}/playback`, { credentials: 'same-origin' });
      const data = (await res.json()) as { playback_url?: string };
      if (!res.ok || !data.playback_url) throw new Error('no audio');
      setUrl(data.playback_url);
      setAudioState('idle');
    } catch {
      setAudioState('failed');
    }
  };

  return (
    <div className="flex flex-col gap-5 text-sm">
      {call.hasRecording ? (
        url ? (
          <audio controls autoPlay src={url} className="w-full" aria-label={`Recording of the call with ${call.contact}`} />
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="btn btn-sm" onClick={() => void loadAudio()} disabled={audioState === 'loading'}>
              <Play size={14} aria-hidden="true" />{audioState === 'loading' ? 'Loading recording…' : 'Play recording'}
            </button>
            {audioState === 'failed' && <span className="text-[var(--bad)]">The recording could not be loaded. Try again in a minute.</span>}
          </div>
        )
      ) : (
        <div className="text-[var(--mute)]">
          {call.result === 'connected' ? 'No recording for this call. Recordings are kept for recorded calls longer than 30 seconds.' : 'This call was not answered, so there is nothing to play.'}
        </div>
      )}
      {call.summary && (
        <div><div className="mb-1 font-semibold">Summary</div><div className="leading-relaxed">{call.summary}</div></div>
      )}
      {call.notes && (
        <div><div className="mb-1 font-semibold">Notes</div><div className="whitespace-pre-line leading-relaxed">{call.notes}</div></div>
      )}
      {call.transcript && (
        <details>
          <summary className="cursor-pointer font-semibold">Transcript</summary>
          <div className="mt-2 max-h-72 overflow-y-auto whitespace-pre-line rounded-lg border border-[var(--line)] bg-white p-3 leading-relaxed">{call.transcript}</div>
        </details>
      )}
    </div>
  );
}

export default function CallsPage() {
  const { calls, failed, reload } = useCalls(14);
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<Sort>('newest');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [cursor, setCursor] = useState(0);

  const counts = useMemo(() => {
    const list = calls ?? [];
    return {
      all: list.length,
      incoming: list.filter((c) => c.direction === 'incoming').length,
      outgoing: list.filter((c) => c.direction === 'outgoing').length,
      connected: list.filter((c) => c.result === 'connected').length,
      recorded: list.filter((c) => c.hasRecording).length,
    };
  }, [calls]);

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

  const current = open ? (calls ?? []).find((c) => c.id === open) ?? null : null;

  // Keys: / search, J and K move, Enter opens the call.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target) || keysBlocked() || open) return;
      const k = e.key.toLowerCase();
      if (k === '/') { e.preventDefault(); document.getElementById('call-search')?.focus(); }
      else if (k === 'j' || k === 'arrowdown') { e.preventDefault(); setCursor((c) => Math.min(Math.min(shown.length, 200) - 1, c + 1)); }
      else if (k === 'k' || k === 'arrowup') { e.preventDefault(); setCursor((c) => Math.max(0, c - 1)); }
      else if (k === 'enter' && shown[cursor]) { e.preventDefault(); setOpen(shown[cursor].id); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  useEffect(() => { document.querySelector('[data-cursor=true]')?.scrollIntoView({ block: 'nearest' }); }, [cursor]);

  const header = <PageHeader title="Calls" sub="Every call from the last 14 days, with its recording and summary" />;
  const toolbar = (
    <>
      <Tabs
        label="Filter calls" value={filter} onChange={(v) => { setFilter(v); setCursor(0); }}
        options={[
          { value: 'all', label: 'All', count: counts.all },
          { value: 'incoming', label: 'Incoming', count: counts.incoming },
          { value: 'outgoing', label: 'Outgoing', count: counts.outgoing },
          { value: 'connected', label: 'Connected', count: counts.connected },
          { value: 'recorded', label: 'With recording', count: counts.recorded },
        ]}
      />
      <div className="flex-1" />
      <SearchField id="call-search" label="Search calls" value={query} onChange={setQuery} placeholder="Search name, company or number" />
      <label className="sr-only" htmlFor="call-sort">Sort calls</label>
      <select id="call-sort" className="field" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
        <option value="newest">Newest first</option>
        <option value="oldest">Oldest first</option>
        <option value="longest">Longest first</option>
      </select>
    </>
  );

  return (
    <ListPage header={header} toolbar={toolbar}>
      {failed && !calls ? <div className="bleed-pad py-4"><LoadError retry={() => void reload()} /></div> : (
        <>
          <div className="grow-row grow-head calls-cols" role="row">
            <span>Contact</span><span className="c-dir">Direction</span><span>Result</span><span className="c-len">Length</span><span className="c-when">When</span>
          </div>
          {!calls ? Array.from({ length: 9 }, (_, i) => (
            <div key={i} className="grow-row calls-cols"><span className="skel" style={{ height: 14, width: `${45 + (i % 3) * 15}%` }} /><span className="c-dir" /><span className="skel" style={{ height: 14, width: '60%' }} /><span className="c-len" /><span className="c-when" /></div>
          )) : shown.length === 0 ? (
            <div className="bleed-pad">
              <NextStep text={query ? 'No call matches. Try another name or number.' : 'No calls here yet. They appear as soon as a call ends.'}>
                {query ? <button type="button" className="btn" onClick={() => setQuery('')}>Clear search</button> : <Link href="/v2/dialer" className="btn btn-primary no-underline">Open the Dialer</Link>}
              </NextStep>
            </div>
          ) : shown.slice(0, 200).map((c, i) => {
            const disp = dispositionLabel(c.disposition);
            return (
              <div key={c.id} role="row" className="grow-row grow-item calls-cols" data-on={open === c.id} data-cursor={i === cursor} onClick={() => { setCursor(i); setOpen(c.id); }}>
                <div className="flex min-w-0 items-center gap-3 py-2">
                  <Avatar name={c.contact} />
                  <div className="min-w-0">
                    <div className="cell font-semibold">{c.contact}</div>
                    {c.company && <div className="cell text-[13px] text-[var(--mute)]">{c.company}</div>}
                  </div>
                </div>
                <div className="c-dir cell text-[var(--mute)]">
                  <span className="inline-flex items-center gap-2">
                    {c.direction === 'incoming' ? <PhoneIncoming size={16} aria-hidden="true" /> : <PhoneOutgoing size={16} aria-hidden="true" />}
                    {c.direction === 'incoming' ? 'Incoming' : 'Outgoing'}
                  </span>
                </div>
                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                  <Badge tone={RESULT_TONE[c.result] ?? 'mute'}>{RESULT_STYLE[c.result].label}</Badge>
                  {disp && <Badge tone="accent">{disp}</Badge>}
                  {c.hasRecording && <Play size={14} aria-label="Has a recording" className="text-[var(--mute)]" />}
                </div>
                <div className="c-len num">{c.result === 'connected' ? formatDuration(c.seconds) : ''}</div>
                <div className="c-when cell num text-[var(--mute)]">{dayTime(c.at)}</div>
              </div>
            );
          })}
        </>
      )}

      <Drawer
        open={Boolean(current)}
        onClose={() => setOpen(null)}
        title={current?.contact ?? ''}
        sub={current ? `${current.direction === 'incoming' ? 'Incoming' : 'Outgoing'}, ${dayTime(current.at)}${current.result === 'connected' ? `, ${formatDuration(current.seconds)}` : ''}` : undefined}
      >
        {current && (
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center gap-2">
              {current.number && current.contact !== 'Hidden number' && (
                <Link
                  href="/v2/dialer"
                  className="btn btn-primary no-underline"
                  onClick={() => { try { sessionStorage.setItem('gd_v2_dial_number', current.number ?? ''); } catch { /* the Dialer opens empty */ } }}
                >
                  <Phone size={15} aria-hidden="true" />Call {current.direction === 'incoming' ? 'back' : 'again'}
                </Link>
              )}
              <Badge tone={RESULT_TONE[current.result] ?? 'mute'}>{RESULT_STYLE[current.result].label}</Badge>
              {dispositionLabel(current.disposition) && <Badge tone="accent">{dispositionLabel(current.disposition)}</Badge>}
              {current.number && <span className="num text-[var(--mute)]">{current.number}</span>}
            </div>
            <Detail key={current.id} call={current} />
          </div>
        )}
      </Drawer>
    </ListPage>
  );
}
