'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { daySpan, hourTicks, placeMarks, type DayCall } from '@/lib/v2/day-line';
import { formatDuration } from '@/lib/v2/call-view';
import { midnightOf } from '@/lib/v2/work-day';
import { phoneInfo } from '@/lib/v2/phone-info';
import { RESULT_STYLE, dispositionLabel } from '@/components/v2/ui';

const hourName = (h: number) => `${h % 12 || 12} ${h % 24 < 12 ? 'AM' : 'PM'}`;
const nameOf = (who: string) => (/^\+\d{7,15}$/.test(who) ? phoneInfo(who).text : who);

/**
 * Your day of calls as one line. Calls you made stand on it, calls you got hang under it, and the
 * height is how long you talked. Point at a mark to read it, press it to open the call.
 */
export function DayLine({ calls, now }: { calls: DayCall[]; now: Date | null }) {
  const router = useRouter();
  const [on, setOn] = useState<string | null>(null);
  // Hours count on past midnight, so a night shift stays one line.
  const base = midnightOf(Math.min(...calls.map((c) => Date.parse(c.at))));
  const hourOf = (iso: string) => (Date.parse(iso) - base) / 3600_000;
  const span = daySpan(calls.map((c) => hourOf(c.at)), now ? Math.floor(hourOf(now.toISOString())) : null);
  const nowAt = now ? ((hourOf(now.toISOString()) - span.from) / (span.to - span.from)) * 100 : null;
  const marks = placeMarks(calls, hourOf, span, nowAt === null ? 99.4 : Math.min(99.4, Math.max(6, nowAt - 0.7)));
  const order = [...marks].sort((a, b) => a.left - b.left);
  const at = order.findIndex((m) => m.call.id === on);
  const active = at >= 0 ? order[at] : null;
  const open = (id: string) => router.push(`/v2/calls?call=${id}`);
  const words = (c: DayCall) => `${dispositionLabel(c.label) ?? RESULT_STYLE[c.label]?.label ?? c.label.replace(/_/g, ' ')}${c.seconds > 0 ? `, ${formatDuration(c.seconds)}` : ''}`;
  const time = (c: DayCall) => new Date(c.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const hasIncoming = calls.some((c) => c.direction === 'incoming');

  return (
    <div
      className="dl" tabIndex={0} role="group" onMouseLeave={() => setOn(null)} onBlur={() => setOn(null)}
      aria-label={active ? `${nameOf(active.call.who)}, ${words(active.call)}, ${time(active.call)}. Press Enter to open.` : `${calls.length} calls on a time line. Use the arrow keys to go through them.`}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); const n = e.key === 'ArrowRight' ? Math.min(order.length - 1, at + 1) : Math.max(0, at < 0 ? order.length - 1 : at - 1); setOn(order[n]?.call.id ?? null); }
        else if (e.key === 'Enter' && active) { e.preventDefault(); open(active.call.id); }
      }}
    >
      <div className="dl-plot" data-incoming={hasIncoming}>
        {marks.map((m) => (
          <button
            key={m.call.id} type="button" tabIndex={-1} aria-hidden="true" className="dl-mark" data-dir={m.call.direction} data-kind={m.call.kind} data-on={m.call.id === on}
            style={{ left: `${m.left}%`, ['--h' as string]: `${m.height}%` }} onMouseEnter={() => setOn(m.call.id)} onClick={() => open(m.call.id)}
          ><i /></button>
        ))}
        {nowAt !== null && nowAt <= 100 && <span className="dl-now" style={{ left: `${nowAt}%` }} aria-hidden="true" />}
        {active && (
          <div className="dl-tip" data-side={active.left > 60 ? 'left' : 'right'} data-dir={active.call.direction} style={{ left: `${active.left}%` }}>
            <b>{nameOf(active.call.who)}</b><span>{words(active.call)}</span><small>{active.call.direction === 'incoming' ? 'Called you' : 'You called'}, {time(active.call)}</small>
          </div>
        )}
      </div>
      <div className="dl-hours" aria-hidden="true">{hourTicks(span).map((h) => <span key={h} style={{ left: `${((h - span.from) / (span.to - span.from)) * 100}%` }}>{hourName(h)}</span>)}</div>
      <div className="dl-key"><span><i data-k="talked" />Talked</span>{calls.some((c) => c.kind === 'good') && <span><i data-k="good" />Good result</span>}<span><i data-k="none" />Nobody answered</span>{hasIncoming && <span>Under the line: they called you</span>}</div>
    </div>
  );
}
