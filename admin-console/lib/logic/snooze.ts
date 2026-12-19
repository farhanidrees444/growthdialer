/**
 * Reminder snooze maths and reminder state for the admin panel.
 *
 * Pure logic (no imports, no I/O) so it runs under
 * `node --experimental-strip-types --test`.
 */

export const SNOOZE_OPTIONS = [
  { key: '1h', label: '1 hour' },
  { key: '8h', label: '8 hours' },
  { key: '1d', label: '1 day' },
  { key: '2d', label: '2 days' },
  { key: '3d', label: '3 days' },
  { key: '6d', label: '6 days' },
  { key: '14d', label: '14 days' },
  { key: '1m', label: '1 month' },
  { key: '3m', label: '3 months' },
  { key: '6m', label: '6 months' },
  { key: '1y', label: '1 year' },
] as const;

export type SnoozeKey = (typeof SNOOZE_OPTIONS)[number]['key'];

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

export function isSnoozeKey(value: unknown): value is SnoozeKey {
  return typeof value === 'string' && SNOOZE_OPTIONS.some((o) => o.key === value);
}

/**
 * Add calendar months in UTC, clamping to the last day of the target month
 * (Jan 31 + 1 month = Feb 28/29, never Mar 3). Time of day is kept.
 */
export function addMonthsUtc(ms: number, months: number): number {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + months;
  const targetY = y + Math.floor(m / 12);
  const targetM = ((m % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(targetY, targetM + 1, 0)).getUTCDate();
  const day = Math.min(d.getUTCDate(), lastDay);
  return Date.UTC(
    targetY,
    targetM,
    day,
    d.getUTCHours(),
    d.getUTCMinutes(),
    d.getUTCSeconds(),
    d.getUTCMilliseconds(),
  );
}

/** Epoch ms when a snooze of `key` started at `now` ends. */
export function snoozeUntil(key: SnoozeKey, now: number): number {
  switch (key) {
    case '1h':
      return now + HOUR_MS;
    case '8h':
      return now + 8 * HOUR_MS;
    case '1d':
      return now + DAY_MS;
    case '2d':
      return now + 2 * DAY_MS;
    case '3d':
      return now + 3 * DAY_MS;
    case '6d':
      return now + 6 * DAY_MS;
    case '14d':
      return now + 14 * DAY_MS;
    case '1m':
      return addMonthsUtc(now, 1);
    case '3m':
      return addMonthsUtc(now, 3);
    case '6m':
      return addMonthsUtc(now, 6);
    case '1y':
      return addMonthsUtc(now, 12);
  }
}

/**
 * A custom snooze target (from a datetime-local input or ISO string).
 * Returns null unless it parses and lies in the future (max 5 years out).
 */
export function parseCustomSnooze(value: unknown, now: number): number | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const t = Date.parse(value.trim());
  if (!Number.isFinite(t) || t <= now) return null;
  if (t > addMonthsUtc(now, 60)) return null;
  return t;
}

export interface ReminderLike {
  due_at: string;
  snoozed_until?: string | null;
  done_at?: string | null;
}

export type ReminderState = 'done' | 'snoozed' | 'overdue' | 'due' | 'upcoming';

/** When the reminder next needs attention: the later of due and snooze end. */
export function effectiveDueAt(r: ReminderLike): number {
  const due = Date.parse(r.due_at);
  const snooze = r.snoozed_until ? Date.parse(r.snoozed_until) : NaN;
  if (Number.isFinite(snooze) && (!Number.isFinite(due) || snooze > due)) return snooze;
  return due;
}

/**
 * - done: completed
 * - snoozed: snooze still running
 * - overdue: due more than an hour ago
 * - due: due now or within the next 24 hours
 * - upcoming: later
 */
export function reminderState(r: ReminderLike, now: number): ReminderState {
  if (r.done_at) return 'done';
  const snooze = r.snoozed_until ? Date.parse(r.snoozed_until) : NaN;
  if (Number.isFinite(snooze) && snooze > now) return 'snoozed';
  const at = effectiveDueAt(r);
  if (!Number.isFinite(at)) return 'due';
  if (at < now - HOUR_MS) return 'overdue';
  if (at <= now + DAY_MS) return 'due';
  return 'upcoming';
}

/** Open reminders ordered by when they need attention (soonest first). */
export function sortOpenReminders<T extends ReminderLike>(rows: readonly T[]): T[] {
  return rows
    .filter((r) => !r.done_at)
    .slice()
    .sort((a, b) => effectiveDueAt(a) - effectiveDueAt(b));
}

/** The reminders that need attention now (overdue or due, not snoozed), soonest first. */
export function actionableReminders<T extends ReminderLike>(rows: readonly T[], now: number): T[] {
  return sortOpenReminders(rows).filter((r) => {
    const s = reminderState(r, now);
    return s === 'overdue' || s === 'due';
  });
}

/** "in 3h", "2d ago", "now" — short relative time for bars and lists. */
export function relativeTime(target: number, now: number): string {
  const diff = target - now;
  const abs = Math.abs(diff);
  if (abs < 60_000) return 'now';
  let text: string;
  if (abs < HOUR_MS) text = `${Math.round(abs / 60_000)}m`;
  else if (abs < DAY_MS) text = `${Math.round(abs / HOUR_MS)}h`;
  else if (abs < 60 * DAY_MS) text = `${Math.round(abs / DAY_MS)}d`;
  else if (abs < 365 * DAY_MS) text = `${Math.round(abs / (30 * DAY_MS))}mo`;
  else text = `${Math.round(abs / (365 * DAY_MS))}y`;
  return diff > 0 ? `in ${text}` : `${text} ago`;
}

/** Quick outcomes on the reminders bar (meetings and demos). */
export const REMINDER_OUTCOMES = ['late', 'no_show', 'after_demo', 'demo'] as const;
export type ReminderOutcome = (typeof REMINDER_OUTCOMES)[number];

export function isReminderOutcome(v: unknown): v is ReminderOutcome {
  return typeof v === 'string' && (REMINDER_OUTCOMES as readonly string[]).includes(v);
}

export interface OutcomePlan {
  /** Close the reminder. */
  complete: boolean;
  /** Snooze instead (epoch ms). */
  snoozeUntil: number | null;
  /** Line appended to the reminder's notes. */
  note: string;
  /** A follow-up reminder to create. */
  followUp: { title: string; dueAt: number } | null;
}

/**
 * - late: the other side is late → snooze 10 minutes.
 * - no_show: close it, follow up tomorrow.
 * - after_demo: close it, send the recap in 2 hours.
 * - demo: the demo happened → close it, check in 2 days later.
 */
export function reminderOutcomePlan(outcome: ReminderOutcome, title: string, now: number): OutcomePlan {
  const stamp = new Date(now).toISOString().slice(0, 16).replace('T', ' ');
  const t = title.slice(0, 200);
  switch (outcome) {
    case 'late':
      return { complete: false, snoozeUntil: now + 10 * 60_000, note: `${stamp} UTC: running late, snoozed 10 min.`, followUp: null };
    case 'no_show':
      return { complete: true, snoozeUntil: null, note: `${stamp} UTC: no-show.`, followUp: { title: `No-show follow-up: ${t}`, dueAt: now + DAY_MS } };
    case 'after_demo':
      return { complete: true, snoozeUntil: null, note: `${stamp} UTC: demo done, recap due.`, followUp: { title: `Send demo recap and next steps: ${t}`, dueAt: now + 2 * HOUR_MS } };
    case 'demo':
      return { complete: true, snoozeUntil: null, note: `${stamp} UTC: demo held.`, followUp: { title: `Check in after demo: ${t}`, dueAt: now + 2 * DAY_MS } };
  }
}

/** Append a line to reminder notes, keeping within the 5000-character column limit. */
export function appendNote(notes: string | null | undefined, line: string): string {
  const out = notes ? `${notes.trimEnd()}\n${line}` : line;
  return out.length > 5000 ? out.slice(out.length - 5000) : out;
}
