'use client';

import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { formatDuration } from '@/lib/v2/call-view';
import { useCalls, type CallItem } from '@/components/v2/use-calls';
import {
  Card, EmptyState, LoadError, PageHeader, RESULT_STYLE, Tabs, dayTime, dispositionLabel,
} from '@/components/v2/ui';

type Filter = 'all' | 'incoming' | 'outgoing' | 'connected' | 'recorded';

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
    <div className="flex flex-col gap-4 bg-[var(--bg)] px-5 py-4 text-sm">
      {call.hasRecording ? (
        url ? (
          <audio controls autoPlay src={url} className="w-full max-w-xl" aria-label={`Recording of the call with ${call.contact}`} />
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="btn" onClick={() => void loadAudio()} disabled={audioState === 'loading'}>
              {audioState === 'loading' ? 'Loading recording…' : 'Play recording'}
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
    return (calls ?? []).filter((c) => {
      if (filter === 'incoming' && c.direction !== 'incoming') return false;
      if (filter === 'outgoing' && c.direction !== 'outgoing') return false;
      if (filter === 'connected' && c.result !== 'connected') return false;
      if (filter === 'recorded' && !c.hasRecording) return false;
      if (!q) return true;
      return `${c.contact} ${c.company ?? ''} ${c.number ?? ''}`.toLowerCase().includes(q);
    });
  }, [calls, filter, query]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Activity" sub="Every call from the last 14 days, once, with its recording and summary.">
        <label className="sr-only" htmlFor="call-search">Search calls</label>
        <input
          id="call-search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name, company or number"
          className="min-h-11 w-full max-w-xs rounded-lg border border-[var(--line)] bg-white px-3 text-sm"
        />
      </PageHeader>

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

      {failed && !calls && <LoadError retry={() => void reload()} />}

      <Card className="overflow-x-auto">
        {calls && shown.length === 0 ? (
          <EmptyState title="No calls here yet" text={query ? 'No call matches your search.' : 'Calls you make and receive appear here as soon as they end.'} />
        ) : (
          <table>
            <thead><tr><th>Contact</th><th>Direction</th><th>Result</th><th>Length</th><th>When</th><th><span className="sr-only">Details</span></th></tr></thead>
            <tbody>
              {(calls ? shown.slice(0, 200) : []).map((c) => {
                const style = RESULT_STYLE[c.result];
                const disp = dispositionLabel(c.disposition);
                const isOpen = open === c.id;
                return [
                  <tr key={c.id}>
                    <td><div className="font-semibold">{c.contact}</div>{c.company && <div className="text-[13px] text-[var(--mute)]">{c.company}</div>}</td>
                    <td>{c.direction === 'incoming' ? 'Incoming' : 'Outgoing'}</td>
                    <td className="font-semibold" style={{ color: style.color }}>{style.label}{disp ? ` · ${disp}` : ''}</td>
                    <td className="num">{c.result === 'connected' ? formatDuration(c.seconds) : '—'}</td>
                    <td className="num">{dayTime(c.at)}</td>
                    <td className="text-right">
                      <button type="button" className="btn" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : c.id)}>
                        {isOpen ? 'Close' : c.hasRecording ? 'Listen' : 'Details'}
                      </button>
                    </td>
                  </tr>,
                  <AnimatePresence key={`${c.id}-detail`} initial={false}>
                    {isOpen && (
                      <tr>
                        <td colSpan={6} style={{ padding: 0 }}>
                          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.22 }} style={{ overflow: 'hidden' }}>
                            <Detail call={c} />
                          </motion.div>
                        </td>
                      </tr>
                    )}
                  </AnimatePresence>,
                ];
              })}
            </tbody>
          </table>
        )}
        {!calls && !failed && <div className="px-5 py-10 text-center text-sm text-[var(--mute)]">Loading calls…</div>}
      </Card>
    </div>
  );
}
