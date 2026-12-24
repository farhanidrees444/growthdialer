/**
 * The day drawn as one line: every call is a mark at the time it happened, as
 * tall as the talk was long. Pure, so it is tested.
 */
export interface DayCall {
  id: string; at: string; who: string; direction: 'incoming' | 'outgoing'; seconds: number;
  /** talked: a person picked up. good: a result worth having. message: the receptionist or voicemail took it. none: nobody spoke. */
  kind: 'talked' | 'good' | 'message' | 'none';
  label: string;
}
export interface Mark { call: DayCall; left: number; height: number }

/** The hours to show: from the first call (or the current hour) to the last, never fewer than six. Whole hours since midnight. */
export function daySpan(hours: number[], nowHour: number | null): { from: number; to: number } {
  const all = nowHour === null ? hours : [...hours, nowHour];
  let from = Math.floor(Math.min(...all)), to = Math.floor(Math.max(...all)) + 1;
  while (to - from < 6) { if (to < 24) to += 1; else from -= 1; if (to - from < 6 && from > 0) from -= 1; }
  return { from, to };
}

/** How tall a mark is, in percent of the space. Two minutes of talk is clearly more than ten seconds; an hour does not flatten the rest. */
export function markHeight(c: Pick<DayCall, 'kind' | 'seconds'>): number {
  if (c.kind === 'none') return 14;
  return Math.round(26 + 74 * Math.min(1, Math.sqrt(Math.max(0, c.seconds) / 600)));
}

/** Places the marks. Calls made in the same minute stand next to each other instead of on top of each other. */
export function placeMarks(calls: DayCall[], hourOf: (iso: string) => number, span: { from: number; to: number }, edge = 99.4, gap = 0.9): Mark[] {
  const width = span.to - span.from;
  const sorted = [...calls].sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
  const step = Math.min(gap, edge / Math.max(1, sorted.length + 1));
  let last = -Infinity;
  const out = sorted.map((call) => {
    const left = Math.max(((hourOf(call.at) - span.from) / width) * 100, last + step);
    last = left;
    return { call, left, height: markHeight(call) };
  });
  // A crowd at the end is pushed back, so no call stands after the present moment or off the line.
  let limit = edge;
  for (let i = out.length - 1; i >= 0 && out[i].left > limit; i -= 1) { out[i].left = limit; limit -= step; }
  return out;
}

/** Hour names under the line: every hour when there is room, every second or third when not. */
export function hourTicks(span: { from: number; to: number }): number[] {
  const width = span.to - span.from, every = width > 16 ? 3 : width > 9 ? 2 : 1;
  return Array.from({ length: width + 1 }, (_, i) => span.from + i).filter((h) => (h - span.from) % every === 0 && h < span.to);
}
