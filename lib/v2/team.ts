/** The rules of a team, without any network, so they are tested. */
import { add, type Tally } from './insights.ts';
import type { ReportCall, ToLocal } from './report-view.ts';
import { lastDays } from './report-view.ts';

export type TeamRole = 'owner' | 'manager' | 'rep';
export type InviteRole = 'manager' | 'rep';
export interface MyTeam { ownerId: string; role: TeamRole }
export interface TeamPerson { id: string | null; userId: string | null; name: string; email: string; role: TeamRole; status: 'active' | 'invited' | 'left'; joinedAt: string | null; leftAt: string | null; expiresAt: string | null; picture?: string | null }

export const ROLE_WORD: Record<TeamRole, string> = { owner: 'Owner', manager: 'Manager', rep: 'Rep' };
export const ROLE_TEXT: Record<InviteRole, string> = {
  rep: 'Calls their own leads. Sees only their own calls and numbers.',
  manager: 'Also hears and reads the calls of everyone in the team, and invites people.',
};
/** People in a team on the free trial, the owner included. */
export const TRIAL_PEOPLE = 5;
export const INVITE_DAYS = 7;

export const isInviteRole = (v: unknown): v is InviteRole => v === 'manager' || v === 'rep';
export const cleanEmail = (v: unknown): string | null => {
  const text = typeof v === 'string' ? v.trim().toLowerCase() : '';
  return text.length <= 200 && /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/.test(text) ? text : null;
};

/** Only the owner changes who leads. Managers invite reps and take reps out. */
export const mayInvite = (me: TeamRole, role: InviteRole): boolean => me === 'owner' || (me === 'manager' && role === 'rep');
export const mayChange = (me: TeamRole, them: TeamRole): boolean => them !== 'owner' && (me === 'owner' || (me === 'manager' && them === 'rep'));

export type JoinProblem = 'gone' | 'ended' | 'other_email' | 'unproved' | 'own' | 'has_team' | 'in_team' | 'full';
/** Why this person cannot join with this invitation, or null when they can. */
export function joinProblem(i: { status: string; expiresAt: string | null; email: string; ownerId: string }, me: { id: string; email: string | null; confirmed: boolean; people: number; ownerId: string | null }, now: Date, room: boolean): JoinProblem | null {
  if (i.status !== 'invited') return 'gone';
  if (!i.expiresAt || new Date(i.expiresAt) < now) return 'ended';
  if (i.ownerId === me.id) return 'own';
  if ((me.email ?? '').toLowerCase() !== i.email.toLowerCase()) return 'other_email';
  if (!me.confirmed) return 'unproved';
  if (me.ownerId) return 'in_team';
  if (me.people > 0) return 'has_team';
  return room ? null : 'full';
}
export const JOIN_WORDS: Record<JoinProblem, string> = {
  gone: 'This invitation was already used or taken back. Ask for a new one.',
  ended: 'This invitation has ended. Ask for a new one.',
  own: 'This is your own team.',
  other_email: 'This invitation was sent to another email address. Sign in with that one.',
  unproved: 'Confirm your email address first. We sent you a link when you signed up.',
  has_team: 'You lead a team of your own. Take your people out of it before you join another.',
  in_team: 'You are already in a team. Ask its owner to take you out first.',
  full: 'This team has no free seat. Ask the owner to add one.',
};

/** Is this moment inside the time someone was in the team? The owner always is. What a rep did before joining stays private. */
export const inTheirTime = (p: Pick<TeamPerson, 'role' | 'joinedAt' | 'leftAt'>, at: string): boolean =>
  p.role === 'owner' || (Boolean(p.joinedAt) && new Date(at) >= new Date(p.joinedAt!) && (!p.leftAt || new Date(at) <= new Date(p.leftAt)));

export interface PersonNumbers { userId: string; now: Tally; before: Tally; lastCallAt: string | null }
const zero = (): Tally => ({ made: 0, pickups: 0, conversations: 0, interested: 0, meetings: 0, talkSeconds: 0, incoming: 0, answered: 0 });

/** The numbers of each person for the last `days`, and for the same time before. Every person asked for gets a row. */
export function numbersOf(people: string[], calls: Array<ReportCall & { by: string }>, days: number, toLocal: ToLocal, now: Date): PersonNumbers[] {
  const today = toLocal(now.toISOString()).day;
  const current = new Set(lastDays(today, days)), earlier = new Set(lastDays(today, days * 2).slice(0, days));
  const all = new Map(people.map((userId): [string, PersonNumbers] => [userId, { userId, now: zero(), before: zero(), lastCallAt: null }]));
  for (const c of calls) {
    const p = all.get(c.by);
    if (!p) continue;
    if (!p.lastCallAt || new Date(c.at) > new Date(p.lastCallAt)) p.lastCallAt = c.at;
    const { day } = toLocal(c.at);
    if (current.has(day)) add(p.now, c); else if (earlier.has(day)) add(p.before, c);
  }
  return [...all.values()];
}
