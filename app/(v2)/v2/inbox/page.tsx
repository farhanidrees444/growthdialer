'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Phone, Play, Voicemail, PhoneMissed } from 'lucide-react';
import { useCalls, type CallItem } from '@/components/v2/use-calls';
import { inboxThreads } from '@/lib/v2/inbox-view';
import { Avatar, Badge, Card, EmptyState, LoadError, PageHeader, SearchField, SkeletonRows, Tabs, ago } from '@/components/v2/ui';

type Filter = 'waiting' | 'all' | 'missed' | 'voicemail' | 'done';
type Sort = 'newest' | 'oldest' | 'attempts';

export default function InboxPage() {
  const { calls, failed, reload } = useCalls(14);
  const [filter, setFilter] = useState<Filter>('waiting');
  const [sort, setSort] = useState<Sort>('newest');
  const [query, setQuery] = useState('');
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

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Inbox" sub={calls ? `${waiting} ${waiting === 1 ? 'caller is' : 'callers are'} waiting for a call back.` : 'Missed calls and voicemail.'} />

      <div className="toolbar">
        <Tabs
          label="Filter inbox"
          value={filter}
          onChange={setFilter}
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
      </div>

      {failed && !calls && <LoadError retry={() => void reload()} />}

      <Card className="overflow-x-auto">
        {!calls && !failed ? <SkeletonRows cols={5} /> : calls && shown.length === 0 ? (
          <EmptyState
            title={query ? 'Nothing matches your search' : filter === 'waiting' ? 'Nobody is waiting' : 'Nothing here'}
            text={query ? 'Try a different name or number.' : 'Missed calls and voicemail from the last 14 days appear here until you call back.'}
          />
        ) : (
          <table>
            <thead><tr><th>From</th><th>Type</th><th>When</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {shown.map((t) => (
                <tr key={t.key} className="row">
                  <td>
                    <div className="flex items-center gap-3">
                      <Avatar name={t.latest.contact} />
                      <div className="min-w-0">
                        <div className="truncate font-semibold">{t.latest.contact}</div>
                        <div className="text-[13px] text-[var(--mute)]">{t.latest.company ?? (t.count > 1 ? `${t.count} attempts` : 'First attempt')}</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className="inline-flex items-center gap-2 whitespace-nowrap font-medium" style={{ color: t.latest.result === 'voicemail' ? 'var(--wait)' : 'var(--bad)' }}>
                      {t.latest.result === 'voicemail' ? <Voicemail size={16} aria-hidden="true" /> : <PhoneMissed size={16} aria-hidden="true" />}
                      {t.latest.result === 'voicemail' ? 'Voicemail' : 'Missed call'}
                    </span>
                  </td>
                  <td className="whitespace-nowrap text-[var(--mute)]">{ago(t.latest.at)}</td>
                  <td>{t.returned ? <Badge tone="ok">Called back</Badge> : <Badge tone="wait">Waiting</Badge>}</td>
                  <td>
                    <div className="row-actions">
                      {t.latest.hasRecording && (
                        playing?.id === t.latest.id
                          ? <audio controls autoPlay src={playing.url} aria-label={`Voicemail from ${t.latest.contact}`} />
                          : <button type="button" className="btn btn-sm" onClick={() => void play(t.latest)}><Play size={14} aria-hidden="true" />Play</button>
                      )}
                      {t.latest.contact !== 'Hidden number' && t.latest.number && (
                        <Link
                          href="/v2/dialer"
                          className="btn btn-sm btn-primary no-underline"
                          onClick={() => { try { sessionStorage.setItem('gd_v2_dial_number', t.latest.number ?? ''); } catch { /* the Dialer opens empty */ } }}
                        >
                          <Phone size={14} aria-hidden="true" />Call back
                        </Link>
                      )}
                    </div>
                    {audioError === t.latest.id && <div className="mt-1 text-right text-[13px] text-[var(--bad)]">The voicemail could not be loaded.</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
