/**
 * Version 2 Reports: turns the list of calls (one item per call, as the Calls
 * page shows them) into the numbers on the Reports page. Pure, so it is tested.
 */
/** Local calendar day (YYYY-MM-DD) and hour of a timestamp; pass `localDayHour` from call-view bound to the viewer's time zone. */
export type ToLocal = (iso: string) => { day: string; hour: number };

export interface ReportCall {
  direction: 'incoming' | 'outgoing';
  result: 'connected' | 'missed' | 'voicemail' | 'no_answer';
  disposition: string | null;
  seconds: number;
  at: string;
}

export interface RangeReport {
  outgoing: number;
  connected: number;
  connectRate: number;
  talkSeconds: number;
  avgTalkSeconds: number;
  positive: number;
  meetings: number;
  incoming: { total: number; answered: number; missed: number; voicemail: number };
  byDay: Array<{ day: string; calls: number; connected: number }>;
  byHour: Array<{ hour: number; calls: number; connected: number }>;
  results: Array<{ key: string; count: number }>;
  /** Calls made by weekday (0 is Monday) and hour. */
  grid: Array<Array<{ calls: number; connected: number }>>;
}

const POSITIVE = new Set(['interested', 'callback', 'meeting_booked']);
const SYSTEM_RESULTS = new Set(['missed', 'forwarded', 'no_answer', 'busy', 'failed']);

/** The last `days` local calendar days, oldest first, ending on `today` (YYYY-MM-DD). */
export function lastDays(today: string, days: number): string[] {
  const [y, m, d] = today.split('-').map(Number);
  const out: string[] = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    out.push(new Date(Date.UTC(y, m - 1, d - i)).toISOString().slice(0, 10));
  }
  return out;
}

export function summarizeRange(calls: ReportCall[], toLocal: ToLocal, today: string, days: number): RangeReport {
  const dayList = lastDays(today, days);
  const byDay = new Map(dayList.map((day) => [day, { day, calls: 0, connected: 0 }]));
  const byHour = Array.from({ length: 24 }, (_, hour) => ({ hour, calls: 0, connected: 0 }));
  const results = new Map<string, number>();
  const r: RangeReport = {
    outgoing: 0, connected: 0, connectRate: 0, talkSeconds: 0, avgTalkSeconds: 0, positive: 0, meetings: 0,
    incoming: { total: 0, answered: 0, missed: 0, voicemail: 0 },
    byDay: [], byHour, results: [],
    grid: Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => ({ calls: 0, connected: 0 }))),
  };

  for (const call of calls) {
    const local = toLocal(call.at);
    const dayRow = byDay.get(local.day);
    if (!dayRow) continue; // outside the chosen range

    if (call.direction === 'incoming') {
      r.incoming.total += 1;
      if (call.result === 'connected') r.incoming.answered += 1;
      else if (call.result === 'voicemail') r.incoming.voicemail += 1;
      else r.incoming.missed += 1;
    } else {
      r.outgoing += 1;
      dayRow.calls += 1;
      byHour[local.hour].calls += 1;
      const [y, m, d] = local.day.split('-').map(Number);
      const cell = r.grid[(new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7][local.hour];
      cell.calls += 1;
      if (call.result === 'connected') cell.connected += 1;
      if (call.result === 'connected') {
        r.connected += 1;
        dayRow.connected += 1;
        byHour[local.hour].connected += 1;
      }
    }
    if (call.result === 'connected') r.talkSeconds += Math.max(0, call.seconds);
    // Only results a person picked. "missed", "forwarded" and a caller's
    // voicemail are set by the system and already counted under incoming calls.
    const picked = call.disposition
      && !SYSTEM_RESULTS.has(call.disposition)
      && !(call.disposition === 'voicemail' && call.direction === 'incoming');
    if (call.disposition && picked) {
      results.set(call.disposition, (results.get(call.disposition) ?? 0) + 1);
      if (call.disposition === 'meeting_booked') r.meetings += 1;
      if (POSITIVE.has(call.disposition)) r.positive += 1;
    }
  }

  const talked = r.connected + r.incoming.answered;
  r.connectRate = r.outgoing ? Math.round((r.connected / r.outgoing) * 100) : 0;
  r.avgTalkSeconds = talked ? Math.round(r.talkSeconds / talked) : 0;
  r.byDay = dayList.map((day) => byDay.get(day)!);
  r.results = [...results.entries()].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count);
  return r;
}
