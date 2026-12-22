'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Phone, PhoneIncoming, PhoneOutgoing, Play } from 'lucide-react';
import { formatDuration } from '@/lib/v2/call-view';
import { useCalls, type CallItem } from '@/components/v2/use-calls';
import {
  Avatar, Badge, Card, Drawer, EmptyState, LoadError, PageHeader, RESULT_STYLE, SearchField, SkeletonRows, Tabs, dayTime, dispositionLabel, type Tone,
} from '@/components/v2/ui';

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

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Activity" sub="Every call from the last 14 days, once, with its recording and summary." />

      <div className="toolbar">
        <Tabs
          label="Filter calls"
          value={filter}
          onChange={setFilter}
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
      </div>

      {failed && !calls && <LoadError retry={() => void reload()} />}

      <Card className="overflow-x-auto">
        {!calls && !failed ? <SkeletonRows cols={5} /> : calls && shown.length === 0 ? (
          <EmptyState title="No calls here yet" text={query ? 'No call matches your search.' : 'Calls you make and receive appear here as soon as they end.'} />
        ) : (
          <table>
            <thead><tr><th>Contact</th><th>Direction</th><th>Result</th><th>Length</th><th>When</th><th><span className="sr-only">Details</span></th></tr></thead>
            <tbody>
              {shown.slice(0, 200).map((c) => {
                const disp = dispositionLabel(c.disposition);
                return (
                  <tr key={c.id} className={`row row-click ${open === c.id ? 'row-on' : ''}`} onClick={() => setOpen(c.id)}>
                    <td>
                      <div className="flex items-center gap-3">
                        <Avatar name={c.contact} />
                        <div className="min-w-0">
                          <div className="truncate font-semibold">{c.contact}</div>
                          {c.company && <div className="truncate text-[13px] text-[var(--mute)]">{c.company}</div>}
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className="inline-flex items-center gap-2 whitespace-nowrap text-[var(--mute)]">
                        {c.direction === 'incoming' ? <PhoneIncoming size={16} aria-hidden="true" /> : <PhoneOutgoing size={16} aria-hidden="true" />}
                        {c.direction === 'incoming' ? 'Incoming' : 'Outgoing'}
                      </span>
                    </td>
                    <td>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={RESULT_TONE[c.result] ?? 'mute'}>{RESULT_STYLE[c.result].label}</Badge>
                        {disp && <Badge tone="accent">{disp}</Badge>}
                      </div>
                    </td>
                    <td className="num">{c.result === 'connected' ? formatDuration(c.seconds) : '—'}</td>
                    <td className="num whitespace-nowrap text-[var(--mute)]">{dayTime(c.at)}</td>
                    <td>
                      <div className="row-actions">
                        <button type="button" className="btn btn-sm quiet" onClick={(e) => { e.stopPropagation(); setOpen(c.id); }}>
                          {c.hasRecording ? <><Play size={14} aria-hidden="true" />Listen</> : 'Details'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>

      <Drawer
        open={Boolean(current)}
        onClose={() => setOpen(null)}
        title={current?.contact ?? ''}
        sub={current ? `${current.direction === 'incoming' ? 'Incoming' : 'Outgoing'} · ${dayTime(current.at)}${current.result === 'connected' ? ` · ${formatDuration(current.seconds)}` : ''}` : undefined}
      >
        {current && (
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={RESULT_TONE[current.result] ?? 'mute'}>{RESULT_STYLE[current.result].label}</Badge>
              {dispositionLabel(current.disposition) && <Badge tone="accent">{dispositionLabel(current.disposition)}</Badge>}
              {current.number && <span className="num text-sm text-[var(--mute)]">{current.number}</span>}
            </div>
            {current.number && current.contact !== 'Hidden number' && (
              <Link
                href="/v2/dialer"
                className="btn btn-sm btn-primary w-fit no-underline"
                onClick={() => { try { sessionStorage.setItem('gd_v2_dial_number', current.number ?? ''); } catch { /* the Dialer opens empty */ } }}
              >
                <Phone size={14} aria-hidden="true" />Call {current.direction === 'incoming' ? 'back' : 'again'}
              </Link>
            )}
            <Detail key={current.id} call={current} />
          </div>
        )}
      </Drawer>
    </div>
  );
}
