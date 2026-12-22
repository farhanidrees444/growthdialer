/** Words for the Home screen, worked out from the day's real numbers only. */
import type { DaySummary } from './call-view';

export const hourName = (h: number) => `${((h + 11) % 12) + 1} ${h < 12 ? 'am' : 'pm'}`;

/** Two short lines: what happened today, then the most useful next fact. */
export function homeHeadline(s: DaySummary, waiting: number, callbacks: number): [string, string] {
  const best = s.byHour.reduce((a, b) => (b.connected > a.connected ? b : a), s.byHour[0] ?? { hour: 0, calls: 0, connected: 0 });
  const next = callbacks > 0 ? `${callbacks} ${callbacks === 1 ? 'call back is' : 'call backs are'} due today.`
    : waiting > 0 ? `${waiting} ${waiting === 1 ? 'caller is' : 'callers are'} waiting for a call back.`
    : '';
  if (s.calls === 0) return ['No calls yet today.', next || 'Your list is ready when you are.'];
  if (s.connected === 0) return [`${s.calls} ${s.calls === 1 ? 'call' : 'calls'} today, nobody picked up yet.`, next || 'Keep going. Most pickups come after a few tries.'];
  return [
    `${s.connected} ${s.connected === 1 ? 'conversation' : 'conversations'} so far today.`,
    next || (best.connected > 0 && s.connected > 1 ? `Your best hour was ${hourName(best.hour)}.` : ''),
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
