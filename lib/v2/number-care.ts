/**
 * How each of our phone numbers is doing, and where the people we call are compared with where our numbers are.
 * Everything is worked out from the calls themselves: a number that people stop answering shows it there first.
 * Pure, so it is tested.
 */
import { rate, sureGap, type InsightCall } from './insights.ts';
import { lastDays, type ToLocal } from './report-view.ts';
import { phoneInfo } from './phone-info.ts';

export interface NumberDay { key: string; made: number; pickups: number }
export interface NumberUse {
  phone: string; days: NumberDay[]; made: number; pickups: number; conversations: number; meetings: number; talkSeconds: number; incoming: number; answered: number;
  lastAt: string | null; firstAt: string | null;
  /** This week, and the three weeks before it. */
  week: { made: number; pickups: number }; earlier: { made: number; pickups: number };
}
export type CareLevel = 'good' | 'learning' | 'new' | 'watch' | 'rest' | 'spam' | 'unused';
export interface Care { level: CareLevel; label: string; why: string; todo: string | null }

const POSITIVE = new Set(['interested', 'callback', 'meeting_booked']);
/** Fewer calls than this in a stretch of time say nothing about a number. */
export const ENOUGH = 20;
/** A drop of this many points against the weeks before is worth telling. */
const DROP = 15;
/** Two weeks of careful use before a new number can carry a full day. */
export const WARM_DAYS = 14;
export const WARM_CALLS = 50;

export function usageOf(phones: string[], calls: InsightCall[], toLocal: ToLocal, now: Date, span = 30): NumberUse[] {
  const today = toLocal(now.toISOString()).day, days = lastDays(today, span), week = new Set(days.slice(-7));
  const all = new Map(phones.map((phone): [string, NumberUse] => [phone, { phone, days: days.map((key) => ({ key, made: 0, pickups: 0 })), made: 0, pickups: 0, conversations: 0, meetings: 0, talkSeconds: 0, incoming: 0, answered: 0, lastAt: null, firstAt: null, week: { made: 0, pickups: 0 }, earlier: { made: 0, pickups: 0 } }]));
  const at = new Map(days.map((key, i) => [key, i]));
  for (const c of calls) {
    const out = c.direction === 'outgoing', u = all.get((out ? c.from : c.to) ?? '');
    const i = at.get(toLocal(c.at).day);
    if (!u || i === undefined) continue;
    const up = c.result === 'connected' || POSITIVE.has(c.disposition ?? '');
    if (up) u.talkSeconds += Math.max(0, c.seconds);
    if (!u.lastAt || c.at > u.lastAt) u.lastAt = c.at;
    if (!u.firstAt || c.at < u.firstAt) u.firstAt = c.at;
    if (!out) { u.incoming += 1; if (up) u.answered += 1; continue; }
    const part = week.has(u.days[i].key) ? u.week : u.earlier;
    u.made += 1; u.days[i].made += 1; part.made += 1;
    if (!up) continue;
    u.pickups += 1; u.days[i].pickups += 1; part.pickups += 1;
    if (c.seconds >= 30 || POSITIVE.has(c.disposition ?? '')) u.conversations += 1;
    if (c.disposition === 'meeting_booked') u.meetings += 1;
  }
  return [...all.values()];
}

/** How a number is doing, why we say so, and what to do about it. */
export function careOf(u: NumberUse, n: { today: number; cap: number; reported: boolean; since: string | null }, now: Date): Care {
  const thisWeek = rate(u.week.pickups, u.week.made), before = rate(u.earlier.pickups, u.earlier.made);
  if (n.reported) return { level: 'spam', label: 'Marked as spam', why: 'Some phones show a warning when you call from it.', todo: 'Stop calling from it for two weeks and use your other numbers. If the warning stays, replace the number.' };
  if (n.today >= n.cap) return { level: 'rest', label: 'Resting today', why: `It made its ${n.cap} calls for today and starts again tomorrow.`, todo: 'Your other numbers take over by themselves. If all of them rest often, get one more.' };
  if (u.week.made >= ENOUGH && u.earlier.made >= ENOUGH && before - thisWeek >= DROP && sureGap(u.week, u.earlier)) return { level: 'watch', label: 'Answered less', why: `${thisWeek}% picked up this week, ${before}% in the weeks before.`, todo: 'This is often the first sign that phones start to warn about a number. Let it rest for a few days and call from another one.' };
  if (u.made === 0) return { level: 'unused', label: 'Not used yet', why: 'No calls went out from it in the last 30 days.', todo: null };
  const age = n.since ? Math.floor((now.getTime() - new Date(n.since).getTime()) / 86_400_000) : WARM_DAYS;
  if (age < WARM_DAYS && n.today > WARM_CALLS) return { level: 'watch', label: 'Too fast for a new number', why: `${n.today} calls today, and you have it for ${age <= 1 ? 'a day' : `${age} days`}.`, todo: `Keep a new number under ${WARM_CALLS} calls a day for its first two weeks, so phones learn to trust it.` };
  if (u.made < ENOUGH) return { level: 'learning', label: 'Too early to say', why: `${u.made} ${u.made === 1 ? 'call' : 'calls'} so far. After ${ENOUGH} we can tell how people answer it.`, todo: null };
  return { level: 'good', label: 'Good', why: u.week.made >= ENOUGH && u.earlier.made >= ENOUGH ? `${thisWeek}% picked up this week, ${before}% in the weeks before.` : 'Nothing unusual in its calls.', todo: age < WARM_DAYS ? `It is new: stay under ${WARM_CALLS} calls a day for its first two weeks.` : null };
}

export interface Reach { place: string; country: string | null; leads: number; mine: string | null; areaCode: string | null; made: number; pickups: number }

/** Where the people to call are, whether we have a number there, and how often they pick up. Most people first. */
export function reachOf(leads: Array<string | null>, mine: string[], calls: InsightCall[]): Reach[] {
  const places = new Map<string, Reach & { codes: Map<string, number> }>();
  const own = new Map(mine.map((p) => [phoneInfo(p).place, p]).reverse() as Array<[string, string]>);
  const at = (phone: string | null) => {
    const info = phoneInfo(phone);
    // A number that belongs to no state or province is toll-free or not real: no local number helps there.
    if (!info.place || ((info.country === 'US' || info.country === 'CA') && !info.area?.includes('-'))) return null;
    let r = places.get(info.place);
    if (!r) { r = { place: info.place, country: info.country, leads: 0, mine: own.get(info.place) ?? null, areaCode: null, made: 0, pickups: 0, codes: new Map() }; places.set(info.place, r); }
    return r;
  };
  for (const phone of leads) {
    const r = at(phone);
    if (!r) continue;
    r.leads += 1;
    const code = /^\+1(\d{3})/.exec(phone ?? '')?.[1];
    if (code) r.codes.set(code, (r.codes.get(code) ?? 0) + 1);
  }
  for (const c of calls) {
    if (c.direction !== 'outgoing') continue;
    const r = places.get(phoneInfo(c.to).place);
    if (!r) continue;
    r.made += 1;
    if (c.result === 'connected' || POSITIVE.has(c.disposition ?? '')) r.pickups += 1;
  }
  return [...places.values()].sort((a, b) => b.leads - a.leads).map(({ codes, ...r }) => ({ ...r, areaCode: [...codes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null }));
}

/** Do people answer a number from their own area more often? Only said when both sides have enough calls. */
export function localLift(calls: InsightCall[]): { local: number; other: number } | null {
  const near = { made: 0, up: 0 }, far = { made: 0, up: 0 };
  for (const c of calls) {
    if (c.direction !== 'outgoing') continue;
    const a = phoneInfo(c.from).place, b = phoneInfo(c.to).place;
    if (!a || !b) continue;
    const side = a === b ? near : far;
    side.made += 1;
    if (c.result === 'connected' || POSITIVE.has(c.disposition ?? '')) side.up += 1;
  }
  return near.made >= ENOUGH && far.made >= ENOUGH ? { local: rate(near.up, near.made), other: rate(far.up, far.made) } : null;
}
