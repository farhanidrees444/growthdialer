/**
 * Version 2 Inbox: one line per caller. Used by the Inbox page and by the
 * count badge in the menu, so both always agree.
 */
export interface InboxCall {
  id: string;
  contact: string;
  number: string | null;
  direction: 'incoming' | 'outgoing';
  result: 'connected' | 'missed' | 'voicemail' | 'no_answer';
  at: string;
}

export interface InboxThread<T extends InboxCall> {
  key: string;
  latest: T;
  count: number;
  /** A connected call with this caller happened after their latest missed call or voicemail. */
  returned: boolean;
}

/** `calls` newest first. Callers who hide their number each get their own line. */
export function inboxThreads<T extends InboxCall>(calls: T[]): Array<InboxThread<T>> {
  const map = new Map<string, InboxThread<T>>();
  for (const c of calls) {
    if (c.direction !== 'incoming' || c.result === 'connected') continue;
    const key = c.number && c.contact !== 'Hidden number' ? c.number : `hidden-${c.id}`;
    const existing = map.get(key);
    if (existing) { existing.count += 1; continue; }
    const returned = calls.some((o) => o.number === c.number && o.result === 'connected' && new Date(o.at) > new Date(c.at));
    map.set(key, { key, latest: c, count: 1, returned });
  }
  return [...map.values()];
}

export function waitingCount(calls: InboxCall[]): number {
  return inboxThreads(calls).filter((t) => !t.returned).length;
}
