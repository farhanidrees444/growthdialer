/** Sorts the call queue into what to do now and what waits. Pure, so it can be tested. */
import { insideCallingHours, phoneInfo } from './phone-info.ts';

export interface QueueRow { id: string; name: string | null; company: string | null; phone: string | null; status: string | null; callback_at: string | null; source?: string | null; tries?: number; lastAt?: string | null; pickedUp?: boolean; /** Seconds of the longest talk with them. */ talk?: number }
/** Which people to show, by what happened before. */
export type QueueWho = '' | 'never' | 'picked' | 'interested' | 'tired';
export type QueueTab = 'all' | 'callbacks' | 'new' | 'tried';

const NEVER = new Set(['dnc', 'do_not_call', 'not_interested', 'wrong_number', 'meeting_booked', 'done', 'invalid_phone']);
/** Written with a plus and the country code. Anything else cannot be dialed. */
const DIALABLE = /^\+\d{8,15}$/;
/** Tries without a pick-up after which a lead counts as worn out. */
const TIRED = 4;
const NEW = new Set(['', 'new', 'queued']);

export function callable(row: QueueRow): boolean {
  return DIALABLE.test(row.phone ?? '') && !NEVER.has(row.status ?? '');
}
/** On the list, but the number needs fixing before anyone can call it. */
const unreadable = (row: QueueRow) => Boolean(row.phone) && !DIALABLE.test(row.phone ?? '') && (row.status === 'invalid_phone' || !NEVER.has(row.status ?? ''));

/** A pick-up this long was a talk. Shorter ones were a hang-up or a machine, and say nothing good about calling again. */
export const REAL_TALK = 30;

/**
 * Who to call first: people who said they are interested, then people you really talked with, then the least tried.
 * Between two people who are equal, the one with a name comes first: you know whom to ask for.
 * Anyone called in the last 20 hours goes to the end, whatever they said.
 */
export function bestFirst(rows: QueueRow[], now: Date): QueueRow[] {
  const recent = now.getTime() - 20 * 3_600_000;
  const rank = (r: QueueRow) => (r.lastAt && new Date(r.lastAt).getTime() > recent ? 100 : 0)
    + (r.status === 'interested' ? 0 : (r.talk ?? 0) >= REAL_TALK ? 1 : 2 + Math.min(20, r.tries ?? 0)) + (r.name ? 0 : 0.5);
  return rows.map((r, i) => ({ r, i, n: rank(r) })).sort((a, b) => a.n - b.n || a.i - b.i).map((x) => x.r);
}
const isNew = (r: QueueRow) => NEW.has(r.status ?? '') && !r.tries && !r.lastAt;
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
  /** The number is not one we can dial. */
  blocked: QueueRow[];
  lists: Array<{ name: string; count: number }>;
  areas: Array<{ code: string; label: string; count: number }>;
}

export function buildQueue(rows: QueueRow[], opts: { tab: QueueTab; q?: string; area?: string; named?: boolean; who?: QueueWho; list?: string; best?: boolean; grouped?: boolean; only?: Set<string>; hours?: { from: number; to: number }; now?: Date }): Queue {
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

  const lists = new Map<string, number>();
  for (const r of open) if (r.source) lists.set(r.source, (lists.get(r.source) ?? 0) + 1);
  const fits = (r: QueueRow) => (!opts.only || opts.only.has(r.id)) && (!opts.list || r.source === opts.list)
    && (!opts.who || (opts.who === 'never' ? !r.tries && !r.lastAt : opts.who === 'picked' ? r.pickedUp === true : opts.who === 'interested' ? r.status === 'interested' : (r.tries ?? 0) >= TIRED && !r.pickedUp));

  const matching = open.filter((r) => fits(r) &&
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
    if (!zoneOpen.has(tz)) zoneOpen.set(tz, insideCallingHours(tz, now, opts.hours));
    return zoneOpen.get(tz)!;
  };

  const out: Queue = { counts, due: [], ready: [], booked: [], later: [], blocked: opts.tab === 'all' && !q && !opts.area && !opts.named && !opts.who && !opts.only ? rows.filter((r) => unreadable(r) && (!opts.list || r.source === opts.list)) : [],
    lists: [...lists.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count), areas: [...areas.values()].sort((a, b) => b.count - a.count) };
  for (const r of chosen) {
    if (isCallback(r) && r.callback_at && new Date(r.callback_at) > now) out.booked.push(r);
    else if (!openNow(r.phone)) out.later.push(r);
    else if (isCallback(r)) out.due.push(r);
    else out.ready.push(r);
  }
  const at = (r: QueueRow) => (r.callback_at ? new Date(r.callback_at).getTime() : 0);
  out.due.sort((a, b) => at(a) - at(b));
  out.booked.sort((a, b) => at(a) - at(b));
  if (opts.best) { out.ready = bestFirst(out.ready, now); out.later = bestFirst(out.later, now); }
  if (opts.grouped) { out.ready = byCompany(out.ready); out.later = byCompany(out.later); }
  return out;
}

/** People of one company next to each other, the company with the best person first. People without a company come last, in the order given. */
export function byCompany(rows: QueueRow[]): QueueRow[] {
  const groups = new Map<string, QueueRow[]>();
  for (const r of rows) { const key = r.company?.trim().toLowerCase() ?? ''; groups.set(key, [...(groups.get(key) ?? []), r]); }
  const alone = groups.get('') ?? [];
  groups.delete('');
  return [...[...groups.values()].flat(), ...alone];
}

export interface WhyCall { label: string; tone: 'violet' | 'green' | 'amber' }

/**
 * The one reason this lead stands out, from what we really know about them. No tag when nothing does.
 * Order: a promise comes first, then proof they pick up, then a warning. A lead nobody called yet gets no tag: most of a fresh list is new.
 */
export function whyCall(lead: { status: string; callbackAt: string | null; tries: number; pickedUp: boolean }, now: Date = new Date()): WhyCall | null {
  if (lead.status === 'callback' && (!lead.callbackAt || new Date(lead.callbackAt) <= now)) return { label: 'Call back due', tone: 'violet' };
  if (lead.status === 'interested') return { label: 'Interested', tone: 'green' };
  if (lead.pickedUp) return { label: 'Picked up before', tone: 'green' };
  if (lead.tries >= 4) return { label: `${lead.tries} tries, no pickup`, tone: 'amber' };
  return null;
}
