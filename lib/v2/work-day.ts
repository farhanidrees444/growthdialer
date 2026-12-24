/**
 * A day of work, not a date. Someone who calls from 6 PM to 3 AM has one day, so midnight does not cut it.
 * Calls you made less than four hours apart belong together; a longer rest ends the day.
 */
export const REST = 4 * 3600_000;
const LONGEST = 16 * 3600_000;
export interface WorkDay { from: number; to: number; /** It began before midnight. */ night: boolean }

/** The day that is going on at `now`. `made` are the times of calls you made; `midnight` is the start of today where you are. */
export function workDay(made: number[], now: number, midnight: number): WorkDay {
  const times = made.filter((t) => t <= now).sort((a, b) => a - b);
  const today: WorkDay = { from: midnight, to: now, night: false };
  let i = -1;
  while (i + 1 < times.length && times[i + 1] < midnight) i += 1;
  if (i < 0 || (times[i + 1] ?? now) - times[i] >= REST) return today;
  let start = i;
  while (start > 0 && times[start] - times[start - 1] < REST) start -= 1;
  if (midnight - times[start] > LONGEST) return today;
  let end = i;
  while (end + 1 < times.length && times[end + 1] - times[end] < REST) end += 1;
  // The night is over once you have rested. What comes after it is today.
  return now - times[end] < REST ? { from: times[start], to: now, night: true } : { from: times[end] + REST, to: now, night: false };
}

/** Midnight before `at`, where the user is. */
export function midnightOf(at: number, timeZone?: string): number {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(at));
  const n = (type: string) => Number(p.find((x) => x.type === type)?.value ?? 0);
  return Math.floor(at / 1000) * 1000 - (n('hour') * 3600 + n('minute') * 60 + n('second')) * 1000;
}
