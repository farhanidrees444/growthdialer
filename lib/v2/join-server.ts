/** An invitation, looked up by the token in its link, and whether the person holding it may join. */
import type { User } from '@supabase/supabase-js';
import { createServiceClient } from '@/lib/supabase/service';
import { joinProblem, type InviteRole, type JoinProblem } from '@/lib/v2/team';
import { hashToken, peopleOf, seatsOf } from '@/lib/v2/team-server';

export interface Invitation { id: string; ownerId: string; owner: string; email: string; role: InviteRole; problem: JoinProblem | null }

export async function readInvitation(token: string, user: User | null): Promise<Invitation | null> {
  const db = createServiceClient();
  if (!db || !/^[0-9a-f]{64}$/.test(token)) return null;
  const { data: row } = await db.from('team_people').select('id, owner_id, email, role, status, expires_at').eq('token_hash', hashToken(token)).maybeSingle();
  if (!row) return null;
  const ownerId = row.owner_id as string;
  const [people, { seats }, mine, led] = await Promise.all([
    peopleOf(ownerId), seatsOf(ownerId),
    user ? db.from('team_people').select('owner_id').eq('user_id', user.id).eq('status', 'active').maybeSingle() : null,
    user ? db.from('team_people').select('id', { count: 'exact', head: true }).eq('owner_id', user.id).eq('status', 'active') : null,
  ]);
  // The invited person already holds one of the seats.
  const problem = joinProblem(
    { status: row.status as string, expiresAt: row.expires_at as string | null, email: row.email as string, ownerId },
    { id: user?.id ?? '', email: user ? user.email ?? null : (row.email as string), confirmed: user ? Boolean(user.email_confirmed_at) : true, people: led?.count ?? 0, ownerId: (mine?.data?.owner_id as string | undefined) ?? null },
    new Date(), people.length <= seats,
  );
  return { id: row.id as string, ownerId, owner: people[0]?.name ?? 'Your colleague', email: row.email as string, role: row.role === 'manager' ? 'manager' : 'rep', problem };
}
