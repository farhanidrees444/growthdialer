/** Times people agree on: a call back or a meeting, in your time and in theirs. */

/** What a date and time field holds, as a moment. Null when it is empty or not a real time. */
export function pickedTime(value: string): Date | null {
  if (!value) return null;
  const at = new Date(value);
  return Number.isNaN(at.getTime()) ? null : at;
}

/** A moment as a date and time field writes it, in the time of this device. */
export function fieldTime(at: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}T${two(at.getHours())}:${two(at.getMinutes())}`;
}

/** The same moment where they are. Empty when we do not know the place, or when it is the same clock as yours. */
export function theirTime(at: Date, theirZone: string | null, myZone: string): string {
  if (!theirZone) return '';
  const say = (timeZone: string) => at.toLocaleString('en-US', { timeZone, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const theirs = say(theirZone);
  return theirs === say(myZone) ? '' : theirs;
}

const stamp = (at: Date) => at.toISOString().replace(/[-:]|\.\d{3}/g, '');
const safe = (s: string) => s.replace(/[\r\n]+/g, ' ').replace(/([\\;,])/g, '\\$1');

/** A half hour meeting as a calendar file. Every calendar opens it. */
export function calendarFile(m: { id: string; at: Date; who: string; number?: string | null }, now: Date = new Date()): string {
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//GrowthDialer//Meeting//EN', 'BEGIN:VEVENT',
    `UID:${safe(m.id)}@growthdialer.com`, `DTSTAMP:${stamp(now)}`, `DTSTART:${stamp(m.at)}`, `DTEND:${stamp(new Date(m.at.getTime() + 30 * 60_000))}`,
    `SUMMARY:${safe(`Meeting with ${m.who}`)}`, ...(m.number ? [`DESCRIPTION:${safe(`Phone: ${m.number}`)}`] : []),
    'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n');
}
