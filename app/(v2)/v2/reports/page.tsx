'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ChartColumn } from 'lucide-react';
import { LoadError, PageHeader, Tabs, dispositionLabel } from '@/components/v2/ui';
import { useCalls } from '@/components/v2/use-calls';
import { formatDuration, localDayHour } from '@/lib/v2/call-view';
import { summarizeRange } from '@/lib/v2/report-view';

type Range = '7' | '30' | '90';
const RANGES: Array<{ value: Range; label: string }> = [
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
];

function hourLabel(hour: number): string {
  const h = hour % 12 || 12;
  return `${h} ${hour < 12 ? 'AM' : 'PM'}`;
}

function shortDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString([], { day: 'numeric', month: 'short' });
}

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAYS_LONG = ['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays'];
const RAMP = ['#f0eefe', '#ddd3f5', '#b9a2ec', '#7c4de8', '#4b39d6'];
/** Fewer calls than this in one hour say nothing about the hour. */
const ENOUGH = 3;

export default function ReportsPage() {
  const [range, setRange] = useState<Range>('30');
  const days = Number(range);
  const { calls, failed, capped, reload } = useCalls(days);

  const report = useMemo(() => {
    if (!calls) return null;
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const toLocal = (iso: string) => localDayHour(iso, timeZone);
    const today = toLocal(new Date().toISOString()).day;
    return summarizeRange(calls, toLocal, today, days);
  }, [calls, days]);

  const dayPeak = Math.max(1, ...(report?.byDay.map((d) => d.calls) ?? [1]));
  // Show the working day; if calls were made outside it, show those hours too.
  const used = (report?.byHour ?? []).filter((h) => h.calls > 0).map((h) => h.hour);
  const from = Math.min(8, ...used), to = Math.max(17, ...used);
  const hours = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const days7 = report ? report.grid.map((_, i) => i).filter((i) => i < 5 || report.grid[i].some((c) => c.calls > 0)) : [];
  const share = (c: { calls: number; connected: number }) => Math.round((c.connected / c.calls) * 100);
  let best: { day: number; hour: number; value: number } | null = null;
  if (report) for (const d of days7) for (const h of hours) { const c = report.grid[d][h]; if (c.calls >= ENOUGH && (!best || share(c) > best.value)) best = { day: d, hour: h, value: share(c) }; }
  const top = best?.value || 1;
  const resultTotal = report?.results.reduce((sum, x) => sum + x.count, 0) ?? 0;
  const resultPeak = Math.max(1, ...(report?.results.map((x) => x.count) ?? [1]));
  const nothing = report !== null && report.outgoing === 0 && report.incoming.total === 0;
  const labelEvery = days <= 7 ? 1 : days <= 30 ? 7 : 14;

  return (
    <div className="fit" style={{ overflowY: 'auto' }}>
      <PageHeader title="Reports" sub="Times are in your local time">
        <Tabs value={range} onChange={setRange} options={RANGES} label="Report period" />
      </PageHeader>
      {failed && !calls && <div className="py-4"><LoadError retry={() => void reload()} /></div>}
      {capped && <div role="status" className="strip bleed">This period has more calls than one report can hold, so the oldest days may be incomplete. Choose a shorter period for exact numbers.</div>}

      {!report && !failed && <div className="flex flex-col gap-6 py-6"><span className="skel" style={{ height: 60 }} /><span className="skel" style={{ height: 200 }} /><span className="skel" style={{ height: 240 }} /></div>}

      {report && nothing && (
        <div className="empty">
          <span className="empty-pic"><ChartColumn size={26} aria-hidden="true" /></span>
          <h2>No calls in this period</h2><p>Make some calls from the Dialer, or choose a longer period.</p>
          <Link href="/v2/dialer" className="btn btn-lg btn-primary no-underline">Open the Dialer</Link>
        </div>
      )}

      {report && !nothing && (
        <>
          <div className="stats stats-5 bleed">
            <div><div className="n num">{report.outgoing.toLocaleString()}</div><div className="l">Calls made</div><small>{Math.round(report.outgoing / Math.max(1, report.byDay.filter((d) => d.calls > 0).length))} on a calling day</small></div>
            <div><div className="n num">{report.connected.toLocaleString()}</div><div className="l">Conversations</div><small>{report.connectRate}% picked up</small></div>
            <div><div className="n num">{formatDuration(report.talkSeconds)}</div><div className="l">Talk time</div><small>{formatDuration(report.avgTalkSeconds)} average</small></div>
            <div><div className="n num">{report.meetings.toLocaleString()}</div><div className="l">Meetings booked</div>{report.meetings > 0 && <small>1 in {Math.max(1, Math.round(report.connected / report.meetings))} conversations</small>}</div>
            <div><div className="n num">{report.incoming.total ? `${Math.round((report.incoming.answered / report.incoming.total) * 100)}%` : '0'}</div><div className="l">Incoming answered</div><small>{report.incoming.answered} of {report.incoming.total}</small></div>
          </div>

          <section className="r-part bleed">
            <div className="block-head"><h2>Calls per day</h2><span className="flex gap-4"><span className="key v">Picked up</span><span className="key">No pickup</span></span></div>
            <div className="dbars" role="img" aria-label={`Calls made per day over the last ${days} days. ${report.outgoing} calls, ${report.connected} picked up.`} style={{ gap: days > 30 ? 2 : 6 }}>
              {report.byDay.map((d) => (
                <div key={d.day} title={`${shortDay(d.day)}: ${d.calls} calls, ${d.connected} picked up`}>
                  <u data-none={d.calls === 0} style={{ height: d.calls ? `${Math.max(3, ((d.calls - d.connected) / dayPeak) * 100)}%` : 3 }} />
                  {d.connected > 0 && <i style={{ height: `${(d.connected / dayPeak) * 100}%` }} />}
                </div>
              ))}
            </div>
            <div className="dlabels" aria-hidden="true">{report.byDay.map((d, i) => ((report.byDay.length - 1 - i) % labelEvery === 0 ? <span key={d.day} style={{ left: `${((i + 0.5) / report.byDay.length) * 100}%` }}>{shortDay(d.day)}</span> : null))}</div>
          </section>

          <div className="r-two bleed">
            <section>
              <div className="block-head"><h2>When people pick up{best && best.value > 0 && <span className="mute">{DAYS_LONG[best.day]} at {hourLabel(best.hour)} work best: {best.value}% of calls</span>}</h2></div>
              <div className="heat-scroll"><div className="heat" style={{ gridTemplateColumns: `40px repeat(${hours.length}, minmax(34px, 1fr))` }}>
                {days7.map((d) => (
                  <div key={d} style={{ display: 'contents' }}>
                    <span className="mute">{DAYS[d]}</span>
                    {hours.map((h) => {
                      const c = report.grid[d][h];
                      const enough = c.calls >= ENOUGH;
                      const level = enough ? Math.min(4, Math.floor((share(c) / top) * 4.99)) : -1;
                      return <div key={h} className="cellx num" title={`${DAYS[d]} ${hourLabel(h)}: ${c.calls} ${c.calls === 1 ? 'call' : 'calls'}, ${c.connected} picked up`} style={level >= 0 ? { background: RAMP[level], color: level >= 3 ? '#fff' : '#2e1065' } : undefined}>{enough ? share(c) : ''}</div>;
                    })}
                  </div>
                ))}
                <span />{hours.map((h) => <span key={h} className="mute" style={{ textAlign: 'center' }}>{hours.length > 12 ? (h % 2 === 0 ? hourLabel(h).replace(' ', '').toLowerCase() : '') : hourLabel(h)}</span>)}
              </div></div>
              <p className="mute" style={{ margin: '12px 0 0', fontSize: 12 }}>Percent of calls picked up. An hour needs at least {ENOUGH} calls before it shows a number.</p>
            </section>
            <section>
              <div className="block-head"><h2>How calls ended<span className="mute">{resultTotal} {resultTotal === 1 ? 'result' : 'results'}</span></h2></div>
              {report.results.length === 0 ? <p className="mute m-0">No call has a result yet. Pick one in the Dialer when a call ends.</p> : report.results.map((x) => (
                <div key={x.key} className="rrow">
                  <span>{dispositionLabel(x.key) ?? x.key.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())}</span>
                  <div><i style={{ width: `${(x.count / resultPeak) * 100}%`, background: x.key === 'interested' || x.key === 'meeting_booked' ? 'var(--violet)' : undefined }} /></div>
                  <b className="num">{x.count.toLocaleString()}</b>
                </div>
              ))}
              {report.incoming.total > 0 && (
                <>
                  <div className="block-head" style={{ marginTop: 24 }}><h2>Incoming calls<span className="mute">{report.incoming.total}</span></h2></div>
                  {([['Answered', report.incoming.answered, 'var(--ok)'], ['Voicemail', report.incoming.voicemail, 'var(--wait)'], ['Missed', report.incoming.missed, 'var(--bad)']] as Array<[string, number, string]>).map(([label, n, color]) => (
                    <div key={label} className="rrow"><span>{label}</span><div><i style={{ width: `${(n / report.incoming.total) * 100}%`, background: color }} /></div><b className="num">{n}</b></div>
                  ))}
                </>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
