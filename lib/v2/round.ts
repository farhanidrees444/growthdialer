/**
 * Who is called next when several people are called at once. Pure, so it is tested.
 *
 * A lead counts as called only when their phone rang to the end or someone picked up. A call that never went out is
 * tried again in the next round. A phone we stopped because someone else picked up first is called once more, after everyone else.
 */
export interface RoundLeg { lead_id: string | null; status: string; telnyx_call_id?: string | null }

/** Nobody is called more often than this in one session. */
const MOST_CALLS = 2;

/** The call was never placed: the voice service did not take it. */
export const neverPlaced = (leg: RoundLeg): boolean => leg.status === 'failed' && !leg.telnyx_call_id;

/** The leads the next round leaves out. `again` is the second pass, once the list is through. */
export function leaveOut(legs: RoundLeg[], again: boolean): string[] {
  const byLead = new Map<string, RoundLeg[]>();
  for (const leg of legs) if (leg.lead_id) byLead.set(leg.lead_id, [...(byLead.get(leg.lead_id) ?? []), leg]);
  return [...byLead].filter(([, tries]) => {
    if (tries.length >= MOST_CALLS) return true;
    return !tries.every((t) => neverPlaced(t) || (again && t.status === 'canceled'));
  }).map(([id]) => id);
}

/** Leads who get another call before the session is over. */
export function comesBack(legs: RoundLeg[]): Set<string> {
  const out = new Set(leaveOut(legs, true));
  return new Set(legs.map((l) => l.lead_id).filter((id): id is string => Boolean(id) && !out.has(id as string)));
}

/** The voice service says that no more calls fit at this moment. Its words differ, so the known ones are looked for.
 * A 429 that is still there after a second try counts too: the round waits, and nobody is used up. */
export function noRoom(status: number, body: string): boolean {
  return status === 429 || ((status === 403 || status === 422 || status === 503) && /channel limit|concurrent|calls? limit|limit (exceeded|reached)|too many calls/i.test(body));
}
