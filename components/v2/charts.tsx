'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { rate, type Slice, type Tally } from '@/lib/v2/insights';

/** The change against the time before: an arrow, a number and a colour, so it reads without the colour too. */
export function Delta({ value, unit = '%', vs }: { value: number | null; unit?: '%' | ' pts'; vs: string }) {
  if (value === null || value === 0) return null;
  const up = value > 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return <span className="delta num" data-up={up} title={`${up ? 'Up' : 'Down'} ${Math.abs(value)}${unit} against ${vs}`}><Icon size={13} aria-hidden="true" /><span className="sr-only">{up ? 'Up' : 'Down'} </span>{Math.min(999, Math.abs(value))}{unit}</span>;
}

/** The last days as one small line. Decoration for the number next to it, so it is hidden from screen readers. */
export function Spark({ values }: { values: number[] }) {
  if (values.length < 2 || values.every((v) => v === 0)) return null;
  const top = Math.max(...values), w = 76, h = 26;
  const at = values.map((v, i) => [(i / (values.length - 1)) * (w - 4) + 2, h - 3 - (v / top) * (h - 6)] as const);
  const line = at.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
  const [ex, ey] = at[at.length - 1];
  return (
    <svg className="spark" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <path d={`${line}L${ex} ${h}L2 ${h}Z`} fill="var(--tint)" /><path d={line} fill="none" stroke="var(--violet)" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={ex} cy={ey} r="2.5" fill="var(--violet)" stroke="#fff" />
    </svg>
  );
}

export interface Kpi { label: string; value: string; note?: string; delta?: ReactNode; line?: number[]; href?: string }

/** The numbers across the top of Home and Reports. One with a link opens the calls behind it. */
export function Kpis({ items }: { items: Kpi[] }) {
  return (
    <div className="kpis bleed">
      {items.map((k) => {
        const inside = (
          <>
            <span className="kpi-label">{k.label}</span>
            <span className="kpi-row"><b className="num">{k.value}</b>{k.delta}</span>
            <span className="kpi-foot"><small>{k.note ?? ''}</small>{k.line && <Spark values={k.line} />}</span>
          </>
        );
        return k.href ? <Link key={k.label} href={k.href} className="kpi">{inside}</Link> : <div key={k.label} className="kpi">{inside}</div>;
      })}
    </div>
  );
}

/** Round numbers for the lines behind the bars. */
export function ticksFor(max: number): number[] {
  const top = Math.max(4, max);
  const power = 10 ** Math.floor(Math.log10(top / 4));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= 1 && Number.isInteger(s) && s * 4 >= top) ?? Math.ceil(top / 4);
  const n = Math.ceil(top / step);
  return Array.from({ length: n + 1 }, (_, i) => i * step);
}

/** Calls made over time, picked up on top of the baseline. Point at a bar, or move along with the arrow keys, to read it. */
export function ActivityChart({ slices, label, long, height = 190, summary }: { slices: Slice[]; label: (key: string) => string; long: (key: string) => string; height?: number; summary: string }) {
  const [on, setOn] = useState<number | null>(null);
  const ticks = ticksFor(Math.max(...slices.map((s) => s.made), 0));
  const top = ticks[ticks.length - 1];
  const every = Math.max(1, Math.ceil(slices.length / 10));
  const s = on === null ? null : slices[on];
  const move = (by: number) => setOn((v) => Math.min(slices.length - 1, Math.max(0, (v ?? slices.length - 1 - by) + by)));
  return (
    <div
      className="act" tabIndex={0} role="img" aria-label={s ? `${long(s.key)}: ${s.made} calls, ${s.pickups} picked up` : summary}
      onMouseLeave={() => setOn(null)} onBlur={() => setOn(null)}
      onKeyDown={(e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); move(e.key === 'ArrowRight' ? 1 : -1); } }}
    >
      <div className="act-plot" style={{ height }}>
        {ticks.map((t) => <span key={t} className="act-line num" style={{ bottom: `${(t / top) * 100}%` }}><em>{t.toLocaleString()}</em></span>)}
        <div className="act-bars" style={{ gap: slices.length > 40 ? 2 : slices.length > 20 ? 4 : 8 }}>
          {slices.map((x, i) => (
            <div key={x.key} data-on={i === on} onMouseEnter={() => setOn(i)} onClick={() => setOn(i)}>
              {x.made > x.pickups && <u style={{ height: `${((x.made - x.pickups) / top) * 100}%` }} />}
              {x.pickups > 0 && <i style={{ height: `${(x.pickups / top) * 100}%` }} />}
            </div>
          ))}
        </div>
        {s && on !== null && (
          <div className="act-tip" data-side={on > slices.length / 2 ? 'left' : 'right'} style={{ left: `calc(38px + (100% - 38px) * ${(on + 0.5) / slices.length})` }}>
            <b>{long(s.key)}</b>
            <span><i className="k1" />Picked up<em className="num">{s.pickups}</em></span>
            <span><i className="k2" />No pickup<em className="num">{s.made - s.pickups}</em></span>
            {s.made > 0 && <small>{rate(s.pickups, s.made)}% picked up</small>}
          </div>
        )}
      </div>
      <div className="act-x" aria-hidden="true">{slices.map((x, i) => <span key={x.key}>{(slices.length - 1 - i) % every === 0 ? label(x.key) : ''}</span>)}</div>
    </div>
  );
}

export const ChartKey = () => <span className="flex gap-4"><span className="key v">Picked up</span><span className="key">No pickup</span></span>;

/** From a call to a meeting: how many are left after each step, and what share of the step before that is. */
export function Funnel({ t }: { t: Tally }) {
  const steps: Array<[string, number]> = [['Calls made', t.made], ['Picked up', t.pickups], ['Talked 30 seconds', t.conversations], ['Interested', t.interested], ['Meeting booked', t.meetings]];
  return (
    <ol className="funnel">
      {steps.map(([name, n], i) => (
        <li key={name}>
          <span>{name}</span>
          <div aria-hidden="true"><i style={{ width: n ? `${Math.max(1.5, (n / Math.max(1, t.made)) * 100)}%` : 0 }} /></div>
          <b className="num">{n.toLocaleString()}</b>
          <small className="num">{i > 0 && steps[i - 1][1] > 0 ? `${rate(n, steps[i - 1][1])}%` : ''}</small>
        </li>
      ))}
    </ol>
  );
}
