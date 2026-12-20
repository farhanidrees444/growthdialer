'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useCalls, type CallItem } from '@/components/v2/use-calls';
import { Card, EmptyState, LoadError, PageHeader, Tabs, ago } from '@/components/v2/ui';

type Filter = 'all' | 'missed' | 'voicemail';

interface Thread { key: string; latest: CallItem; count: number; returned: boolean }

export default function InboxPage() {
  const { calls, failed, reload } = useCalls(14);
  const [filter, setFilter] = useState<Filter>('all');
  const [playing, setPlaying] = useState<{ id: string; url: string } | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);

  // One line per caller: their latest missed call or voicemail, and whether
  // a connected call with them happened afterwards.
  const threads = useMemo(() => {
    const map = new Map<string, Thread>();
    const list = calls ?? [];
    for (const c of list) {
      if (c.direction !== 'incoming' || c.result === 'connected') continue;
      const key = c.number && c.contact !== 'Hidden number' ? c.number : `hidden-${c.id}`;
      const existing = map.get(key);
      if (existing) { existing.count += 1; continue; }
      const returned = list.some((o) => o.number === c.number && o.result === 'connected' && new Date(o.at) > new Date(c.at));
      map.set(key, { key, latest: c, count: 1, returned });
    }
    return [...map.values()];
  }, [calls]);

  const shown = threads.filter((t) => filter === 'all' || t.latest.result === filter);
  const waiting = threads.filter((t) => !t.returned).length;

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

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Inbox" sub={calls ? `${waiting} ${waiting === 1 ? 'caller is' : 'callers are'} waiting for a call back.` : 'Missed calls and voicemail.'}>
        <Tabs
          label="Filter inbox"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: 'All', count: threads.length },
            { value: 'missed', label: 'Missed', count: threads.filter((t) => t.latest.result === 'missed').length },
            { value: 'voicemail', label: 'Voicemail', count: threads.filter((t) => t.latest.result === 'voicemail').length },
          ]}
        />
      </PageHeader>

      {failed && !calls && <LoadError retry={() => void reload()} />}

      <Card className="overflow-x-auto">
        {calls && shown.length === 0 ? (
          <EmptyState title="Inbox is clear" text="Missed calls and voicemail from the last 14 days appear here until you call back." />
        ) : (
          <table>
            <thead><tr><th>From</th><th>Type</th><th>When</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {shown.map((t) => (
                <tr key={t.key}>
                  <td>
                    <div className="font-semibold">{t.latest.contact}</div>
                    <div className="text-[13px] text-[var(--mute)]">{t.latest.company ?? (t.count > 1 ? `${t.count} attempts` : 'First attempt')}</div>
                  </td>
                  <td className="font-semibold" style={{ color: t.latest.result === 'voicemail' ? 'var(--wait)' : 'var(--bad)' }}>
                    {t.latest.result === 'voicemail' ? 'Voicemail' : 'Missed call'}
                  </td>
                  <td>{ago(t.latest.at)}</td>
                  <td style={{ color: t.returned ? 'var(--ok)' : 'var(--ink)' }} className="font-semibold">{t.returned ? 'Called back' : 'Waiting'}</td>
                  <td>
                    <div className="flex flex-wrap justify-end gap-2">
                      {t.latest.hasRecording && (
                        playing?.id === t.latest.id
                          ? <audio controls autoPlay src={playing.url} aria-label={`Voicemail from ${t.latest.contact}`} />
                          : <button type="button" className="btn" onClick={() => void play(t.latest)}>Play voicemail</button>
                      )}
                      {t.latest.contact !== 'Hidden number' && <Link href="/dialer" className="btn btn-primary no-underline">Call back</Link>}
                    </div>
                    {audioError === t.latest.id && <div className="mt-1 text-right text-[13px] text-[var(--bad)]">The voicemail could not be loaded.</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {!calls && !failed && <div className="px-5 py-10 text-center text-sm text-[var(--mute)]">Loading inbox…</div>}
      </Card>
    </div>
  );
}
