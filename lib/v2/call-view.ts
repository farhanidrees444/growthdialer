/**
 * Version 2: the one place that decides what a call "is" for every page
 * (Home, Calls, Inbox, Reports). Pages never re-derive these from raw rows.
 */

export interface CallRowLite {
  id: string;
  direction: 'inbound' | 'outbound' | string | null;
  status: string | null;
  disposition: string | null;
  answered_at: string | null;
  duration_seconds: number | null;
  from_number: string | null;
  to_number: string | null;
  created_at: string;
  started_at?: string | null;
  lead_id?: string | null;
  leads?: { name?: string | null; company?: string | null } | null;
}

export type CallResult = 'connected' | 'missed' | 'voicemail' | 'no_answer';

const POSITIVE = new Set(['interested', 'callback', 'meeting_booked']);

/** Voicemail picked up: we left a message ('voicemail') or only reached it ('got_voicemail'). */
function reachedVoicemail(row: CallRowLite): boolean {
  return row.disposition === 'voicemail' || row.disposition === 'got_voicemail' || row.status === 'voicemail';
}

export function isConnected(row: CallRowLite): boolean {
  return Boolean(row.answered_at) && !reachedVoicemail(row);
}

export function callResult(row: CallRowLite): CallResult {
  if (reachedVoicemail(row)) return 'voicemail';
  if (isConnected(row)) return 'connected';
  return row.direction === 'inbound' ? 'missed' : 'no_answer';
}

export function contactLabel(row: CallRowLite): string {
  const name = row.leads?.name?.trim();
  // Imports without a name were stored as "Unknown Lead": the number says more.
  if (name && !/^unknown\b/i.test(name)) return name;
  const number = (row.direction === 'inbound' ? row.from_number : row.to_number)?.trim() ?? '';
  // Callers who hide their number arrive as "Restricted@host" or similar.
  return /^\+?\d{7,15}$/.test(number) ? number : 'Hidden number';
}

/** Local calendar day (YYYY-MM-DD) and hour (0–23) of a timestamp in a time zone. */
export function localDayHour(iso: string, timeZone: string): { day: string; hour: number } {
  const d = new Date(iso);
  const day = d.toLocaleDateString('en-CA', { timeZone });
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', hour12: false }).format(d),
  ) % 24;
  return { day, hour };
}

export interface DaySummary {
  calls: number;
  outgoing: number;
  incoming: number;
  connected: number;
  connectRate: number;
  talkSeconds: number;
  avgTalkSeconds: number;
  meetings: number;
  positive: number;
  byHour: Array<{ hour: number; calls: number; connected: number }>;
}

/** Summarise the calls that fall on `day` (local to `timeZone`). */
export function summarizeDay(rows: CallRowLite[], timeZone: string, day: string): DaySummary {
  const byHour = Array.from({ length: 24 }, (_, hour) => ({ hour, calls: 0, connected: 0 }));
  const s: DaySummary = {
    calls: 0, outgoing: 0, incoming: 0, connected: 0, connectRate: 0,
    talkSeconds: 0, avgTalkSeconds: 0, meetings: 0, positive: 0, byHour,
  };
  for (const row of rows) {
    const local = localDayHour(row.started_at ?? row.created_at, timeZone);
    if (local.day !== day) continue;
    s.calls += 1;
    if (row.direction === 'inbound') s.incoming += 1;
    else s.outgoing += 1;
    byHour[local.hour].calls += 1;
    if (isConnected(row)) {
      s.connected += 1;
      byHour[local.hour].connected += 1;
      s.talkSeconds += Math.max(0, row.duration_seconds ?? 0);
    }
    if (row.disposition === 'meeting_booked') s.meetings += 1;
    if (row.disposition && POSITIVE.has(row.disposition)) s.positive += 1;
  }
  s.connectRate = s.calls ? Math.round((s.connected / s.calls) * 100) : 0;
  s.avgTalkSeconds = s.connected ? Math.round(s.talkSeconds / s.connected) : 0;
  return s;
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  if (m >= 60) return `${Math.floor(m / 60)}h ${m % 60}m`;
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

const RESULT_RANK: Record<CallResult, number> = { connected: 3, voicemail: 2, missed: 1, no_answer: 0 };

function counterpart(row: CallRowLite): string {
  return (row.direction === 'inbound' ? row.from_number : row.to_number) ?? '';
}

/**
 * Older calls were stored once per call leg. Collapse rows that are the same
 * call (same direction and number, started within 20 seconds) into one,
 * keeping the most complete row. Input and output are newest first.
 */
export function mergeLegs<T extends CallRowLite>(rows: T[]): T[] {
  const out: T[] = [];
  for (const row of rows) {
    const at = new Date(row.started_at ?? row.created_at).getTime();
    // Newest first: a twin can only be among the calls just before this one, so look back a few minutes and stop.
    let twinIndex = -1;
    for (let i = out.length - 1; i >= 0; i -= 1) {
      const kept = out[i];
      const gap = Math.abs(new Date(kept.started_at ?? kept.created_at).getTime() - at);
      if (gap <= 20_000 && kept.direction === row.direction && counterpart(kept) === counterpart(row)) twinIndex = i;
      if (gap > 300_000) break;
    }
    if (twinIndex === -1) {
      out.push(row);
      continue;
    }
    const kept = out[twinIndex];
    const better =
      RESULT_RANK[callResult(row)] > RESULT_RANK[callResult(kept)]
      || (RESULT_RANK[callResult(row)] === RESULT_RANK[callResult(kept)]
        && (row.duration_seconds ?? 0) > (kept.duration_seconds ?? 0));
    const winner = better ? row : kept;
    const loser = better ? kept : row;
    out[twinIndex] = {
      ...winner,
      lead_id: winner.lead_id ?? loser.lead_id ?? null,
      leads: winner.leads ?? loser.leads ?? null,
    };
  }
  return out;
}

/** Recordings are offered only for real conversations. */
export const MIN_RECORDING_SECONDS = 30;
