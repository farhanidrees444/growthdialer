import { callResult, contactLabel, type CallRowLite } from './call-view.ts';

export interface OpenTalk { id: string; contact: string; company: string | null; number: string | null; seconds: number; at: string }

/** Talks of the last three days that ended without a result, one per person, newest first. A later call with a result settles it. */
export function openTalks(rows: CallRowLite[], now: Date): OpenTalk[] {
  const settled = new Set<string>();
  const open: OpenTalk[] = [];
  for (const row of rows) {
    if (row.direction === 'inbound' || !row.to_number || settled.has(row.to_number)) continue;
    if (now.getTime() - new Date(row.created_at).getTime() > 3 * 86_400_000) break;
    if (row.disposition) { settled.add(row.to_number); continue; }
    if (callResult(row) !== 'connected' || (row.duration_seconds ?? 0) < 15) continue;
    settled.add(row.to_number);
    open.push({ id: row.id, contact: contactLabel(row), company: row.leads?.company ?? null, number: row.to_number, seconds: row.duration_seconds ?? 0, at: row.started_at ?? row.created_at });
  }
  return open;
}
