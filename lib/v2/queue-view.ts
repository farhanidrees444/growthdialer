/** Sorts the call queue into what to do now and what waits. Pure, so it can be tested. */
import { insideCallingHours, phoneInfo } from './phone-info.ts';

export interface QueueRow { id: string; name: string | null; company: string | null; phone: string | null; status: string | null; callback_at: string | null }
export type QueueTab = 'all' | 'callbacks' | 'new' | 'tried';

const NEVER = new Set(['dnc', 'do_not_call', 'not_interested', 'wrong_number', 'meeting_booked', 'done']);
const NEW = new Set(['', 'new', 'queued']);

export function callable(row: QueueRow): boolean {
  return Boolean(row.phone) && !NEVER.has(row.status ?? '');
}
const isNew = (r: QueueRow) => NEW.has(r.status ?? '');
const isCallback = (r: QueueRow) => r.status === 'callback';

export interface Queue {
  counts: Record<QueueTab, number>;
  /** Promised call backs that are due, the earliest promise first. */
  due: QueueRow[];
  /** Inside calling hours where they are. */
  ready: QueueRow[];
  /** Call backs promised for a later time. */
  booked: QueueRow[];
  /** Outside 8 AM to 9 PM where they are. */
  later: QueueRow[];
  areas: Array<{ code: string; label: string; count: number }>;
}

export function buildQueue(rows: QueueRow[], opts: { tab: QueueTab; q?: string; area?: string; named?: boolean; now?: Date }): Queue {
  const now = opts.now ?? new Date();
  const q = (opts.q ?? '').trim().toLowerCase();
  const digits = q.replace(/\D/g, '');
  const open = rows.filter(callable);

  const areas = new Map<string, { code: string; label: string; count: number }>();
  for (const r of open) {
    const info = phoneInfo(r.phone);
    if (!info.area) continue;
    const label = info.country === 'CA' ? `${info.place}, Canada` : info.place;
    const seen = areas.get(info.area);
    if (seen) seen.count += 1; else areas.set(info.area, { code: info.area, label, count: 1 });
  }

  const matching = open.filter((r) =>
    (!q || (r.name ?? '').toLowerCase().includes(q) || (r.company ?? '').toLowerCase().includes(q)
      || (digits.length > 2 && (r.phone ?? '').includes(digits)) || phoneInfo(r.phone).place.toLowerCase().includes(q))
    && (!opts.area || phoneInfo(r.phone).area === opts.area)
    && (!opts.named || Boolean(r.name?.trim())));

  const counts = {
    all: matching.length,
    callbacks: matching.filter(isCallback).length,
    new: matching.filter(isNew).length,
    tried: matching.filter((r) => !isNew(r) && !isCallback(r)).length,
  };
  const chosen = matching.filter((r) => opts.tab === 'all' || (opts.tab === 'new' ? isNew(r) : opts.tab === 'callbacks' ? isCallback(r) : !isNew(r) && !isCallback(r)));

  const zoneOpen = new Map<string, boolean>();
  const openNow = (phone: string | null) => {
    const tz = phoneInfo(phone).timeZone;
    if (!tz) return true;
    if (!zoneOpen.has(tz)) zoneOpen.set(tz, insideCallingHours(tz, now));
    return zoneOpen.get(tz)!;
  };

  const out: Queue = { counts, due: [], ready: [], booked: [], later: [], areas: [...areas.values()].sort((a, b) => b.count - a.count) };
  for (const r of chosen) {
    if (isCallback(r) && r.callback_at && new Date(r.callback_at) > now) out.booked.push(r);
    else if (!openNow(r.phone)) out.later.push(r);
    else if (isCallback(r)) out.due.push(r);
    else out.ready.push(r);
  }
  const at = (r: QueueRow) => (r.callback_at ? new Date(r.callback_at).getTime() : 0);
  out.due.sort((a, b) => at(a) - at(b));
  out.booked.sort((a, b) => at(a) - at(b));
  return out;
}

export interface WhyCall { label: string; tone: 'violet' | 'green' | 'amber' }

/**
 * The one reason this lead stands out, from what we really know about them. No tag when nothing does.
 * Order: a promise comes first, then proof they pick up, then a warning. A lead nobody called yet gets no tag: most of a fresh list is new.
 */
export function whyCall(lead: { status: string; callbackAt: string | null; tries: number; pickedUp: boolean }, now: Date = new Date()): WhyCall | null {
  if (lead.status === 'callback' && (!lead.callbackAt || new Date(lead.callbackAt) <= now)) return { label: 'Call back due', tone: 'violet' };
  if (lead.pickedUp) return { label: 'Picked up before', tone: 'green' };
  if (lead.tries >= 4) return { label: `${lead.tries} tries, no pickup`, tone: 'amber' };
  return null;
}
