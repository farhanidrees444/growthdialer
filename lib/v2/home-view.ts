/** Words for the Home screen, worked out from the day's real numbers only. */
import type { DaySummary } from './call-view';

export const hourName = (h: number) => `${((h + 11) % 12) + 1} ${h < 12 ? 'am' : 'pm'}`;

/** Two short lines: who needs you, then what today has brought so far. */
export function todayHeadline(needs: number, s: DaySummary): [string, string] {
  const first = needs === 0 ? 'You are all caught up.' : `${needs} ${needs === 1 ? 'person needs' : 'people need'} you.`;
  if (s.calls === 0) return [first, 'No calls yet today.'];
  const calls = `${s.calls} ${s.calls === 1 ? 'call' : 'calls'} today`;
  if (s.connected === 0) return [first, `${calls}, nobody picked up yet.`];
  const talks = `${s.connected} ${s.connected === 1 ? 'conversation' : 'conversations'}`;
  return [first, `${calls}, ${talks}${s.meetings > 0 ? `, ${s.meetings} ${s.meetings === 1 ? 'meeting' : 'meetings'} booked` : ''}.`];
}

export type TodoKind = 'message' | 'callback' | 'voicemail' | 'missed' | 'text';
export interface Todo {
  key: string; kind: TodoKind; who: string; at: string;
  /** The call, lead or number behind this row. */
  id: string;
  /** What they said or wanted, when we know it. */
  note: string | null;
  number: string | null; leadId: string | null; company: string | null; unread: number;
}
export interface TodoInput {
  waiting: Array<{ id: string; contact: string; type: string; note?: string | null; at: string; number?: string | null }>;
  callbacks: Array<{ id: string; name: string; company: string | null; due: string }>;
  texts: Array<{ number: string; body: string; at: string; unread: number }>;
}

/**
 * Everyone who needs you today, in the order to handle them: messages people left, calls you promised,
 * calls you missed, then new texts. Inside a group the order given is kept.
 */
export function todayList(input: TodoInput): Todo[] {
  const base = { note: null, number: null, leadId: null, company: null, unread: 0 };
  const calls = input.waiting.map((w): Todo => ({
    ...base, key: `c${w.id}`, id: w.id, kind: w.type === 'Message' ? 'message' : w.type === 'Voicemail' ? 'voicemail' : 'missed',
    who: w.contact, at: w.at, note: w.note ?? null, number: w.number ?? null,
  }));
  return [
    ...calls.filter((c) => c.kind === 'message'),
    ...input.callbacks.map((c): Todo => ({ ...base, key: `l${c.id}`, id: c.id, kind: 'callback', who: c.name, at: c.due, leadId: c.id, company: c.company })),
    ...calls.filter((c) => c.kind !== 'message'),
    ...input.texts.filter((t) => t.unread > 0).map((t): Todo => ({ ...base, key: `t${t.number}`, id: t.number, kind: 'text', who: t.number, at: t.at, note: t.body, number: t.number, unread: t.unread })),
  ];
}

export interface SetupState { hasNumber: boolean; hasLeads: boolean; hasCalled: boolean }
export interface SetupStep { key: 'number' | 'leads' | 'call'; title: string; text: string; href: string; action: string; done: boolean }

/** The first-run checklist. It is gone once all three are done. */
export function setupSteps(s: SetupState): { steps: SetupStep[]; next: SetupStep | null } {
  const steps: SetupStep[] = [
    { key: 'number', title: 'Get a phone number', text: 'People see this number when you call, and call you back on it.', href: '/v2/numbers', action: 'Get a number', done: s.hasNumber },
    { key: 'leads', title: 'Add the people you want to call', text: 'Upload a spreadsheet. The only column you need is the phone number.', href: '/v2/leads/import', action: 'Import leads', done: s.hasLeads },
    { key: 'call', title: 'Make your first call', text: 'Pick a lead and press Call. Notes and the result are saved with the call.', href: '/v2/dialer', action: 'Open the Dialer', done: s.hasCalled },
  ];
  return { steps, next: steps.find((step) => !step.done) ?? null };
}
