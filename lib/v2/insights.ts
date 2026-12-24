/**
 * The numbers behind Home and Reports: what happened, how it compares with the
 * time before, where calls stop on the way to a meeting, and what works best.
 * Pure, so it is tested. Rows are one per call, newest first.
 */
import { lastDays, summarizeRange, type RangeReport, type ReportCall, type ToLocal } from './report-view.ts';
import { phoneInfo } from './phone-info.ts';

export interface InsightCall extends ReportCall { from: string | null; to: string | null; list?: string | null }

/** A pick-up counts as a conversation from this length on. The same length that makes a call worth recording. */
export const CONVERSATION_SECONDS = 30;
/** Fewer calls than this say nothing about an hour, a number or a place. */
export const ENOUGH_CALLS = 10;
const POSITIVE = new Set(['interested', 'callback', 'meeting_booked']);

export interface Tally { made: number; pickups: number; conversations: number; interested: number; meetings: number; talkSeconds: number; incoming: number; answered: number }
export interface Slice { key: string; made: number; pickups: number }
export interface BestHour { hour: number; rate: number; usual: number; calls: number }
export interface Insights {
  days: number;
  now: Tally;
  /** The same length of time just before. For today: yesterday up to this time of day. */
  before: Tally;
  /** One bar each: hours for today, days for longer periods. */
  series: Slice[];
  /** One point a day for this period and the same length before it. At least 14 days. */
  daily: Array<{ day: string } & Tally>;
  numbers: Array<Slice & { talkSeconds: number; meetings: number }>;
  places: Slice[];
  /** The lists the called leads came from. */
  lists: Array<Slice & { meetings: number }>;
  /** The best hour to call, on the clock of the people called. */
  best: BestHour | null;
  report: RangeReport;
  /** Which call reaches people: the first one to them, the second, and so on. The last row holds everything after that. */
  tries: Array<{ nth: number; made: number; pickups: number }>;
  /** How long the talks lasted. */
  lengths: Array<{ key: LengthKey; count: number }>;
  /** People who called and got nobody: how many you called back, and how soon. */
  returned: { missed: number; back: number; minutes: number | null };
  /** When people call you, on your own clock. */
  incomingHours: Array<{ hour: number; calls: number; answered: number }>;
}
export type LengthKey = 'under10' | 'under30' | 'under120' | 'under300' | 'over300';
export const LENGTH_WORDS: Record<LengthKey, string> = { under10: 'Under 10 sec', under30: '10 to 30 sec', under120: '30 sec to 2 min', under300: '2 to 5 min', over300: 'Over 5 min' };
export const TRY_ROWS = 6;
const lengthOf = (s: number): LengthKey => (s < 10 ? 'under10' : s < 30 ? 'under30' : s < 120 ? 'under120' : s < 300 ? 'under300' : 'over300');

const zero = (): Tally => ({ made: 0, pickups: 0, conversations: 0, interested: 0, meetings: 0, talkSeconds: 0, incoming: 0, answered: 0 });

const reached = (c: ReportCall) => c.result === 'connected' || POSITIVE.has(c.disposition ?? '');

/** Each step is part of the one before it, so the steps never grow on the way to a meeting. */
export function add(t: Tally, c: ReportCall): Tally {
  // A result only a conversation can give means they talked, even when the line did not report the pick-up.
  const good = POSITIVE.has(c.disposition ?? '');
  const up = reached(c);
  if (up) t.talkSeconds += Math.max(0, c.seconds);
  if (c.direction === 'incoming') { t.incoming += 1; if (up) t.answered += 1; return t; }
  t.made += 1;
  if (!up) return t;
  t.pickups += 1;
  if (good || c.seconds >= CONVERSATION_SECONDS) t.conversations += 1;
  if (good) t.interested += 1;
  if (c.disposition === 'meeting_booked') t.meetings += 1;
  return t;
}

const clocks = new Map<string, Intl.DateTimeFormat>();
const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
/** Weekday (0 is Monday) and hour on the clock of the person called. That is what decides whether they pick up, not the clock of the caller. */
export function theirTime(iso: string, timeZone: string | null): { weekday: number; hour: number } | null {
  if (!timeZone) return null;
  let f = clocks.get(timeZone);
  if (!f) { f = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short', hour: '2-digit', hourCycle: 'h23' }); clocks.set(timeZone, f); }
  const parts = f.formatToParts(new Date(iso));
  return { weekday: WEEK.indexOf(parts.find((p) => p.type === 'weekday')?.value ?? 'Mon'), hour: Number(parts.find((p) => p.type === 'hour')?.value ?? 0) % 24 };
}

export const rate = (part: number, whole: number): number => (whole > 0 ? Math.round((part / whole) * 100) : 0);

/** The change against the time before, in percent. Null when there is nothing to compare with. */
export function change(now: number, before: number): number | null {
  return before > 0 ? Math.round(((now - before) / before) * 100) : null;
}

/** How many days of calls are needed to fill every part for a period of `days`. */
export const daysToRead = (days: number): number => Math.max(30, days * 2);

export function buildInsights(calls: InsightCall[], opts: { days: number; toLocal: ToLocal; now: Date }): Insights {
  const { days, toLocal, now } = opts;
  const today = toLocal(now.toISOString()).day;
  const inRange = new Set(lastDays(today, days));
  const earlier = new Set(lastDays(today, days * 2).slice(0, days));
  const span = lastDays(today, Math.max(14, days * 2));
  const daily = new Map(span.map((day) => [day, { day, ...zero() }]));
  const dayAgo = now.getTime() - 86_400_000;

  const out = { now: zero(), before: zero() };
  const hours = Array.from({ length: 24 }, (_, h): Slice => ({ key: String(h), made: 0, pickups: 0 }));
  const allHours = hours.map((h) => ({ ...h }));
  const incomingHours = Array.from({ length: 24 }, (_, hour) => ({ hour, calls: 0, answered: 0 }));
  const numbers = new Map<string, Insights['numbers'][number]>();
  const places = new Map<string, Slice>();
  const lists = new Map<string, Insights['lists'][number]>();
  const current: InsightCall[] = [];
  const grid = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => ({ calls: 0, connected: 0 })));

  for (const c of calls) {
    const { day, hour } = toLocal(c.at);
    const row = daily.get(day);
    if (row) add(row, c);
    const outgoing = c.direction === 'outgoing';
    const up = reached(c) ? 1 : 0;
    const there = outgoing ? theirTime(c.at, phoneInfo(c.to).timeZone) : null;
    if (there) { allHours[there.hour].made += 1; allHours[there.hour].pickups += up; }
    if (earlier.has(day) && (days > 1 || new Date(c.at).getTime() <= dayAgo)) add(out.before, c);
    if (!inRange.has(day)) continue;
    current.push(c);
    add(out.now, c);
    if (!outgoing) { incomingHours[hour].calls += 1; incomingHours[hour].answered += up; continue; }
    hours[hour].made += 1; hours[hour].pickups += up;
    if (there) { grid[there.weekday][there.hour].calls += 1; grid[there.weekday][there.hour].connected += up; }
    if (c.from) {
      const n = numbers.get(c.from) ?? { key: c.from, made: 0, pickups: 0, talkSeconds: 0, meetings: 0 };
      n.made += 1; n.pickups += up; n.talkSeconds += up ? Math.max(0, c.seconds) : 0; n.meetings += up && c.disposition === 'meeting_booked' ? 1 : 0;
      numbers.set(c.from, n);
    }
    if (c.list) {
      const l = lists.get(c.list) ?? { key: c.list, made: 0, pickups: 0, meetings: 0 };
      l.made += 1; l.pickups += up; l.meetings += c.disposition === 'meeting_booked' ? 1 : 0; lists.set(c.list, l);
    }
    const place = phoneInfo(c.to).place;
    if (place) {
      const p = places.get(place) ?? { key: place, made: 0, pickups: 0 };
      p.made += 1; p.pickups += up; places.set(place, p);
    }
  }

  // Oldest first: the how-manieth call to a person this is, and when a missed caller was called back.
  const tries = Array.from({ length: TRY_ROWS }, (_, i) => ({ nth: i + 1, made: 0, pickups: 0 }));
  const lengths = new Map<LengthKey, number>((Object.keys(LENGTH_WORDS) as LengthKey[]).map((k) => [k, 0]));
  const called = new Map<string, number>(), reachedOnce = new Set<string>(), waitingSince = new Map<string, number>();
  const waits: number[] = [];
  let missed = 0;
  for (let i = calls.length - 1; i >= 0; i -= 1) {
    const c = calls[i], inside = inRange.has(toLocal(c.at).day), at = new Date(c.at).getTime(), up = reached(c);
    if (c.direction === 'incoming') {
      if (!c.from || !/^\+?\d{7,}$/.test(c.from)) continue;
      if (up) { waitingSince.delete(c.from); continue; }
      if (inside && !waitingSince.has(c.from)) { missed += 1; waitingSince.set(c.from, at); }
      continue;
    }
    if (!c.to) continue;
    const nth = (called.get(c.to) ?? 0) + 1;
    called.set(c.to, nth);
    const since = waitingSince.get(c.to);
    if (since !== undefined) { waits.push(Math.max(0, Math.round((at - since) / 60_000))); waitingSince.delete(c.to); }
    // Only until they pick up for the first time: calls to someone you already talk to say nothing about trying again.
    const known = reachedOnce.has(c.to);
    if (up) reachedOnce.add(c.to);
    if (!inside) continue;
    if (!known) { const row = tries[Math.min(nth, TRY_ROWS) - 1]; row.made += 1; row.pickups += up ? 1 : 0; }
    if (up) { const k = lengthOf(Math.max(0, c.seconds)); lengths.set(k, (lengths.get(k) ?? 0) + 1); }
  }
  waits.sort((a, b) => a - b);

  const used = hours.filter((h) => h.made > 0).map((h) => Number(h.key));
  const from = Math.min(8, ...used), to = Math.max(17, ...used);
  const series = days === 1 ? hours.slice(from, to + 1)
    : [...inRange].map((day) => ({ key: day, made: daily.get(day)?.made ?? 0, pickups: daily.get(day)?.pickups ?? 0 }));

  const total = allHours.reduce((s, h) => ({ made: s.made + h.made, pickups: s.pickups + h.pickups }), { made: 0, pickups: 0 });
  const top = allHours.filter((h) => h.made >= ENOUGH_CALLS && h.pickups > 0 && Number(h.key) >= 8 && Number(h.key) < 21).sort((a, b) => b.pickups / b.made - a.pickups / a.made)[0];
  const usual = rate(total.pickups, total.made);
  // An hour is worth naming only when it beats the usual hour.
  const best = top && rate(top.pickups, top.made) > usual && sureGap(top, { made: total.made - top.made, pickups: total.pickups - top.pickups }) ? { hour: Number(top.key), rate: rate(top.pickups, top.made), usual, calls: top.made } : null;

  const byMade = <T extends Slice>(m: Map<string, T>) => [...m.values()].sort((a, b) => b.made - a.made);
  return {
    days, now: out.now, before: out.before, series, daily: [...daily.values()],
    numbers: byMade(numbers), places: byMade(places).slice(0, 8), lists: byMade(lists).slice(0, 8), best,
    incomingHours, tries, lengths: [...lengths.entries()].map(([key, count]) => ({ key, count })),
    returned: { missed, back: waits.length, minutes: waits.length ? waits[Math.floor((waits.length - 1) / 2)] : null },
    // Results are those of the calls you made, so they add up with the steps to a meeting.
    report: { ...summarizeRange(current, toLocal, today, days), grid, results: summarizeRange(current.filter((c) => c.direction === 'outgoing'), toLocal, today, days).results },
  };
}

export interface Advice { kind: 'hour' | 'number' | 'talk' | 'missed' | 'tries' | 'back'; text: string; more: string; href: string; action: string }

/** Is the gap between two shares more than chance? Two standard errors, the usual bar. */
export function sureGap(a: { made: number; pickups: number }, b: { made: number; pickups: number }): boolean {
  if (!a.made || !b.made) return false;
  const all = (a.pickups + b.pickups) / (a.made + b.made), error = Math.sqrt(all * (1 - all) * (1 / a.made + 1 / b.made));
  return error > 0 && Math.abs(a.pickups / a.made - b.pickups / b.made) / error >= 1.96;
}

const hourText = (h: number) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;

/** What to do next, from the numbers alone. Says nothing when there are too few calls to be sure. */
export function adviceFrom(i: Pick<Insights, 'now' | 'numbers' | 'best'> & Partial<Pick<Insights, 'tries' | 'returned'>>): Advice[] {
  const out: Advice[] = [];
  if (i.best && i.best.rate - i.best.usual >= 5) {
    out.push({ kind: 'hour', text: `Call people at ${hourText(i.best.hour)} their time`, more: `${i.best.rate}% pick up then. Your usual is ${i.best.usual}%.`, href: '/v2/dialer', action: 'Open the Dialer' });
  }
  const solid = i.numbers.filter((n) => n.made >= ENOUGH_CALLS * 2);
  if (solid.length > 1) {
    const ranked = [...solid].sort((a, b) => a.pickups / a.made - b.pickups / b.made);
    const low = ranked[0], high = ranked[ranked.length - 1];
    if (rate(high.pickups, high.made) - rate(low.pickups, low.made) >= 10 && sureGap(low, high)) {
      out.push({ kind: 'number', text: `Rest ${phoneInfo(low.key).text}`, more: `${rate(low.pickups, low.made)}% pick up from it, ${rate(high.pickups, high.made)}% from ${phoneInfo(high.key).text}.`, href: '/v2/numbers', action: 'Open Numbers' });
    }
  }
  if (i.now.pickups >= ENOUGH_CALLS && rate(i.now.conversations, i.now.pickups) < 40) {
    out.push({ kind: 'talk', text: 'Work on your first line', more: `${rate(i.now.pickups - i.now.conversations, i.now.pickups)}% of pick-ups end within ${CONVERSATION_SECONDS} seconds.`, href: '/v2/calls?show=connected', action: 'Listen to calls' });
  }
  // Later calls that still reach people are worth making; most people stop too early.
  const again = (i.tries ?? []).filter((t) => t.nth >= 3).reduce((sum, t) => ({ made: sum.made + t.made, pickups: sum.pickups + t.pickups }), { made: 0, pickups: 0 });
  if (again.made >= ENOUGH_CALLS * 2 && rate(again.pickups, again.made) >= 10) {
    out.push({ kind: 'tries', text: 'Keep calling after the second try', more: `${rate(again.pickups, again.made)}% of third and later calls reach someone who had not picked up before.`, href: '/v2/dialer', action: 'Open the Dialer' });
  }
  const waiting = i.returned ? i.returned.missed - i.returned.back : 0;
  if (waiting >= 3) out.push({ kind: 'back', text: `Call back ${waiting} people who called you`, more: `${i.returned!.back} of ${i.returned!.missed} missed callers got a call back.`, href: '/v2/inbox', action: 'Open Inbox' });
  const lost = i.returned ? 0 : i.now.incoming - i.now.answered;
  if (lost >= 3 && rate(lost, i.now.incoming) >= 30) {
    out.push({ kind: 'missed', text: `${lost} callers did not reach you`, more: `That is ${rate(lost, i.now.incoming)}% of the people who called you.`, href: '/v2/inbox', action: 'Open Inbox' });
  }
  return out.slice(0, 4);
}
