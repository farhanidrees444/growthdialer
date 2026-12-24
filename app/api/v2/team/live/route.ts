import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { listenOn } from '@/lib/v2/listen-server';
import { liveNow, type LiveRow } from '@/lib/v2/team-live';
import { teamOf } from '@/lib/v2/team-of';

export const dynamic = 'force-dynamic';

/** Who in the team is on the phone right now. For the owner and managers. */
export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const team = await teamOf(supabase, user.id);
  const db = createServiceClient();
  if (team.role === 'rep' || !db) return NextResponse.json({ error: 'Only the owner and managers can see this.' }, { status: 403 });

  const { data: people, error: peopleErr } = await db.from('team_people').select('user_id, joined_at').eq('owner_id', team.ownerId).eq('status', 'active').not('user_id', 'is', null);
  if (peopleErr) { console.error('[v2/team/live] people failed:', peopleErr.message); return NextResponse.json({ error: 'Could not load this' }, { status: 500 }); }
  const joined = new Map((people ?? []).map((p) => [p.user_id as string, p.joined_at as string | null]));
  const now = Date.now();
  const { data, error } = await db.from('calls')
    .select('user_id, status, direction, answered_at, ended_at, created_at, from_number, to_number, leads:lead_id (name, company)')
    .in('user_id', [team.ownerId, ...joined.keys()]).gte('created_at', new Date(now - 2 * 3600_000).toISOString()).order('created_at', { ascending: false }).limit(1000);
  if (error) { console.error('[v2/team/live] calls failed:', error.message); return NextResponse.json({ error: 'Could not load this' }, { status: 500 }); }
  // Only calls made since they joined the team.
  const rows = ((data ?? []) as unknown as LiveRow[]).filter((r) => { const at = joined.get(r.user_id); return !at || Date.parse(r.created_at) >= Date.parse(at); });
  const live = liveNow(rows, now);
  return NextResponse.json({ live, listen: live.some((x) => x.state === 'talking' && x.id !== user.id) && await listenOn(db, team.ownerId) }, { headers: { 'Cache-Control': 'no-store' } });
}
