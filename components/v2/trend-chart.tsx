'use client';

import { useState } from 'react';
import { ticksFor } from '@/components/v2/charts';

export interface TrendPoint { key: string; name: string; value: number | null; part?: number }

/**
 * One measure over time as bars, with what was usual in the time before as a line across, so better or worse is seen at once.
 * With `part`, the lower piece of a bar is a share of it (picked up out of calls made).
 */
export function TrendChart({ points, format, title, partName, restName, usual = null, usualName, height = 240, label, max }: {
  points: TrendPoint[]; format: (n: number) => string; title: string; partName?: string; restName?: string; usual?: number | null; usualName?: string; height?: number; label: (key: string) => string; max?: number;
}) {
  const [on, setOn] = useState<number | null>(null);
  const ticks = ticksFor(Math.max(1, ...points.map((p) => p.value ?? 0), usual ?? 0)).filter((t) => !max || t <= max);
  const top = ticks[ticks.length - 1], n = points.length;
  const every = Math.max(1, Math.ceil(n / 9));
  const p = on === null ? null : points[on];
  const move = (by: number) => setOn((v) => Math.min(n - 1, Math.max(0, (v ?? n - 1 - by) + by)));
  return (
    <div
      className="act trend" tabIndex={0} role="img" aria-label={p ? `${p.name}: ${p.value === null ? 'no calls' : format(p.value)}` : `${title}. Use the arrow keys to read each point.`}
      onMouseLeave={() => setOn(null)} onBlur={() => setOn(null)}
      onKeyDown={(e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); move(e.key === 'ArrowRight' ? 1 : -1); } }}
    >
      <div className="act-plot" style={{ height }}>
        {ticks.map((t) => <span key={t} className="act-line num" style={{ bottom: `${(t / top) * 100}%` }}><em>{format(t)}</em></span>)}
        <div className="act-bars" style={{ gap: n > 40 ? 2 : n > 20 ? 4 : 10 }}>
          {points.map((x, i) => {
            const value = x.value ?? 0, part = x.part ?? value;
            return (
              <div key={x.key} data-on={i === on} onMouseEnter={() => setOn(i)} onClick={() => setOn(i)}>
                {value > part && <u style={{ height: `${((value - part) / top) * 100}%` }} />}
                {part > 0 && <i style={{ height: `${(part / top) * 100}%` }} />}
              </div>
            );
          })}
        </div>
        {usual !== null && usual > 0 && usual <= top && <span className="trend-usual" aria-hidden="true" style={{ bottom: `${(usual / top) * 100}%` }} />}
        {p && on !== null && (
          <div className="act-tip" data-side={on > n / 2 ? 'left' : 'right'} style={{ left: `calc(38px + (100% - 38px) * ${(on + 0.5) / n})` }}>
            <b>{p.name}</b>
            {p.part !== undefined ? <><span><i className="k1" />{partName}<em className="num">{format(p.part)}</em></span><span><i className="k2" />{restName}<em className="num">{format((p.value ?? 0) - p.part)}</em></span></>
              : <span><i className="k1" />{title}<em className="num">{p.value === null ? 'No calls' : format(p.value)}</em></span>}
          </div>
        )}
      </div>
      <div className="act-x" aria-hidden="true">{points.map((x, i) => <span key={x.key}>{(n - 1 - i) % every === 0 ? label(x.key) : ''}</span>)}</div>
      {(usual !== null || partName) && <div className="trend-key">{partName ? <><span className="key v">{partName}</span><span className="key">{restName}</span></> : <span className="key v">{title}</span>}{usual !== null && usual > 0 && <span className="key line">{usualName}: <b className="num">{format(usual)}</b></span>}</div>}
    </div>
  );
}
