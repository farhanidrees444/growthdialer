/** The receptionist: what it says, what it asks for, and how its message reads in the Inbox. No network here. */

export const MAX_BUSINESS = 80;
export const MAX_NOTES = 1500;

export interface Desk { business: string; notes: string }

/** What the receptionist must come back with. Kept to three things so the call stays under a minute. */
export const MESSAGE_FIELDS = {
  type: 'object',
  properties: {
    caller_name: { type: 'string', description: "The caller's name." },
    reason: { type: 'string', description: 'Why they are calling, in their own words. One or two sentences.' },
    callback_time: { type: 'string', description: 'When they would like a call back. "Any time" if they do not mind.' },
  },
  required: ['caller_name', 'reason'],
} as const;

export const clean = (value: unknown, max: number): string => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** The first thing the caller hears. It says plainly that this is an automated assistant. */
export function greeting(business: string): string {
  const who = business ? `Thanks for calling ${business}.` : 'Thanks for calling.';
  return `${who} Nobody can take your call right now. I am an automated assistant and I can take a message. May I have your name?`;
}

export const GOODBYE = 'Thank you. I will pass this on, and someone will call you back. Goodbye.';

export function instructions(desk: Desk): string {
  return [
    `You answer the phone for ${desk.business || 'a small business'} when nobody is free. You are an automated assistant; say so if asked.`,
    'Your only job is to take a message: the caller\'s name, why they are calling, and when they would like a call back.',
    'Ask one short question at a time. Speak plainly and warmly. Never keep the caller longer than needed.',
    'Do not make promises, quote prices, book times or give advice. If asked something you cannot answer from the notes below, say someone will call back with the answer.',
    'If the caller does not want to leave a message, thank them and finish.',
    desk.notes ? `Notes from the business, which you may use to answer simple questions:\n${desk.notes}` : '',
  ].filter(Boolean).join('\n');
}

interface Turn { role?: unknown; content?: unknown }

/** The conversation as lines the Inbox can show. */
export function transcriptOf(history: unknown, opening: string): string {
  const turns = (Array.isArray(history) ? history : []) as Turn[];
  const lines = turns
    .filter((t) => (t.role === 'assistant' || t.role === 'user') && typeof t.content === 'string' && t.content.trim())
    .map((t) => `${t.role === 'assistant' ? 'Receptionist' : 'Caller'}: ${String(t.content).replace(/\s+/g, ' ').trim()}`);
  if (!lines[0]?.startsWith('Receptionist:')) lines.unshift(`Receptionist: ${opening}`);
  return lines.join('\n');
}

/** One or two sentences for the top of the message. */
export function summaryOf(result: unknown): string {
  const r = (result && typeof result === 'object' ? result : {}) as Record<string, unknown>;
  const name = clean(r.caller_name, 80), reason = clean(r.reason, 400), when = clean(r.callback_time, 120);
  if (!name && !reason) return 'The caller did not leave a message.';
  const first = reason ? `${name || 'The caller'} called about: ${reason.replace(/[.!?]+$/, '')}.` : `${name} called and left no reason.`;
  return when ? `${first} Call back: ${when.replace(/[.!?]+$/, '')}.` : first;
}

export const CUT_SHORT = 'The message was cut short.';
export const SILENT = 'The caller did not say anything.';
/** After this many things said to a silent line, the call is ended. */
export const MAX_UNANSWERED = 3;
/** Calls longer than this many turns are ended politely: a real message never needs them. */
export const MAX_TURNS = 30;

/** What to show while a message is still being taken, and what stays if the caller hangs up midway. */
export function earlySummary(history: unknown): string {
  const said = ((Array.isArray(history) ? history : []) as Turn[])
    .filter((t) => t.role === 'user' && typeof t.content === 'string' && t.content.trim())
    .map((t) => String(t.content).replace(/\s+/g, ' ').trim()).join(' ');
  if (!said) return SILENT;
  return `${CUT_SHORT} The caller said: "${said.length > 240 ? `${said.slice(0, 237).trimEnd()}…` : said}"`;
}

/** How many times in a row the receptionist has spoken without an answer, counted from the end. */
export function unanswered(history: unknown): number {
  const turns = ((Array.isArray(history) ? history : []) as Turn[]).filter((t) => t.role === 'assistant' || t.role === 'user');
  let n = 0;
  for (let i = turns.length - 1; i >= 0 && turns[i].role === 'assistant'; i -= 1) n += 1;
  return n;
}

/** How many times each side has spoken. */
export const turnsIn = (history: unknown): number => (Array.isArray(history) ? history.filter((t) => (t as Turn).role === 'assistant' || (t as Turn).role === 'user').length : 0);

/** True for a transcript written by the receptionist, so the Inbox can label it. */
export const isDeskMessage = (transcript: string | null | undefined): boolean => Boolean(transcript?.startsWith('Receptionist:'));

/** The name a caller gave the receptionist, read back from its message. */
export function deskName(summary: string | null | undefined): string | null {
  const m = (summary ?? '').match(/^(.{1,60}?) called (?:about:|and left no reason)/);
  return m && m[1] !== 'The caller' ? m[1] : null;
}
/** True when the caller said something we can act on. */
export const saidSomething = (summary: string | null | undefined): boolean => Boolean(summary) && !/did not (?:say anything|leave a message)/i.test(summary ?? '');
/** The message without "Farhan called about:", for places where the name already stands above it. */
export const deskWords = (summary: string | null | undefined): string | undefined => summary?.replace(/^.{1,60}? called about: */, '').replace(/^./, (c) => c.toUpperCase());

/** How long the receptionist talked. Its calls are not answered by a person, so the length comes from when the call began and ended. */
export function deskSeconds(d: { duration_seconds?: unknown; started_at?: unknown; created_at?: unknown; ended_at?: unknown }): number {
  if (typeof d.duration_seconds === 'number' && d.duration_seconds > 0) return d.duration_seconds;
  const from = new Date(String(d.started_at ?? d.created_at)).getTime(), to = new Date(String(d.ended_at ?? '')).getTime();
  return Number.isFinite(from) && Number.isFinite(to) && to > from ? Math.min(1800, Math.round((to - from) / 1000)) : 0;
}

/** The plan's minutes start again on the first of each month (UTC). */
export const monthStart = (now: Date): Date => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
export const nextMonth = (now: Date): Date => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));

export interface DeskUse { used: number; included: number; again: string }
/** Minutes used this month, rounded up, next to what the plan includes. */
export function deskUse(calls: Array<Parameters<typeof deskSeconds>[0]>, included: number, now: Date): DeskUse {
  const from = monthStart(now).getTime();
  const seconds = calls.filter((c) => new Date(String(c.created_at)).getTime() >= from).reduce((s, c) => s + deskSeconds(c), 0);
  return { used: Math.ceil(seconds / 60), included, again: nextMonth(now).toISOString() };
}
export const deskSpent = (use: DeskUse): boolean => use.used >= use.included;
