/** Who is in a team and what they may see, read on the server. */
import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createServiceClient } from '@/lib/supabase/service';
import { ownPlanOf } from '@/lib/v2/plan-server';
import { TRIAL_PEOPLE, inTheirTime, type TeamPerson } from '@/lib/v2/team';
import { ownName, pictureOf, type AccountLike } from '@/lib/v2/person';
import { teamOf } from '@/lib/v2/team-of';

export { teamOf };

export const hashToken = (token: string) => crypto.createHash('sha256').update(token).digest('hex');
export const newToken = () => crypto.randomBytes(32).toString('hex');
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface Row { id: string; user_id: string | null; email: string; role: string; status: string; joined_at: string | null; left_at: string | null; expires_at: string | null }

/** Everyone in the team, the owner first. Names come from their accounts. */
export async function peopleOf(ownerId: string, withLeft = false): Promise<TeamPerson[]> {
  const db = createServiceClient();
  if (!db) return [];
  const [{ data, error }, owner] = await Promise.all([
    db.from('team_people').select('id, user_id, email, role, status, joined_at, left_at, expires_at').eq('owner_id', ownerId).in('status', withLeft ? ['active', 'invited', 'left'] : ['active', 'invited']).order('created_at', { ascending: true }),
    db.auth.admin.getUserById(ownerId),
  ]);
  if (error) console.warn('[team] people skipped:', error.message);
  const rows = (data ?? []) as Row[];
  const known = await Promise.all(rows.map((r) => (r.user_id ? db.auth.admin.getUserById(r.user_id).then((x) => x.data.user).catch(() => null) : null)));
  const nameOf = (u: AccountLike | null | undefined, email: string) => ownName(u) || email.split('@')[0];
  const me = owner.data?.user;
  return [
    { id: null, userId: ownerId, name: nameOf(me, me?.email ?? 'Owner'), email: me?.email ?? '', role: 'owner', status: 'active', joinedAt: null, leftAt: null, expiresAt: null, picture: pictureOf(me) },
    ...rows.map((r, i): TeamPerson => ({
      id: r.id, userId: r.user_id, name: r.user_id ? nameOf(known[i], r.email) : r.email, email: r.email, role: r.role === 'manager' ? 'manager' : 'rep',
      status: r.status as TeamPerson['status'], joinedAt: r.joined_at, leftAt: r.left_at, expiresAt: r.expires_at, picture: r.status === 'active' ? pictureOf(known[i]) : null,
    })),
  ];
}

/** How many people the owner's plan has room for: the seats that were bought, or the trial's number. */
export async function seatsOf(ownerId: string): Promise<{ seats: number; paid: boolean }> {
  const db = createServiceClient();
  if (!db) return { seats: TRIAL_PEOPLE, paid: false };
  const [{ plan }, { data }] = await Promise.all([ownPlanOf(db, ownerId), db.from('subscriptions').select('seats').eq('user_id', ownerId).order('updated_at', { ascending: false }).limit(1).maybeSingle()]);
  return plan === 'trial' ? { seats: TRIAL_PEOPLE, paid: false } : { seats: Math.max(1, Number(data?.seats ?? 1)), paid: true };
}

export interface Scope { db: SupabaseClient; people: TeamPerson[] }

/**
 * Whose calls to read when a manager asks for someone else: one person, or 'team' for everyone.
 * Null means the asker's own. 'denied' when they may not see that person.
 */
export async function scopeOf(supabase: SupabaseClient, userId: string, asked: string | null): Promise<Scope | null | 'denied'> {
  if (!asked || asked === userId) return null;
  if (asked !== 'team' && !UUID.test(asked)) return 'denied';
  const team = await teamOf(supabase, userId);
  const db = createServiceClient();
  if (team.role === 'rep' || !db) return 'denied';
  const all = (await peopleOf(team.ownerId, true)).filter((p) => p.userId);
  const people = asked === 'team' ? all : all.filter((p) => p.userId === asked);
  return people.length ? { db, people } : 'denied';
}

/** Keeps only the calls made while each person was in the team. */
export function withinTime<T extends { user_id: string; created_at: string }>(rows: T[], people: TeamPerson[]): T[] {
  return rows.filter((r) => people.some((p) => p.userId === r.user_id && inTheirTime(p, new Date(r.created_at).toISOString())));
}

/** One call of a teammate, when the asker leads that person. */
export async function teammateCall(supabase: SupabaseClient, userId: string, callId: string): Promise<{ db: SupabaseClient; userId: string } | null> {
  const db = createServiceClient();
  if (!db || !UUID.test(callId)) return null;
  const { data } = await db.from('calls').select('user_id, created_at').eq('id', callId).maybeSingle();
  if (!data || data.user_id === userId) return null;
  const scope = await scopeOf(supabase, userId, data.user_id as string);
  if (!scope || scope === 'denied') return null;
  return withinTime([{ user_id: data.user_id as string, created_at: data.created_at as string }], scope.people).length ? { db, userId: data.user_id as string } : null;
}

const mates = new WeakMap<SupabaseClient, Map<string, Promise<string[]>>>();
/** Everyone whose "do not call" list counts for this person: the whole team. Read once per request. Throws when the team cannot be read, so nobody's list is left out. */
export function doNotCallOwners(supabase: SupabaseClient, userId: string): Promise<string[]> {
  const seen = mates.get(supabase) ?? new Map<string, Promise<string[]>>();
  mates.set(supabase, seen);
  let found = seen.get(userId);
  if (!found) {
    found = (async () => {
      const db = createServiceClient();
      if (!db) return [userId];
      const mine = await db.from('team_people').select('owner_id').eq('user_id', userId).eq('status', 'active').limit(1).maybeSingle();
      // Before teams are set up in the database, everyone is on their own.
      if (mine.error?.code === '42P01' || mine.error?.code === 'PGRST205') return [userId];
      if (mine.error) throw new Error(mine.error.message);
      const ownerId = (mine.data?.owner_id as string | undefined) ?? userId;
      const { data, error } = await db.from('team_people').select('user_id').eq('owner_id', ownerId).eq('status', 'active');
      if (error) throw new Error(error.message);
      return [...new Set([userId, ownerId, ...(data ?? []).map((r) => r.user_id as string).filter(Boolean)])];
    })();
    seen.set(userId, found);
    // A failed read is not kept.
    found.catch(() => seen.delete(userId));
  }
  return found;
}
