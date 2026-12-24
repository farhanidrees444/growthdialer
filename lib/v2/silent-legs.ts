export interface WatchedLeg { id: string; status: string; is_winner: boolean; telnyx_call_id: string | null; created_at: string; updated_at: string }

/** A phone rings for 30 seconds at most. After this long the end of the call was missed. */
export const RINGS_MS = 50_000;
/** Someone picked up but it was never said who. The detection takes a few seconds. */
export const UNCLEAR_MS = 60_000;

/** Lines nothing was heard of for longer than a call can take. Pure, so it is tested. */
export function silentLegs(legs: WatchedLeg[], now: number): WatchedLeg[] {
  return legs.filter((l) => {
    if (l.is_winner) return false;
    if (l.status === 'dialing' || l.status === 'ringing') return now - Date.parse(l.created_at) > RINGS_MS;
    return l.status === 'answered' && now - Date.parse(l.updated_at) > UNCLEAR_MS;
  });
}
