'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { Select } from '@/components/v2/controls';
import { useNav } from '@/components/v2/nav-context';
import { Pic } from '@/components/v2/pic';
import { useTeam, whoseOptions } from '@/components/v2/use-team';
import { LoadError, PageHeader, Tabs, dispositionLabel } from '@/components/v2/ui';
import { PhoneNumber } from '@/components/v2/phone-number';
import { listName } from '@/components/v2/lead';
import { ActivityChart, ChartKey, Delta, Funnel, Kpis } from '@/components/v2/charts';
import { useInsights, type InsightsData } from '@/components/v2/use-insights';
import { useSaved } from '@/components/v2/saved';
import { saveCsv } from '@/components/v2/save-csv';
import { formatDuration } from '@/lib/v2/call-view';
import { adviceFrom, change, rate, type Slice, type Tally } from '@/lib/v2/insights';

type Range = '7' | '30' | '90';
const RANGES: Array<{ value: Range; label: string }> = [
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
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
const RAMP = ['#f0eefe', '#dcd8fb', '#b3a9f3', '#7768eb', '#4b39d6'];
/** Fewer calls than this in one hour say nothing about the hour. */
const ENOUGH = 5;
/** And fewer than this are not enough to call it the best hour. */
const SURE = 10;

/** Numbers or places side by side: how much they were used, and how often people picked up. */
function Rank({ rows, name, first, href }: { rows: Array<Slice & { meetings?: number }>; name: (key: string) => React.ReactNode; first: string; href?: (key: string) => string }) {
  return (
    <table className="q q-rank">
      <thead><tr><th scope="col">{first}</th><th scope="col" className="n" style={{ width: 70 }}>Calls</th><th scope="col" style={{ width: '38%', paddingLeft: 28 }}>Picked up</th>{rows[0]?.meetings !== undefined && <th scope="col" className="n" style={{ width: 80 }}>Meetings</th>}</tr></thead>
      <tbody>
        {rows.map((x) => (
          <tr key={x.key}>
            <th scope="row" style={{ fontWeight: 500 }}>{href ? <Link href={href(x.key)} className="rank-link">{name(x.key)}</Link> : name(x.key)}</th>
            <td className="n num">{x.made.toLocaleString()}</td>
            <td style={{ paddingLeft: 28 }}>{x.made < ENOUGH ? <span className="mute">Too few calls to say</span> : <div className="share num"><b>{rate(x.pickups, x.made)}%</b><i aria-hidden="true"><u style={{ width: `${rate(x.pickups, x.made)}%` }} /></i></div>}</td>
            {x.meetings !== undefined && <td className="n num">{x.meetings.toLocaleString()}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function exportReport(d: InsightsData) {
  saveCsv(`GrowthDialer report ${d.days} days`, ['Day', 'Calls made', 'Picked up', 'Conversations', 'Interested', 'Meetings', 'Talk seconds', 'Incoming', 'Incoming answered'],
    d.daily.slice(-d.days).map((x) => [x.day, x.made, x.pickups, x.conversations, x.interested, x.meetings, x.talkSeconds, x.incoming, x.answered]));
}

/** Leaves out the empty days before the first call, but never shows less than a week. */
const fromFirst = (all: Slice[]) => { const at = all.findIndex((x) => x.made > 0); return at <= 0 ? all : all.slice(Math.max(0, Math.min(at, all.length - 7))); };

export default function ReportsPage() {
  const [range, setRange] = useSaved<Range>('gd_v2_report_range', '30', ['7', '30', '90']);
  const { me } = useNav();
  const { others } = useTeam(me !== null && me.role !== 'rep');
  // Whose numbers: yours, the whole team, or one colleague. The Team page opens this page on a person.
  const [person, setPerson] = useState('');
  useEffect(() => { const asked = new URLSearchParams(window.location.search).get('person') ?? ''; if (/^(team|[0-9a-f-]{36})$/i.test(asked)) queueMicrotask(() => setPerson(asked)); }, []);
  const whose = whoseOptions(others);
  const name = others.find((p) => p.userId === person)?.name ?? null;
  const { data, failed, stale, reload } = useInsights(Number(range), person);
  const report = data?.report ?? null;

  // The hours in which people may be called; the evening only once there are calls in it.
  const inHour = (h: number) => report?.grid.reduce((n, row) => n + row[h].calls, 0) ?? 0;
  const hours = report ? Array.from({ length: 13 }, (_, i) => i + 8).filter((h) => h <= 17 || inHour(h) >= ENOUGH) : [];
  const cells = report ? report.grid.flat().filter((c) => c.calls >= ENOUGH).length : 0;
  const days7 = report ? report.grid.map((_, i) => i).filter((i) => i < 5 || report.grid[i].some((c) => c.calls > 0)) : [];
  const share = (c: { calls: number; connected: number }) => Math.round((c.connected / c.calls) * 100);
  let best: { day: number; hour: number; value: number } | null = null;
  if (report) for (const d of days7) for (const h of hours) { const c = report.grid[d][h]; if (c.calls >= SURE && (!best || share(c) > best.value)) best = { day: d, hour: h, value: share(c) }; }
  const top = best?.value || 1;
  const resultPeak = Math.max(1, ...(report?.results.map((x) => x.count) ?? [1]));
  const resultTotal = report?.results.reduce((sum, x) => sum + x.count, 0) ?? 0;
  const nothing = data && data.now.made + data.now.incoming === 0;
  const vs = `the ${range} days before`;
  const delta = (pick: (t: Tally) => number) => (data ? <Delta value={change(pick(data.now), pick(data.before))} vs={vs} /> : null);
  const tips = data && !person ? adviceFrom(data) : [];
  const link = (q: Record<string, string | number>) => `/v2/calls?${new URLSearchParams({ days: range, ...(person ? { person } : {}), ...Object.fromEntries(Object.entries(q).map(([k, v]) => [k, String(v)])) })}`;

  return (
    <div className="long">
      <PageHeader title="Reports" sub={data?.capped ? 'Showing your latest 10,000 calls' : `Compared with ${vs}`}>
        {whose.length > 0 && <Select label="Whose report" value={person} onChange={setPerson} options={whose.map((o) => (o.value ? o : { ...o, label: 'Your report' }))} />}
        <Tabs label="Period" value={range} onChange={setRange} options={RANGES} />
        {data && !nothing && <button type="button" className="btn btn-lg" onClick={() => exportReport(data)}><Download size={16} aria-hidden="true" />Export</button>}
      </PageHeader>
      {failed && !data && <div className="py-4"><LoadError retry={reload} /></div>}
      {!data && !failed && <><div className="kpis bleed">{[0, 1, 2, 3, 4].map((i) => <div key={i} className="kpi"><span className="skel" style={{ height: 12, width: 80 }} /><span className="skel" style={{ height: 26, width: 64, marginTop: 10 }} /><span className="skel" style={{ height: 12, width: 100, marginTop: 14 }} /></div>)}</div><div className="rep-part"><span className="skel" style={{ height: 260, width: '100%' }} /></div></>}
      {nothing && (
        <div className="empty">
          <Pic name="chart" />
          <h2>{person ? `No calls by ${name ?? 'the team'} in this period` : 'No calls in this period'}</h2><p>{person ? 'Choose a longer period, or someone else.' : 'Make some calls from the Dialer, or choose a longer period.'}</p>
          {!person && <Link href="/v2/dialer" className="btn btn-lg btn-primary no-underline">Open the Dialer</Link>}
        </div>
      )}
      {data && report && !nothing && (
        <div className="rep hq bleed" data-stale={stale}>
          <Kpis items={[
            { label: 'Calls made', value: data.now.made.toLocaleString(), delta: delta((t) => t.made), note: `${Math.round(data.now.made / Math.max(1, report.byDay.filter((d) => d.calls > 0).length))} on a calling day`, href: link({ dir: 'outgoing' }) },
            { label: 'Picked up', value: `${rate(data.now.pickups, data.now.made)}%`, delta: <Delta value={data.before.made ? rate(data.now.pickups, data.now.made) - rate(data.before.pickups, data.before.made) : null} unit=" pts" vs={vs} />, note: `${data.now.pickups.toLocaleString()} calls`, href: link({ show: 'connected', dir: 'outgoing' }) },
            { label: 'Conversations', value: data.now.conversations.toLocaleString(), delta: delta((t) => t.conversations), note: '30 sec or more' },
            { label: 'Talk time', value: formatDuration(data.now.talkSeconds), delta: delta((t) => t.talkSeconds), note: data.now.pickups + data.now.answered > 0 ? `${formatDuration(data.now.talkSeconds / (data.now.pickups + data.now.answered))} a call` : undefined },
            { label: 'Meetings', value: data.now.meetings.toLocaleString(), delta: delta((t) => t.meetings), note: data.now.meetings ? `1 in ${Math.round(data.now.made / data.now.meetings)} calls` : undefined, href: link({ outcome: 'meeting_booked', dir: 'outgoing' }) },
          ]} />
          <div className="rep-two">
            <section className="rep-part">
              <div className="block-head"><h2>Calls by day</h2><ChartKey /></div>
              <ActivityChart slices={fromFirst(data.series)} label={shortDay} long={shortDay} height={210} summary={`${data.now.made} calls made, ${data.now.pickups} picked up. Use the arrow keys to read each day.`} />
            </section>
            <section className="rep-part">
              <div className="block-head"><h2>{person ? 'From call to meeting' : 'What to do next'}</h2></div>
              {person ? <Funnel t={data.now} /> : tips.length === 0 ? <p className="mute m-0">Nothing stands out yet. Advice shows here once an hour or a number has enough calls to be sure.</p> : (
                <ul className="advice">{tips.map((t) => <li key={t.kind}><b>{t.text}</b><span>{t.more}</span><Link href={t.href} className="link">{t.action}</Link></li>)}</ul>
              )}
            </section>
          </div>
          <div className="rep-two">
            <section className="rep-part">
              <div className="block-head"><h2>When people pick up{best && best.value > 0 && <span className="mute">{DAYS_LONG[best.day]} at {hourLabel(best.hour)} their time work best: {best.value}%</span>}</h2></div>
              {cells < 4 ? <p className="mute m-0" style={{ maxWidth: '58ch' }}>This shows the best hours to call, on the clock of the people you call. It fills in once a few hours have {ENOUGH} calls or more.</p> : <>
              <div className="heat-scroll"><div className="heat" style={{ gridTemplateColumns: `40px repeat(${hours.length}, minmax(34px, 1fr))` }}>
                {days7.map((d) => (
                  <div key={d} style={{ display: 'contents' }}>
                    <span className="mute">{DAYS[d]}</span>
                    {hours.map((h, n) => {
                      const c = report.grid[d][h];
                      const gap = n > 0 && h - hours[n - 1] > 1;
                      const enough = c.calls >= ENOUGH;
                      const level = enough ? Math.min(4, Math.floor((share(c) / top) * 4.99)) : -1;
                      return <Link key={h} href={link({ wd: d, hour: h, dir: 'outgoing' })} className="cellx num" title={`${DAYS[d]} ${hourLabel(h)}: ${c.calls} ${c.calls === 1 ? 'call' : 'calls'}, ${c.connected} picked up`} style={{ ...(gap ? { marginLeft: 12 } : {}), ...(level >= 0 ? { background: RAMP[level], color: level >= 3 ? '#fff' : '#2e1065' } : {}) }}>{enough ? share(c) : ''}</Link>;
                    })}
                  </div>
                ))}
                <span />{hours.map((h) => <span key={h} className="mute" style={{ textAlign: 'center' }}>{hours.length > 12 ? (h % 2 === 0 ? hourLabel(h).replace(' ', '').toLowerCase() : '') : hourLabel(h)}</span>)}
              </div></div>
              <p className="mute" style={{ margin: '12px 0 0', fontSize: 12 }}>Percent of calls picked up, on the clock of the people you called. An hour needs {ENOUGH} calls before it shows a number.</p>
              </>}
            </section>
            {!person && <section className="rep-part"><div className="block-head"><h2>From call to meeting</h2></div><Funnel t={data.now} /></section>}
          </div>
          <div className="rep-two rep-even">
            <section className="rep-part">
              <div className="block-head"><h2>{person ? 'Numbers used' : 'Your numbers'}</h2>{!person && <Link href="/v2/numbers">Manage</Link>}</div>
              {data.numbers.length === 0 ? <p className="mute m-0">No calls made in this period.</p> : <Rank rows={data.numbers.slice(0, 8)} first="Called from" name={(k) => <PhoneNumber value={k} />} href={(k) => link({ line: k, dir: 'outgoing' })} />}
            </section>
            <section className="rep-part">
              <div className="block-head"><h2>{person ? 'Places called' : 'Where you called'}</h2></div>
              {data.places.length === 0 ? <p className="mute m-0">No calls made in this period.</p> : <Rank rows={data.places} first="Place" name={(k) => k} href={(k) => link({ place: k, dir: 'outgoing' })} />}
            </section>
          </div>
          {data.lists.length > 0 && (
            <section className="rep-part">
              <div className="block-head"><h2>{person ? 'Lists called' : 'Your lists'}</h2>{!person && <Link href="/v2/leads">Leads</Link>}</div>
              <Rank rows={data.lists} first="List" name={(k) => listName(k)} href={(k) => link({ list: k, dir: 'outgoing' })} />
            </section>
          )}
          <div className="rep-two rep-even">
            <section className="rep-part">
              <div className="block-head"><h2>How {person ? 'the' : 'your'} calls ended<span className="mute">{resultTotal} {resultTotal === 1 ? 'result' : 'results'}</span></h2></div>
              {report.results.length === 0 ? <p className="mute m-0">No call has a result yet. Pick one in the Dialer when a call ends.</p> : report.results.map((x) => (
                <Link key={x.key} href={link({ outcome: x.key, dir: 'outgoing' })} className="rrow">
                  <span>{dispositionLabel(x.key) ?? x.key.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())}</span>
                  <div><i style={{ width: `${(x.count / resultPeak) * 100}%`, background: x.key === 'interested' || x.key === 'meeting_booked' ? 'var(--violet)' : undefined }} /></div>
                  <b className="num">{x.count.toLocaleString()}</b>
                </Link>
              ))}
            </section>
            <section className="rep-part">
              <div className="block-head"><h2>Incoming calls<span className="mute">{report.incoming.total}</span></h2><Link href={link({ dir: 'incoming' })}>See them</Link></div>
              {report.incoming.total === 0 ? <p className="mute m-0">No incoming calls in this period.</p> : ([['Answered', report.incoming.answered, 'var(--ok)'], ['Voicemail', report.incoming.voicemail, 'var(--wait)'], ['Missed', report.incoming.missed, 'var(--bad)']] as Array<[string, number, string]>).map(([label, n, color]) => (
                <div key={label} className="rrow"><span>{label}</span><div><i style={{ width: `${(n / report.incoming.total) * 100}%`, background: color }} /></div><b className="num">{n}</b></div>
              ))}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
