'use client';

import { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Card, EmptyState, LoadError, PageHeader, Tabs, dispositionLabel } from '@/components/v2/ui';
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

function Stat({ label, value, sub, index }: { label: string; value: string; sub: string; index: number }) {
  return (
    <Card className="flex flex-col gap-1.5 px-5 py-[18px]" delay={index * 0.06}>
      <div className="text-[13px] text-[var(--mute)]">{label}</div>
      <div className="num text-[28px] font-bold leading-tight">{value}</div>
      <div className="text-[13px] text-[var(--mute)]">{sub}</div>
    </Card>
  );
}

export default function ReportsPage() {
  const reduce = useReducedMotion();
  const [range, setRange] = useState<Range>('7');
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
  // Show the working day; if calls were made outside it, show all 24 hours.
  const allHours = report?.byHour ?? [];
  const offHours = allHours.some((h) => h.calls > 0 && (h.hour < 8 || h.hour > 21));
  const hours = offHours ? allHours : allHours.filter((h) => h.hour >= 8 && h.hour <= 21);
  const hourPeak = Math.max(1, ...hours.map((h) => h.calls));
  const bestHour = hours.filter((h) => h.calls >= 3).sort((a, b) => b.connected / b.calls - a.connected / a.calls)[0];
  const resultTotal = report?.results.reduce((sum, r) => sum + r.count, 0) ?? 0;
  const nothing = report !== null && report.outgoing === 0 && report.incoming.total === 0;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Reports" sub="How your calling is going. Times are in your local time.">
        <Tabs value={range} onChange={setRange} options={RANGES} label="Report period" />
      </PageHeader>

      {failed && !calls && <LoadError retry={() => void reload()} />}
      {capped && (
        <div role="status" className="card px-5 py-3 text-sm text-[var(--wait)]">
          This period has more calls than one report can hold, so the oldest days may be incomplete. Choose a shorter period for exact numbers.
        </div>
      )}

      {!report && !failed && <div className="px-5 py-10 text-center text-sm text-[var(--mute)]">Loading your report…</div>}

      {report && nothing && (
        <Card>
          <EmptyState title="No calls in this period" text="Make some calls from the Dialer, or choose a longer period." />
        </Card>
      )}

      {report && !nothing && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat index={0} label="Calls made" value={report.outgoing.toLocaleString()} sub={`${report.incoming.total.toLocaleString()} incoming calls`} />
            <Stat index={1} label="Connected" value={report.connected.toLocaleString()} sub={`${report.connectRate}% of calls made`} />
            <Stat index={2} label="Talk time" value={formatDuration(report.talkSeconds)} sub={`${formatDuration(report.avgTalkSeconds)} average per conversation`} />
            <Stat index={3} label="Positive results" value={report.positive.toLocaleString()} sub={`${report.meetings.toLocaleString()} meetings booked`} />
          </div>

          <Card className="px-5 py-[18px]" delay={0.1}>
            <div className="flex flex-wrap items-baseline gap-3">
              <h2 className="m-0 flex-1 text-base font-semibold">Calls made per day</h2>
              <div className="flex items-center gap-3 text-[13px] text-[var(--mute)]">
                <span className="flex items-center gap-1.5"><span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm" style={{ background: '#4f46e5' }} />Connected</span>
                <span className="flex items-center gap-1.5"><span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm" style={{ background: '#c7cbf7' }} />Not connected</span>
              </div>
            </div>
            <div
              role="img"
              aria-label={`Calls made per day over the last ${days} days. ${report.outgoing} calls, ${report.connected} connected.`}
              className="mt-3.5 flex h-[150px] items-end"
              style={{ gap: days > 30 ? 2 : days > 7 ? 4 : 10 }}
            >
              {report.byDay.map((d, i) => (
                <motion.div
                  key={d.day}
                  title={`${shortDay(d.day)}: ${d.calls} calls, ${d.connected} connected`}
                  className="flex min-w-0 flex-1 origin-bottom flex-col justify-end overflow-hidden rounded-t-md"
                  style={{ height: `${Math.max(d.calls ? 4 : 2, (d.calls / dayPeak) * 100)}%`, background: d.calls ? '#c7cbf7' : 'var(--line)' }}
                  initial={reduce ? false : { scaleY: 0 }}
                  animate={{ scaleY: 1 }}
                  transition={{ duration: 0.5, delay: Math.min(0.6, i * 0.015), ease: [0.2, 0.7, 0.2, 1] }}
                >
                  {d.calls > 0 && <div style={{ height: `${(d.connected / d.calls) * 100}%`, background: 'linear-gradient(180deg, #818cf8, #4f46e5)' }} />}
                </motion.div>
              ))}
            </div>
            <div className="mt-2 flex justify-between text-xs text-[var(--mute)]">
              <span>{shortDay(report.byDay[0].day)}</span>
              <span>{shortDay(report.byDay[report.byDay.length - 1].day)}</span>
            </div>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="px-5 py-[18px]" delay={0.15}>
              <div className="flex flex-wrap items-baseline gap-3">
                <h2 className="m-0 flex-1 text-base font-semibold">Best time to call</h2>
                <div className="text-[13px] text-[var(--mute)]">
                  {bestHour && bestHour.connected > 0
                    ? `${hourLabel(bestHour.hour)}: ${Math.round((bestHour.connected / bestHour.calls) * 100)}% connect`
                    : 'Needs at least 3 calls in one hour'}
                </div>
              </div>
              <div
                role="img"
                aria-label={`Calls made by hour of day, ${offHours ? 'midnight to midnight' : '8 AM to 9 PM'}, with the connected share of each hour.`}
                className="mt-3.5 flex h-[120px] items-end"
                style={{ gap: offHours ? 4 : 8 }}
              >
                {hours.map((h) => (
                  <div
                    key={h.hour}
                    title={`${hourLabel(h.hour)}: ${h.calls} calls, ${h.connected} connected`}
                    className="flex flex-1 flex-col justify-end overflow-hidden rounded-t-md"
                    style={{ height: `${Math.max(h.calls ? 4 : 3, (h.calls / hourPeak) * 100)}%`, background: h.calls ? '#c7cbf7' : 'var(--line)' }}
                  >
                    {h.calls > 0 && <div style={{ height: `${(h.connected / h.calls) * 100}%`, background: 'linear-gradient(180deg, #818cf8, #4f46e5)' }} />}
                  </div>
                ))}
              </div>
              <div className="mt-2 flex justify-between text-xs text-[var(--mute)]">
                {offHours
                  ? <><span>12 AM</span><span>6 AM</span><span>12 PM</span><span>6 PM</span><span>11 PM</span></>
                  : <><span>8 AM</span><span>12 PM</span><span>4 PM</span><span>9 PM</span></>}
              </div>
            </Card>

            <Card className="px-5 py-[18px]" delay={0.2}>
              <h2 className="m-0 text-base font-semibold">Incoming calls</h2>
              <dl className="m-0 mt-3 grid grid-cols-3 gap-3">
                {[
                  { label: 'Answered', value: report.incoming.answered, color: 'var(--ok)' },
                  { label: 'Missed', value: report.incoming.missed, color: 'var(--bad)' },
                  { label: 'Voicemail', value: report.incoming.voicemail, color: 'var(--wait)' },
                ].map((item) => (
                  <div key={item.label} className="rounded-lg bg-[var(--bg)] px-3.5 py-3">
                    <dt className="text-[13px] text-[var(--mute)]">{item.label}</dt>
                    <dd className="num m-0 mt-1 text-2xl font-bold" style={{ color: item.color }}>{item.value.toLocaleString()}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-3 text-[13px] text-[var(--mute)]">
                {report.incoming.total === 0
                  ? 'No incoming calls in this period.'
                  : `${Math.round((report.incoming.answered / report.incoming.total) * 100)}% of ${report.incoming.total.toLocaleString()} incoming calls were answered.`}
              </div>
            </Card>
          </div>

          <Card className="overflow-x-auto" delay={0.25}>
            <div className="px-5 pt-[18px]">
              <h2 className="m-0 text-base font-semibold">Call results</h2>
              <div className="mt-1 text-[13px] text-[var(--mute)]">The result you picked after each call.</div>
            </div>
            {report.results.length === 0 ? (
              <div className="px-5 py-6 text-sm text-[var(--mute)]">No call has a result yet. Pick one in the Dialer when a call ends.</div>
            ) : (
              <table className="mt-2">
                <thead><tr><th>Result</th><th>Calls</th><th>Share</th></tr></thead>
                <tbody>
                  {report.results.map((r) => {
                    const share = Math.round((r.count / resultTotal) * 100);
                    return (
                      <tr key={r.key}>
                        <td className="font-semibold">{dispositionLabel(r.key) ?? r.key.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())}</td>
                        <td className="num">{r.count.toLocaleString()}</td>
                        <td>
                          <div className="flex items-center gap-3">
                            <div aria-hidden="true" className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--line)]" style={{ maxWidth: 220 }}>
                              <div className="h-full rounded-full" style={{ width: `${share}%`, background: 'var(--accent)' }} />
                            </div>
                            <span className="num w-10 text-[var(--mute)]">{share}%</span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
