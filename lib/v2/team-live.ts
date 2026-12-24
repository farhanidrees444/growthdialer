/** What each person is doing on the phone at this moment, read from their newest calls. */
export interface LiveRow {
  user_id: string; status: string | null; direction: string | null; answered_at: string | null; ended_at: string | null; created_at: string;
  from_number: string | null; to_number: string | null; lead_id?: string | null; leads?: { name: string | null; company: string | null } | null;
}
export interface LiveNow { id: string; state: 'talking' | 'ringing'; lines: number; since: string; incoming: boolean; who: string | null; company: string | null; number: string | null }

const RING = 75_000, TALK = 2 * 3600_000;
const OVER = new Set(['completed', 'missed', 'voicemail', 'failed', 'no_answer', 'busy', 'forwarded', 'canceled', 'cancelled', 'declined']);

/** Rows must be the newest first. A call that never got its end written down stops counting by itself. */
export function liveNow(rows: LiveRow[], now: number): LiveNow[] {
  const people = new Map<string, LiveRow[]>();
  for (const r of rows) people.set(r.user_id, [...(people.get(r.user_id) ?? []), r]);
  const out: LiveNow[] = [];
  for (const [id, list] of people) {
    const open = list.filter((r) => !r.ended_at && !OVER.has(r.status ?? ''));
    const talk = open.find((r) => r.answered_at && now - Date.parse(r.answered_at) < TALK);
    // Someone who made or finished a later call is not on the older one any more.
    const stale = talk && list.some((r) => r !== talk && Date.parse(r.created_at) > Date.parse(talk.answered_at!) + 5000 && (r.answered_at || r.direction !== 'inbound'));
    const ringing = open.filter((r) => !r.answered_at && now - Date.parse(r.created_at) < RING);
    const on = talk && !stale ? talk : ringing[0];
    if (!on) continue;
    const incoming = on.direction === 'inbound', name = on.leads?.name?.trim();
    out.push({
      id, state: on === talk ? 'talking' : 'ringing', lines: on === talk ? 1 : new Set(ringing.map((r) => r.to_number)).size, since: on === talk ? on.answered_at! : on.created_at, incoming,
      who: name && !/^unknown\b/i.test(name) ? name : null, company: on.leads?.company ?? null, number: incoming ? on.from_number : on.to_number,
    });
  }
  return out;
}
