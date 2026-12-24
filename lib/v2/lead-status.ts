/**
 * How a lead's status is stored and read. The database keeps a fixed set of
 * words, without "interested", so an interested lead is stored as reached
 * ("connected") with the outcome "interested" next to it. Every page reads and
 * writes a status through here.
 */
export interface StoredStatus { status?: unknown; disposition?: unknown; dnc?: unknown }

const REACHED = new Set(['connected', 'contacted']);

export function readStatus(row: StoredStatus): string {
  if (row.dnc === true) return 'do_not_call';
  const status = typeof row.status === 'string' && row.status.trim() ? row.status.trim() : 'new';
  return REACHED.has(status) && row.disposition === 'interested' ? 'interested' : status;
}

export function storeStatus(status: string): { status: string; disposition: string | null; dnc: boolean } {
  if (status === 'interested') return { status: 'connected', disposition: 'interested', dnc: false };
  return { status, disposition: null, dnc: status === 'do_not_call' };
}

const FRESH = new Set(['new', 'queued']);

/** A lead nobody gave a status still has one: called without an answer, or reached. "New" is only for people never called. */
export function seenStatus(status: string, past: { tries: number; pickedUp: boolean }): string {
  if (!FRESH.has(status)) return status;
  return past.pickedUp ? 'contacted' : past.tries > 0 ? 'tried' : 'new';
}
