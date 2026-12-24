'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Download, Play } from 'lucide-react';
import { LoadError, PageHeader, Tabs, dayTime, dispositionLabel } from '@/components/v2/ui';
import { Delta, Funnel } from '@/components/v2/charts';
import { TrendChart, type TrendPoint } from '@/components/v2/trend-chart';
import { Select } from '@/components/v2/controls';
import { listName } from '@/components/v2/lead';
import { useNav } from '@/components/v2/nav-context';
import { PhoneNumber } from '@/components/v2/phone-number';
import { Pic } from '@/components/v2/pic';
import { useSaved } from '@/components/v2/saved';
import { saveCsv } from '@/components/v2/save-csv';
import { useInsights, type InsightsData } from '@/components/v2/use-insights';
import { useTeam, whoseOptions } from '@/components/v2/use-team';
import { formatDuration } from '@/lib/v2/call-view';
import { ENOUGH_CALLS, LENGTH_WORDS, TRY_ROWS, adviceFrom, change, rate, type Slice, type Tally } from '@/lib/v2/insights';
import { ENOUGH_TALKS, type TalkStats } from '@/lib/v2/talk-stats';

type Range = '7' | '30' | '90';
type Part = 'overview' | 'when' | 'talks' | 'sources' | 'incoming';
type Metric = 'calls' | 'rate' | 'talks' | 'time' | 'meetings';
const PARTS: Array<[Part, string]> = [['overview', 'Overview'], ['when', 'When to call'], ['talks', 'Conversations'], ['sources', 'Numbers and lists'], ['incoming', 'Incoming']];
const RANGES: Array<{ value: Range; label: string }> = [{ value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: '90', label: '90 days' }];
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAYS_LONG = ['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays'];
const RAMP = ['#f0eefe', '#dcd8fb', '#b3a9f3', '#7768eb', '#4b39d6'];
/** Fewer calls than this in one hour say nothing about the hour. */
const ENOUGH = 5;
/** And fewer than this are not enough to call it the best hour. */
const SURE = 10;

const hourLabel = (h: number) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;
const shortDay = (day: string) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString([], { day: 'numeric', month: 'short' }); };
const longDay = (day: string) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' }); };
const wait = (min: number) => (min < 60 ? `${min} min` : min < 1440 ? `${Math.round(min / 60)} hr` : `${Math.round(min / 1440)} days`);

const METRIC: Record<Metric, { title: string; value: (t: Tally) => number | null; part?: (t: Tally) => number; format: (n: number) => string; max?: number }> = {
  calls: { title: 'Calls made', value: (t) => t.made, part: (t) => t.pickups, format: (n) => n.toLocaleString() },
  rate: { title: 'Picked up', value: (t) => (t.made ? rate(t.pickups, t.made) : null), format: (n) => `${n}%`, max: 100 },
  talks: { title: 'Conversations', value: (t) => t.conversations, format: (n) => n.toLocaleString() },
  time: { title: 'Talk time', value: (t) => Math.round(t.talkSeconds / 60), format: (n) => `${n.toLocaleString()} m` },
  meetings: { title: 'Meetings', value: (t) => t.meetings, format: (n) => n.toLocaleString() },
};
type Day = { day: string } & Tally;
const sum = (days: Day[]): Tally => days.reduce<Tally>((t, d) => { for (const k of Object.keys(t) as Array<keyof Tally>) t[k] += d[k]; return t; }, { made: 0, pickups: 0, conversations: 0, interested: 0, meetings: 0, talkSeconds: 0, incoming: 0, answered: 0 });

/** The points of the chart: a day each, or a week each when the period is long. And what a day (or week) with calls usually brought in the time before. */
function chartOf(d: InsightsData, metric: Metric): { points: TrendPoint[]; usual: number | null } {
  const m = METRIC[metric], step = d.days > 45 ? 7 : 1;
  const groups = (all: Day[]) => { const out: Day[][] = []; for (let i = all.length; i > 0; i -= step) out.unshift(all.slice(Math.max(0, i - step), i)); return out; };
  let now = d.daily.slice(-d.days) as Day[];
  // The empty days before the first call are left out, down to a week.
  const first = now.findIndex((x) => x.made + x.incoming > 0);
  if (d.before.made === 0 && first > 0) now = now.slice(Math.min(first, now.length - 7));
  const old = groups(d.daily.slice(-2 * d.days, -d.days) as Day[]).map(sum).filter((t) => t.made > 0);
  const total = m.value(d.before), usual = old.length === 0 || total === null ? null : metric === 'rate' ? total : Math.round((total / old.length) * (total / old.length < 10 ? 10 : 1)) / (total / old.length < 10 ? 10 : 1);
  return {
    usual,
    points: groups(now).map((g) => { const t = sum(g); return { key: g[0].day, name: step === 1 ? longDay(g[0].day) : `Week of ${shortDay(g[0].day)}`, value: m.value(t), ...(m.part ? { part: m.part(t) } : {}) }; }),
  };
}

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

/** One bar in a list of bars: a name, how much, and what it means beside it. */
function Bar({ name, value, peak, shown, note, strong, href }: { name: React.ReactNode; value: number; peak: number; shown: string; note?: string; strong?: boolean; href?: string }) {
  const inside = <><span>{name}</span><div aria-hidden="true"><i data-strong={strong} style={{ width: `${peak > 0 ? Math.max(value > 0 ? 1.5 : 0, (value / peak) * 100) : 0}%` }} /></div><b className="num">{shown}</b>{note !== undefined && <small className="num">{note}</small>}</>;
  return href ? <Link href={href} className="hbar">{inside}</Link> : <div className="hbar">{inside}</div>;
}

interface Talks extends TalkStats { recorded: number; locked: boolean; worth: Array<{ id: string; who: string; company: string | null; seconds: number; disposition: string | null; at: string; summary: string | null; by: string | null }> }

/** Read only when Conversations is open: it goes through every transcript of the period. */
function useTalks(on: boolean, days: string, person: string) {
  const [data, setData] = useState<(Talks & { key: string }) | null>(null);
  const [failed, setFailed] = useState(false);
  const key = `${days}|${person}`;
  useEffect(() => {
    if (!on) return undefined;
    const stop = new AbortController();
    fetch(`/api/v2/insights/talk?days=${days}${person ? `&person=${person}` : ''}`, { credentials: 'same-origin', signal: stop.signal })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((d: Talks) => { setData({ ...d, key }); setFailed(false); })
      .catch(() => { if (!stop.signal.aborted) setFailed(true); });
    return () => stop.abort();
  }, [on, days, person, key]);
  return { talks: data?.key === key ? data : null, failed };
}

export default function ReportsPage() {
  const [range, setRange] = useSaved<Range>('gd_v2_report_range', '30', ['7', '30', '90']);
  const [metric, setMetric] = useSaved<Metric>('gd_v2_report_metric', 'calls', ['calls', 'rate', 'talks', 'time', 'meetings']);
  const [part, setPart] = useState<Part>('overview');
  const { me } = useNav();
  const { others } = useTeam(me !== null && me.role !== 'rep');
  // Whose numbers: yours, the whole team, or one colleague. The Team page opens this page on a person.
  const [person, setPerson] = useState('');
  useEffect(() => {
    const params = new URLSearchParams(window.location.search), who = params.get('person') ?? '', at = params.get('part') as Part | null;
    queueMicrotask(() => { if (/^(team|[0-9a-f-]{36})$/i.test(who)) setPerson(who); if (PARTS.some(([p]) => p === at)) setPart(at!); });
  }, []);
  const open = (next: Part) => { setPart(next); const url = new URL(window.location.href); if (next === 'overview') url.searchParams.delete('part'); else url.searchParams.set('part', next); window.history.replaceState(null, '', url); };
  const whose = whoseOptions(others);
  const name = others.find((p) => p.userId === person)?.name ?? null;
  const { data, failed, stale, reload } = useInsights(Number(range), person);
  const { talks, failed: talksFailed } = useTalks(part === 'talks', range, person);
  const report = data?.report ?? null;
  const chart = useMemo(() => (data ? chartOf(data, metric) : { points: [], usual: null }), [data, metric]);

  const nothing = data && data.now.made + data.now.incoming === 0;
  const vs = `the ${data?.days ?? range} days before`;
  const link = (q: Record<string, string | number>) => `/v2/calls?${new URLSearchParams({ days: range, ...(person ? { person } : {}), ...Object.fromEntries(Object.entries(q).map(([k, v]) => [k, String(v)])) })}`;
  const t = data?.now, b = data?.before;
  const delta = (pick: (x: Tally) => number) => (t && b ? <Delta value={change(pick(t), pick(b))} vs={vs} /> : null);
  const kpis: Array<{ id: Metric; value: string; note: string; delta: React.ReactNode }> = !t || !b || !report ? [] : [
    { id: 'calls', value: t.made.toLocaleString(), note: `${Math.round(t.made / Math.max(1, report.byDay.filter((d) => d.calls > 0).length))} on a calling day`, delta: delta((x) => x.made) },
    { id: 'rate', value: `${rate(t.pickups, t.made)}%`, note: `${t.pickups.toLocaleString()} ${t.pickups === 1 ? 'call' : 'calls'}`, delta: <Delta value={b.made ? rate(t.pickups, t.made) - rate(b.pickups, b.made) : null} unit=" pts" vs={vs} /> },
    { id: 'talks', value: t.conversations.toLocaleString(), note: 'Talked 30 sec or more', delta: delta((x) => x.conversations) },
    { id: 'time', value: formatDuration(t.talkSeconds), note: t.pickups + t.answered > 0 ? `${formatDuration(t.talkSeconds / (t.pickups + t.answered))} a call` : 'No talks yet', delta: delta((x) => x.talkSeconds) },
    { id: 'meetings', value: t.meetings.toLocaleString(), note: t.meetings ? `1 in ${Math.round(t.made / t.meetings)} calls` : 'None booked yet', delta: delta((x) => x.meetings) },
  ];
  const tips = data && !person ? adviceFrom(data) : [];
  const behind: Record<Metric, string> = { calls: link({ dir: 'outgoing' }), rate: link({ show: 'connected', dir: 'outgoing' }), talks: link({ show: 'connected' }), time: link({ show: 'connected' }), meetings: link({ outcome: 'meeting_booked', dir: 'outgoing' }) };

  return (
    <div className="long">
      <PageHeader title="Reports" sub={data?.capped ? 'Your latest 10,000 calls' : ''}>
        {whose.length > 0 && <Select label="Whose report" value={person} onChange={setPerson} options={whose.map((o) => (o.value ? o : { ...o, label: 'Your report' }))} />}
        <Tabs label="Period" value={range} onChange={setRange} options={RANGES} />
        {data && !nothing && <button type="button" className="btn" onClick={() => exportReport(data)}><Download size={15} aria-hidden="true" />Export</button>}
      </PageHeader>
      <nav className="view-tabs bleed" aria-label="Parts of the report">
        {PARTS.map(([id, label]) => <button key={id} type="button" aria-current={part === id ? 'page' : undefined} onClick={() => open(id)}>{label}</button>)}
      </nav>
      {failed && !data && <div className="py-4"><LoadError retry={reload} /></div>}
      {!data && !failed && <><div className="kpis bleed">{[0, 1, 2, 3, 4].map((i) => <div key={i} className="kpi"><span className="skel" style={{ height: 12, width: 80 }} /><span className="skel" style={{ height: 26, width: 64, marginTop: 10 }} /><span className="skel" style={{ height: 12, width: 100, marginTop: 14 }} /></div>)}</div><div className="rep-part"><span className="skel" style={{ height: 240, width: '100%' }} /></div></>}
      {nothing && (
        <div className="empty">
          <Pic name="chart" />
          <h2>{person ? `No calls by ${name ?? 'the team'} in this period` : 'No calls in this period'}</h2><p>{person ? 'Choose a longer period, or someone else.' : 'Make some calls from the Dialer, or choose a longer period.'}</p>
          {!person && <Link href="/v2/dialer" className="btn btn-lg btn-primary no-underline">Open the Dialer</Link>}
        </div>
      )}
      {data && report && t && !nothing && (
        <div className="rep hq bleed" data-stale={stale}>
          {part === 'overview' && (
            <>
              <div className="kpis kpi-pick" role="radiogroup" aria-label="What the chart shows">
                {kpis.map((k) => (
                  <button key={k.id} type="button" role="radio" aria-checked={metric === k.id} className="kpi" onClick={() => setMetric(k.id)}>
                    <span className="kpi-head"><span className="kpi-label">{METRIC[k.id].title}</span>{k.delta}</span>
                    <span className="kpi-row"><b className="num">{k.value}</b></span><span className="kpi-foot"><small>{k.note}</small></span>
                  </button>
                ))}
              </div>
              <div className="rep-two">
                <section className="rep-part">
                  <div className="block-head"><h2>{METRIC[metric].title}<span className="mute">{data.days > 45 ? 'by week' : 'by day'}</span></h2><Link href={behind[metric]}>See the calls</Link></div>
                  <TrendChart points={chart.points} usual={chart.usual} usualName={metric === 'rate' ? `The ${data.days} days before` : `A usual ${data.days > 45 ? 'week' : 'calling day'} before that`} title={METRIC[metric].title} format={METRIC[metric].format} max={METRIC[metric].max} label={shortDay} {...(metric === 'calls' ? { partName: 'Picked up', restName: 'No pickup' } : {})} />
                </section>
                <section className="rep-part">
                  {person ? <><div className="block-head"><h2>From call to meeting</h2></div><Funnel t={t} /></> : (
                    <>
                      <div className="block-head"><h2>What to do next</h2></div>
                      {tips.length === 0 ? <p className="mute m-0">Nothing stands out yet. Advice shows here once an hour, a number or a list has enough calls to be sure.</p>
                        : <ul className="advice">{tips.map((x) => <li key={x.kind}><b>{x.text}</b><span>{x.more}</span><Link href={x.href} className="link">{x.action}</Link></li>)}</ul>}
                    </>
                  )}
                </section>
              </div>
              <div className="rep-two rep-even">
                {!person && <section className="rep-part"><div className="block-head"><h2>From call to meeting</h2></div><Funnel t={t} /></section>}
                <Results data={data} link={link} person={Boolean(person)} />
              </div>
            </>
          )}
          {part === 'when' && <When data={data} link={link} />}
          {part === 'talks' && <Conversations data={data} talks={talks} failed={talksFailed} person={Boolean(person)} />}
          {part === 'sources' && (
            <>
              <div className="rep-two rep-even">
                <section className="rep-part">
                  <div className="block-head"><h2>{person ? 'Numbers used' : 'Your numbers'}</h2>{!person && <Link href="/v2/numbers">Numbers</Link>}</div>
                  {data.numbers.length === 0 ? <p className="mute m-0">No calls made in this period.</p> : <Rank rows={data.numbers.slice(0, 10)} first="Called from" name={(k) => <PhoneNumber value={k} />} href={(k) => link({ line: k, dir: 'outgoing' })} />}
                </section>
                <section className="rep-part">
                  <div className="block-head"><h2>Places</h2></div>
                  {data.places.length === 0 ? <p className="mute m-0">No calls made in this period.</p> : <Rank rows={data.places} first="Place" name={(k) => k} href={(k) => link({ place: k, dir: 'outgoing' })} />}
                </section>
              </div>
              <section className="rep-part">
                <div className="block-head"><h2>Lists</h2>{!person && <Link href="/v2/leads">Leads</Link>}</div>
                {data.lists.length === 0 ? <p className="mute m-0">Calls to people from a list show here, so you see which list is worth more calls.</p> : <Rank rows={data.lists} first="List" name={(k) => listName(k)} href={(k) => link({ list: k, dir: 'outgoing' })} />}
              </section>
            </>
          )}
          {part === 'incoming' && <Incoming data={data} link={link} />}
        </div>
      )}
    </div>
  );
}

type LinkTo = (q: Record<string, string | number>) => string;

function Results({ data, link, person }: { data: InsightsData; link: LinkTo; person: boolean }) {
  const rows = data.report.results, total = rows.reduce((n, x) => n + x.count, 0), peak = Math.max(1, ...rows.map((x) => x.count));
  return (
    <section className="rep-part">
      <div className="block-head"><h2>How {person ? 'the' : 'your'} calls ended{total > 0 && <span className="mute">{total} {total === 1 ? 'result' : 'results'}</span>}</h2></div>
      {rows.length === 0 ? <p className="mute m-0">No call has a result yet. Pick one in the Dialer when a call ends.</p>
        : rows.map((x) => <Bar key={x.key} name={dispositionLabel(x.key) ?? x.key.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())} value={x.count} peak={peak} shown={x.count.toLocaleString()} note={`${rate(x.count, total)}%`} strong={x.key === 'interested' || x.key === 'meeting_booked'} href={link({ outcome: x.key, dir: 'outgoing' })} />)}
    </section>
  );
}

/** The best hours, the best days, and how often it is worth trying. */
function When({ data, link }: { data: InsightsData; link: LinkTo }) {
  const { grid } = data.report;
  const inHour = (h: number) => grid.reduce((n, row) => n + row[h].calls, 0);
  // The hours in which people may be called; the evening only once there are calls in it.
  const hours = Array.from({ length: 13 }, (_, i) => i + 8).filter((h) => h <= 17 || inHour(h) > 0);
  const days = grid.map((_, i) => i).filter((i) => i < 5 || grid[i].some((c) => c.calls > 0));
  const share = (c: { calls: number; connected: number }) => Math.round((c.connected / c.calls) * 100);
  let best: { day: number; hour: number; value: number } | null = null;
  for (const d of days) for (const h of hours) { const c = grid[d][h]; if (c.calls >= SURE && (!best || share(c) > best.value)) best = { day: d, hour: h, value: share(c) }; }
  const top = Math.max(1, ...days.flatMap((d) => hours.map((h) => (grid[d][h].calls >= ENOUGH ? share(grid[d][h]) : 0))));
  const filled = grid.flat().filter((c) => c.calls >= ENOUGH).length;
  const week = days.map((d) => ({ d, ...grid[d].reduce((s, c) => ({ calls: s.calls + c.calls, connected: s.connected + c.connected }), { calls: 0, connected: 0 }) }));
  const tried = data.tries.filter((x) => x.made > 0), late = data.tries.filter((x) => x.nth >= 3).reduce((s, x) => s + x.pickups, 0), all = data.tries.reduce((s, x) => s + x.pickups, 0);
  return (
    <>
      <section className="rep-part">
        <div className="block-head"><h2>When people pick up{best && best.value > 0 && <span className="mute">{DAYS_LONG[best.day]} at {hourLabel(best.hour)} work best: {best.value}%</span>}</h2></div>
        <div className="heat-scroll"><div className="heat" style={{ gridTemplateColumns: `40px repeat(${hours.length}, minmax(38px, 1fr))` }}>
          {days.map((d) => (
            <div key={d} style={{ display: 'contents' }}>
              <span className="mute">{DAYS[d]}</span>
              {hours.map((h) => {
                const c = grid[d][h], enough = c.calls >= ENOUGH, level = enough ? Math.min(4, Math.floor((share(c) / top) * 4.99)) : -1;
                return <Link key={h} href={link({ wd: d, hour: h, dir: 'outgoing' })} className="cellx num" aria-label={`${DAYS_LONG[d]} ${hourLabel(h)}: ${c.calls} calls, ${c.connected} picked up`} title={`${DAYS[d]} ${hourLabel(h)}: ${c.calls} ${c.calls === 1 ? 'call' : 'calls'}, ${c.connected} picked up`} style={level >= 0 ? { background: RAMP[level], color: level >= 3 ? '#fff' : 'var(--ink)' } : undefined}>{enough ? `${share(c)}%` : c.calls > 0 ? <em>{c.calls}</em> : ''}</Link>;
              })}
            </div>
          ))}
          <span />{hours.map((h) => <span key={h} className="mute" style={{ textAlign: 'center' }}>{hourLabel(h)}</span>)}
        </div></div>
        <p className="mute rep-note">On the clock of the people you called. {filled < 4 ? `A small number is how many calls you made in that hour; from ${ENOUGH} calls it turns into the share that picked up.` : `An hour needs ${ENOUGH} calls before it shows its share.`}</p>
      </section>
      <div className="rep-two rep-even">
        <section className="rep-part">
          <div className="block-head"><h2>Which call reaches them{all >= ENOUGH_CALLS && <span className="mute">{rate(late, all)}% were first reached on the third call or later</span>}</h2></div>
          {tried.map((x) => <Bar key={x.nth} name={x.nth === TRY_ROWS ? `Call ${TRY_ROWS} and later` : ['First call', 'Second call', 'Third call', 'Fourth call', 'Fifth call'][x.nth - 1]} value={x.made >= ENOUGH ? rate(x.pickups, x.made) : 0} peak={100} shown={x.made >= ENOUGH ? `${rate(x.pickups, x.made)}%` : 'Too few'} note={`${x.made.toLocaleString()} ${x.made === 1 ? 'call' : 'calls'}`} />)}
          <p className="mute rep-note">Counted until someone picks up for the first time, over the last {Math.max(30, data.days * 2)} days.</p>
        </section>
        <section className="rep-part">
          <div className="block-head"><h2>Days of the week</h2></div>
          {week.map((x) => <Bar key={x.d} name={DAYS_LONG[x.d].slice(0, -1)} value={x.calls >= ENOUGH ? rate(x.connected, x.calls) : 0} peak={100} shown={x.calls >= ENOUGH ? `${rate(x.connected, x.calls)}%` : x.calls ? 'Too few' : ''} note={`${x.calls.toLocaleString()} ${x.calls === 1 ? 'call' : 'calls'}`} href={link({ wd: x.d, dir: 'outgoing' })} />)}
        </section>
      </div>
    </>
  );
}

/** What happens once someone picks up. */
function Conversations({ data, talks, failed, person }: { data: InsightsData; talks: Talks | null; failed: boolean; person: boolean }) {
  const total = data.lengths.reduce((n, x) => n + x.count, 0), short = data.lengths.filter((x) => x.key === 'under10' || x.key === 'under30').reduce((n, x) => n + x.count, 0);
  const you = person ? 'They' : 'You';
  return (
    <>
      <div className="rep-two rep-even">
        <section className="rep-part">
          <div className="block-head"><h2>How long people stay{total >= ENOUGH_CALLS && <span className="mute">{rate(short, total)}% are gone within 30 seconds</span>}</h2></div>
          {total === 0 ? <p className="mute m-0">Nobody picked up in this period.</p> : data.lengths.map((x) => <Bar key={x.key} name={LENGTH_WORDS[x.key]} value={x.count} peak={Math.max(1, ...data.lengths.map((y) => y.count))} shown={x.count.toLocaleString()} note={`${rate(x.count, total)}%`} strong={x.key === 'under300' || x.key === 'over300'} />)}
        </section>
        <section className="rep-part">
          <div className="block-head"><h2>Who does the talking{talks && talks.calls > 0 && <span className="mute">{talks.calls} recorded {talks.calls === 1 ? 'talk' : 'talks'}</span>}</h2></div>
          {failed && !talks ? <p className="mute m-0">This part did not load. Open the page again in a moment.</p> : !talks ? <span className="skel" style={{ height: 92, width: '100%' }} />
            : talks.locked ? <p className="mute m-0">This is counted from transcripts, which are part of the Growth and Pro plans. <Link href="/v2/billing" className="link">See plans</Link></p>
              : talks.share === null ? <p className="mute m-0">Counted from the transcripts of recorded calls. It shows from {ENOUGH_TALKS} talks on; there {talks.calls === 1 ? 'is 1' : `are ${talks.calls}`} in this period.</p> : (
                <>
                  <div className="talkbar" role="img" aria-label={`${you} spoke ${talks.share}% of the words, the other person ${100 - talks.share}%`}><i style={{ width: `${talks.share}%` }} /><u /></div>
                  <div className="talkbar-key"><span><b className="num">{talks.share}%</b> {you.toLowerCase()}</span><span><b className="num">{100 - talks.share}%</b> the other person</span></div>
                  <dl className="facts">
                    {talks.goodShare !== null && <div><dt>In talks that went well</dt><dd className="num">{talks.goodShare}% {you.toLowerCase()}</dd></div>}
                    <div><dt>Questions asked in a talk</dt><dd className="num">{talks.questions}</dd></div>
                    <div><dt>Longest stretch without a pause</dt><dd className="num">{talks.stretch} words</dd></div>
                  </dl>
                </>
              )}
        </section>
      </div>
      <div className="rep-two rep-even">
        <section className="rep-part">
          <div className="block-head"><h2>What people say</h2></div>
          {!talks ? (failed ? null : <span className="skel" style={{ height: 120, width: '100%' }} />) : talks.said.length === 0 ? <p className="mute m-0">{talks.locked ? 'Counted from transcripts.' : 'The answers people give most, such as no time now or send me an email, show here once they come up in recorded calls.'}</p>
            : <ul className="said">{talks.said.map((x) => <li key={x.key}><div><b>{x.label}</b><span className="num">{x.calls} {x.calls === 1 ? 'call' : 'calls'}</span></div><Link href={`/v2/calls?days=${data.days}&call=${x.example.id}`}>“{x.example.quote}”</Link></li>)}</ul>}
        </section>
        <section className="rep-part">
          <div className="block-head"><h2>Worth hearing</h2></div>
          {!talks ? (failed ? null : <span className="skel" style={{ height: 120, width: '100%' }} />) : talks.worth.length === 0 ? <p className="mute m-0">Recorded calls of 30 seconds and more show here, the ones that went well first. <Link href="/v2/settings" className="link">Recording settings</Link></p>
            : <ul className="worth">{talks.worth.map((x) => <li key={x.id}><Link href={`/v2/calls?days=${data.days}&call=${x.id}`}><Play size={14} aria-hidden="true" /><div><b>{/^\+\d+$/.test(x.who) ? <PhoneNumber value={x.who} /> : x.who}</b><small>{[x.disposition ? dispositionLabel(x.disposition) : null, x.by, dayTime(x.at)].filter(Boolean).join(', ')}</small></div><span className="num">{formatDuration(x.seconds)}</span></Link></li>)}</ul>}
        </section>
      </div>
    </>
  );
}

/** People who call you: did they reach someone, and if not, did they hear back. */
function Incoming({ data, link }: { data: InsightsData; link: LinkTo }) {
  const i = data.report.incoming, r = data.returned, left = r.missed - r.back;
  if (i.total === 0) return <div className="empty"><Pic name="phone" /><h2>Nobody called you in this period</h2><p>Calls to your numbers show here: who got through, and who still waits.</p></div>;
  const from = Math.min(8, ...data.incomingHours.filter((h) => h.calls > 0).map((h) => h.hour)), to = Math.max(17, ...data.incomingHours.filter((h) => h.calls > 0).map((h) => h.hour));
  const hours = data.incomingHours.slice(from, to + 1), busy = [...hours].sort((a, b) => b.calls - a.calls)[0];
  return (
    <>
    <div className="rep-two rep-even">
      <section className="rep-part">
        <div className="block-head"><h2>Did they reach you<span className="mute">{i.total.toLocaleString()} {i.total === 1 ? 'call' : 'calls'}</span></h2><Link href={link({ dir: 'incoming' })}>See the calls</Link></div>
        <Bar name="You answered" value={i.answered} peak={i.total} shown={i.answered.toLocaleString()} note={`${rate(i.answered, i.total)}%`} strong />
        <Bar name="Left a voicemail" value={i.voicemail} peak={i.total} shown={i.voicemail.toLocaleString()} note={`${rate(i.voicemail, i.total)}%`} />
        <Bar name="Nobody answered" value={i.missed} peak={i.total} shown={i.missed.toLocaleString()} note={`${rate(i.missed, i.total)}%`} />
        {data.desk.calls > 0 && <p className="mute rep-note">Your receptionist spoke with {data.desk.calls} of them, {formatDuration(data.desk.seconds)} in all.</p>}
      </section>
      <section className="rep-part">
        <div className="block-head"><h2>Did they hear back</h2>{left > 0 && <Link href="/v2/inbox">Open Inbox</Link>}</div>
        {r.missed === 0 ? <p className="mute m-0">Nobody with a visible number was missed.</p> : (
          <>
            <Bar name="You called back" value={r.back} peak={r.missed} shown={r.back.toLocaleString()} note={`${rate(r.back, r.missed)}%`} strong />
            <Bar name="Still waiting" value={left} peak={r.missed} shown={left.toLocaleString()} note={`${rate(left, r.missed)}%`} />
            <p className="rep-say">{r.minutes === null ? 'Nobody who was missed got a call back yet.' : <>Half of them heard back within <b>{wait(Math.max(1, r.minutes))}</b>.</>} <span className="mute">People who hide their number cannot be called back and are not counted.</span></p>
          </>
        )}
      </section>
    </div>
    <section className="rep-part">
      <div className="block-head"><h2>When people call you{busy.calls >= ENOUGH && <span className="mute">most around {hourLabel(busy.hour)}</span>}</h2></div>
      <TrendChart height={180} title="Calls to you" format={(n) => n.toLocaleString()} partName="You answered" restName="Nobody answered" label={(k) => hourLabel(Number(k))} points={hours.map((h) => ({ key: String(h.hour), name: `${hourLabel(h.hour)} to ${hourLabel((h.hour + 1) % 24)}`, value: h.calls, part: h.answered }))} />
      <p className="mute rep-note">On your clock. Hours with many unanswered calls are the ones to cover, or to leave to your receptionist.</p>
    </section>
    </>
  );
}
