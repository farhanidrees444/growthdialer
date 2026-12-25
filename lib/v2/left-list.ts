/**
 * A power dialing list that was left in the middle: the page was reloaded, or another page was opened.
 * Kept in this browser tab only, for the person who was dialing. Pure, so it is tested.
 */
export interface LeftList<L> { queue: L[]; next: number }
const KEEP_MS = 12 * 60 * 60 * 1000;

export function writeLeft<L>(list: LeftList<L>, user: string, now: number): string {
  return JSON.stringify({ user, at: now, queue: list.queue, next: list.next });
}

/** Null when there is nothing to go on with, it is too old, or someone else was dialing. */
export function readLeft<L extends { id: string }>(raw: string | null, user: string, now: number): LeftList<L> | null {
  if (!raw || !user) return null;
  try {
    const kept = JSON.parse(raw) as { user?: unknown; at?: unknown; queue?: unknown; next?: unknown };
    if (kept.user !== user || typeof kept.at !== 'number' || kept.at > now || now - kept.at > KEEP_MS) return null;
    if (!Array.isArray(kept.queue) || !Number.isInteger(kept.next) || (kept.next as number) < 0 || (kept.next as number) >= kept.queue.length) return null;
    if (!kept.queue.every((l) => l && typeof l === 'object' && typeof (l as { id?: unknown }).id === 'string')) return null;
    return { queue: kept.queue as L[], next: kept.next as number };
  } catch {
    return null;
  }
}
