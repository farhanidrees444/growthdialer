/** How long people wait between picking up and being on the user's line. Pure, so it is tested. */
export interface PickupTime {
  calls: number;
  /** Half of the pickups were connected within this many milliseconds. */
  half: number;
  /** Nine in ten were. */
  most: number;
}

/** Longer than this is a clock that is off or a report that came twice, not a wait. */
const LONGEST_MS = 60_000;

/** From the moment the voice service saw the pickup to the moment the two were joined. Null when it cannot be told. */
export function waited(pickedUpAt: string | null, joinedAt: number): number | null {
  const from = Date.parse(pickedUpAt ?? '');
  const ms = Math.round(joinedAt - from);
  return Number.isFinite(ms) && ms <= LONGEST_MS ? Math.max(0, ms) : null;
}

export function pickupTime(waits: number[]): PickupTime | null {
  if (waits.length === 0) return null;
  const sorted = [...waits].sort((a, b) => a - b);
  const at = (share: number) => sorted[Math.max(0, Math.ceil(share * sorted.length) - 1)];
  return { calls: sorted.length, half: at(0.5), most: at(0.9) };
}

/** 840 → "0.8 seconds". */
export const inSeconds = (ms: number): string => `${(ms / 1000).toFixed(1)} seconds`;
